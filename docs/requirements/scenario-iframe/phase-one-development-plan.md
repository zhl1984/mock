# 场景模块第一阶段详细开发计划与方案

日期：2026-10-21。代码基线：fe-management `feature/v0.8` / `6bfbfdc`，本次已将基于 `7d96725` 的“动态表单”stash 适配至最新公共模块。本文在三阶段可行性报告之上细化第一阶段；后续阶段分别见[第二阶段质检计划](./phase-two-development-plan.md)和[第三阶段 pc-tool 完整计划](./phase-three-development-plan.md)。本次授权只落地调试基座，其余内容为后续开发计划，不表示已经完成。

## 1. 目标、交付与边界

第一阶段目标是让不同工作台共用标签、对象和对象属性表单，业务状态由场景业务布局统一管理，UI 沉淀到 `templates`。成功标准包括：加载与恢复已有数据、标签/对象操作、七类属性编辑和校验、对象与标注关系一致、暂存/提交可收集，以及明确的只读和错误状态。

本次交付：详细方案；第三个“全类型调试”标签及其第五个对象/第五条标注；属性 iframe 标题旁的“原 demo / templates”选择器；公共 PropertyForm 复用旧七类控件。默认保留原 demo，原 `layouts/demo/templates/PropertyForm.vue` 不改。标签、对象其他功能不提前实现。

后续第一阶段不包含质检意见/历史迁移、pc-tool 数据层替换、几何格式转换、跨帧撤销重做或新的依赖。后端请求已有实现不等于已联调；demo 按钮继续只收集并打印，不执行 SDK 写入方法。

## 2. Phase 0：文档发现与当前能力

开发前按下列顺序阅读，不从旧报告推断最新接口。当前源码事实置信度高，后端含义及最终业务策略仍须确认。

| 资料                                                                    | 已确认能力与用途                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `src/views/scenario-iframe/requirements.md`                             | templates/layouts 边界、消息中继、用途收集、demo 与真实 API 的隔离 |
| `src/views/scenario-iframe/场景接入通讯.md`、`messages/scenario.d.ts`   | SDK 实际签名、iframe 创建/销毁、保存与提交调用方式                 |
| `src/components/dynamic-form/requirements.md`、`DynamicFormPanel.vue`   | 七种控件、显式 theme/disabled、change/validation/resize 事件       |
| `src/dynamic-form/types.ts`、`validation.ts`                            | 字段配置、值类型与纯校验函数；类型定义保持不变                     |
| `layouts/demo/LabelPanel.vue`、`PropertyPanel.vue`、`index.ts`          | 单一对象状态、ready 补发、按 objectId 回写、错误对象定位           |
| `layouts/demo/templates/LabelForm.vue`、`ObjectForm.vue`                | 可参考的标签选择和对象关系交互，不迁入 demo 数据依赖               |
| `templates/LabelForm.vue`、`ObjectForm.vue`、`PropertyForm.vue`         | 第一阶段公共 UI 落点及现有 props/事件兼容要求                      |
| `api.ts`、`type.ts`、`layouts/health/LabelPanel.vue`                    | 当前接口与旧类型/生产布局尚未统一的边界                            |
| `docs/requirements/scenario-iframe/migration-feasibility-and-phases.md` | 三阶段依赖、全量检查基线与后端待确认项                             |

允许直接复用的 API：

- `DynamicFormPanel({ schema, values, disabled?, theme? })`；`change(id, value)` 中第一个参数实际为字段 id；`validate(): void` 仅触发 validation，不返回结果。
- `validateDynamicForm(schema, values)` 返回按字段 id 索引的错误 map；业务层可转换为收集错误，不能假设存在 getValues/reset 等方法。
- layout 使用 `registerMessageHandler` / `registerCollector` 的返回函数注销订阅；沿用 messageEvents + emit 发送。
- 管理器只提供通信注册能力，不再透传 annotationInfo/taskId；布局通过 `useRoute` 读取业务上下文，通过消息处理器消费 `ANNOTATIONS_SYNC`。标签初始化完成后发 `LABEL_PANEL_READY`，宿主才补发最新标注，不能用 iframe load 代替业务就绪。
- `PROPERTY_PANEL_READY` 请求快照；`PROPERTY_OBJECT_SYNC` 下发 `objectId/attributes/values/showErrors`，本次可选追加 schema；`PROPERTY_VALUES_CHANGE` 回传 `objectId/values` 字段补丁。
- `ScenarioMessageClient.createIframe/removeIframe` 管理登记窗口；全局业务参数变化才重建所有面板。

已知差异：demo 新回执已经是 `status/message/data`；公共收集类型及 health 布局回执仍待统一。health 已改用 `scenarioIframeApi.getLabelConfig(taskId).labels`，原已删除查询函数的导入问题已由上游修复；完整类型和构建结果须重新验证。公共属性模板使用独立视图类型，生产 API 转换另列任务。

## 3. 技术方案

### 3.1 分层与数据流

```mermaid
flowchart LR
  H[工作台宿主：标注几何与选择] --> S[Scenario SDK：同步 / 中继 / 收集]
  S <--> L[Label layout：标签、对象、属性唯一业务状态]
  L --> LF[templates/LabelForm + ObjectForm]
  L -->|PROPERTY_OBJECT_SYNC| S
  S --> P[Property layout：当前对象展示快照]
  P --> PF[templates/PropertyForm]
  PF --> D[旧 DynamicFormPanel 七类控件]
  D -->|字段变化| PF
  PF --> P
  P -->|PROPERTY_VALUES_CHANGE| S
  S --> L
```

templates 不读 route、不持有跨对象状态、不调 API、不注册收集器。layout 将服务端模型映射为公共视图模型并持有对象集合；API 层负责后端协议与业务模型双向转换。SDK 负责通信与收集，不再建设第二份业务 store。

属性 layout 可以保留当前表单快照，但 labels layout 才持有所有对象的值。每次输入立即带 objectId 回传，包括清空及非法值。错误定位先选中对应对象，再等待更新后发 showErrors。属性 iframe 不登记 annotation 收集，防止对象数据重复。

沿用新版同步策略：普通快照只监听 objectId；属性编辑、字段配置与同对象标注激活不触发反向回填。属性就绪请求和提交错误定位仍显式补发，schema 随这些快照传递。PropertyPanel 输入时立即更新当前展示快照，保证连续编辑和组件切换不依赖 label 的回流消息。

### 3.2 实体与字段契约

| 实体     | 前端责任                    | 本阶段必须明确的约束                                                               |
| -------- | --------------------------- | ---------------------------------------------------------------------------------- |
| 标签配置 | 展示、选择、提供属性 schema | labelId 为身份，labelName 仅展示；不按名称关联                                     |
| 对象     | 属性值及标注关联的所有者    | 本地对象 ID、后端 ID 的对应；保存后身份回填；独立对象间不共享 values               |
| 标注     | 宿主绘制结果                | annotationId 为通信定位键；不能与 objectId、trackId、frameId 混用                  |
| 字段     | 旧 DynamicFormField         | String(id) 对应 values 键；保留选项原始值类型、parent/parentValue、readOnly 与范围 |
| 属性值   | Record<string, unknown>     | 单选/下拉为标量、多选为数组、BOOLEAN 为布尔、DATE 为日期时间字符串                 |

显示值、默认值、编辑值、提交值分开处理。旧渲染器不消费 schema.value；后续默认值由对象创建或数据加载流程一次性合成，不能在 getValue 中用 `?? defaultValue` 反复覆盖用户清空。0/false 不是空值。未知字段或历史失效枚举不能静默丢弃，应给出可定位的提示。

### 3.3 本次调试基座的设计

1. `layouts/demo/formDebugMock.ts` 独立生成调试标签、对象与标注，`mock.ts` 追加结果，HTML 引用同一标注工厂。旧两标签四对象保持原值。
2. DemoLabel 可选携带旧 DynamicFormField[] schema；仅新标签携带。schema 是明确编写的 demo 数据，不从新版后端 config 猜测生成。
3. 新样本至少涵盖七类、数值 0、布尔 false、多选数组、数字枚举、日期时间、只读文本、可选空值和直接父字段显示。全部初始必填合法，七类主字段默认均可见。
4. 原 demo 使用兼容 attributes；多选以只读 JSON 展示、日期时间以只读文本展示，避免旧简化控件损坏数组或截断时间。七类真实编辑使用 templates 模式。
5. 公共 PropertyForm 增 optional schema；存在时复用旧引擎，不存在时保留原 attributes 分支。新模板事件桥接为已有字段补丁，保持外部 validateValues 签名。
6. LabelPanel 收集时对带 schema 的对象调用同一个旧纯校验器，不依赖当前显示哪个组件。原两个标签仍用 demo 原校验。
7. HTML 标题旁选择器默认 demo，给属性 iframe 初始 URL 追加 `propertyForm=templates` 或 demo。已打开的属性面板通过 `PROPERTY_FORM_SWITCH` 消息在同一个 iframe 内切换组件，两个 iframe 均不重建，避免销毁窗口时丢弃尚未中继的字段消息。地址区更新为可复现当前选择的入口 URL；对象和值仍由 label 唯一维护。
8. 新模板使用场景主题，annotation 可编辑，quality/view 为只读；现有 demo 模板及其模式行为不改。全局参数改变仍沿用原重建逻辑。

首次加载仍选中原第一条示例。调试七类型时选择第三个标签“全类型调试”或第五条标注，再切换 templates。当前 session 只缓存连接参数和主题，不缓存标注或属性值；刷新后会获得五条初始标注，不需要清理缓存。组件切换不刷新页面，因此保留当前编辑；整页刷新仍按 Demo 原规则恢复初始值。

### 3.4 保留旧能力与待确认规则

| 问题        | 当前事实                                                 | 后续建议 / 待确认                                                  |
| ----------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| 隐藏字段    | renderer 只看直接父值；validator 校验全部字段            | 建议共享可见性计算；隐藏值保留还是清空、隐藏必填是否阻止提交须确认 |
| 默认值      | schema.value 不自动应用；旧 attributes 默认值仅回显      | 在对象初始化应用一次；null/undefined/空串的含义须确认              |
| NUMBER      | 旧校验存在 Number(value) 宽松转换                        | 正式迁移明确输入与提交类型；不将空白/布尔默认为数字                |
| DATE        | 旧引擎为日期时间；空日期可能显示当前时间但未发 change    | 明确是否需要日期、时区与范围；禁止把显示时间当业务值保存           |
| TIME / JSON | demo 扩展类型，旧七类不存在                              | 本次保留兼容分支，不强行映射；正式支持范围另确认                   |
| 枚举        | 严格匹配选项原生类型                                     | 保留数值/字符串区别；失效选项提示，不擅自选第一项                  |
| 只读        | 本次新模板由 mode + field.readOnly 控制                  | 生产需补任务权限与工具绑定优先级，不能只依赖 UI 禁用               |
| 后端字段    | 新 API 已存在，schema config、frames/object 身份仍待适配 | 使用真实响应或确认样例建立转换测试，不编造正式接口                 |

### 3.5 对象与标注数量策略（2026-10-27，Demo 实施，生产适配保留）

状态：以下为 2026-10-22 基于 `2796e02` 形成的设计。2026-10-27 在 Demo LabelPanel 落地配置及两条创建路径，宿主提供运行时调试选择，具体入口与验收见[场景需求](../../../src/views/scenario-iframe/requirements.md)。医疗仍为独立布局的追加实现；pc-tool 由宿主对象一对一映射面板快照，不走 Demo 的 add 分配分支。第一阶段尚未完成的生产适配与联调仍保留原任务状态。

**目标与配置归属**

交通工作台希望每次创建标注时创建一个独立对象，对象作为业务最小单位；医疗工作台允许一个对象关联多个标注。Demo 已在 LabelPanel 所在的布局业务层增加 `allowMultipleAnnotationsPerObject`，明确表示“每个对象是否允许多个标注”，不表示整个场景只能有一条标注。

- `layouts/road` 拟采用 `false`：新增标注始终新建对象，并选中新对象和新标注。
- `layouts/health` 拟采用 `true`：有有效选中对象时追加标注，否则新建对象。
- Demo 默认多标注，已提供两种策略的调试切换；布局策略独立于原 demo / templates 的组件切换。
- templates 继续只负责展示和操作事件，LabelForm 通过插槽与 ObjectForm 组合；不把对象分配规则放入展示模板或通信 SDK。当前 Demo、Health 是独立布局，修改 Demo 不会自动作用于 Health 或 Road。

**Demo 当前链路与实现位置**

场景创建标注 → `syncAnnotations({ action: "add", annotation, annotations })` → `ANNOTATIONS_SYNC` → `ScenarioMessageManager` 分发 → LabelPanel 的 `syncAnnotationState` 更新标注、去重并分配对象。对象切换后，Demo 现有监听发送 `PROPERTY_OBJECT_SYNC`，属性 iframe 展示新对象的 schema 和 values。

现有追加分支增加策略判断：只有允许多标注且存在有效选中对象时追加；单标注模式复用其后的新建对象分支。追加目标须属于当前标签且可接收标注，不能误写入隐藏对象或其他标签的对象。新对象使用独立 objectId、关联原 annotationId，Demo 属性初始化为 `{}`，不复制上一对象的已填值。

**选中、去重与历史数据边界**

- Demo 两种模式均选中新标注；多标注模式保持 objectId，单标注模式同时切换 objectId。沿用入站消息抑制机制，避免激活消息循环。医疗独立布局的追加分支仍未同步更新 annotationId，后续生产适配单独处理。
- 策略判断保留在已有关系去重之后，重复 add 不创建重复对象或关联；仅 add 分配对象，update、active、sync 不重建对象。
- 缺少有效标签时不得凭空推断归属；是否阻止绘制或提示补选标签，待场景交互明确。
- 策略只影响后续新增，不自动拆分历史多标注对象，也不靠重放 add 恢复历史数据。Demo 切换策略不得隐式迁移已有关系。
- 当前删除最后一条标注会保留空对象及属性。交通若要求全生命周期一一对应，还需明确删除标注是否级联删除对象，以及合并、关联变更、历史加载的约束。跨帧 trackId 与当前对象粒度另行确认，不能用新增分支替代完整生命周期规则。

后续验收重点：单标注模式连续新增产生不同对象并正确切换属性表单；多标注模式追加保留原对象属性且选中新标注；无选中对象时正确新建；重复消息不重复建对象；编辑、激活和全量同步不改变既有归属；切换组件或策略不丢失数据；旧对象属性不串入新对象。删除与跨帧行为在需求确认后补入验收。

## 4. 第一阶段的分段执行计划

### P0：调试基座（本次）

实施：按 3.3 的最小路径构建样本、组件切换和旧引擎复用，需求落在 `templates/requirements.md` 与场景页面需求中；不改旧 dynamic-form 类型/渲染器，不替换默认 demo。

参考：demo PropertyPanel 的 ready/注销与字段补丁模式；LabelPanel 的对象 ID 合并、全对象收集；旧 renderer 的 props/events/validate。

验收：七类可见、初始值合法、数据工厂相互独立；编辑后切换旧/新模式仍回显；原样本可用；提交定位错误对象；只读不回传；主题正确。局部测试、格式/lint、显式应用类型检查、构建和浏览器检查分开记录。

防错：不要拷贝旧 iframe 页、创建第二个消息客户端、在 templates 导入 mock、为切换调用 refreshPlatform 或以 demo 收集结果直接调用后端。

### P1：锁定生产视图模型和接口转换

实施：核对当前 api.ts、type.ts 和实际调用方；梳理标签配置、对象、属性值、标注、帧的字段关系，定义公共 UI props 与 API 适配。逐一替换公共模板/业务布局的过期 API 导入和旧回执。在真实后端或已确认响应 fixture 上完成加载恢复闭环。

参考：`api.ts` 的 getTaskInfo、标签/帧/标注请求；`type.ts`；`layouts/health/LabelPanel.vue`；宏观报告中的保存身份与帧结构待确认表。

验收：空/失败/未部署接口有可重试状态；业务码失败不得读成功数据；转换保留 0/false/数组与原 ID；应用 typecheck 和 SDK build 通过；生产布局不导入 demo。

防错：不得用 demo fixture 兜底真实失败，不恢复已删除旧 API 来掩盖适配，不假定任务级全局属性等于标签级属性。本段是生产功能的前置依赖，不能凭接口已写就跳过。

### P2：公共属性表单完整化

实施：沿用 P0 渲染路径，建立 schema 解析、默认值初始化、可见性、校验与错误格式统一规则。按已确认策略处理父子联动、历史非法值和清空；完善空表单、只读、主题、长文案和错误提示。旧 renderer 若需改变共享行为，先检查旧动态表单入口全部调用方，避免回归。

参考：`DynamicFormPanel.vue` 控件与主题；`validation.ts` 规则；`templates/PropertyForm.vue` 桥接；`src/dynamic-form` 旧加载及保存逻辑。

验收：每类空值/合法/非法边界；默认值只应用一次；父字段切换不误提交；所有对象使用同一校验；父级快照不触发 change 循环；浅深主题、窄 iframe 与日期浮层可用。

防错：不重复实现七套控件，不把 validate() 当返回布尔；不只修界面校验却保留不同的收集规则；不在未经确认时静默清除隐藏值。

### P3：公共标签与对象交互

实施：在 `templates/LabelForm.vue` / `ObjectForm.vue` 完善当前标签、对象列表、对象选择/创建/删除、标注关联/解除及状态展示；layout 负责规则和集合更新。先固定一个对象多标注、删除剩余标注、切标签等行为，再迁入 UI。已有交互以 demo 和旧业务调用方为依据，不凭模板占位猜新需求。

参考：demo LabelPanel 的 handleLabelActiveChange、syncAnnotationState 和相关事件；demo 模板作为 UI/事件参考；公共 ObjectForm 的 props/emits。

| 功能               | 当前参考与缺口                                         | 实施要求                                                                                     |
| ------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 标签选择与展开     | LabelForm 使用 items/active、active-change             | 标签变化选择其合法对象；空标签显示空态；属性配置跟随标签，不创建新的标签中心 CRUD            |
| 对象选择与命名     | ObjectForm 已有 active-change/list-change 和重命名输入 | 保留按 ID 选择与取消；补名称校验、保存/取消及只读禁用；名称是否唯一需业务确认                |
| 新标注分配对象     | LabelPanel.syncAnnotationState 的 add 分支             | 区分新建与关联已有对象，初始属性在创建动作落入 form；active/update/sync 不重复建对象         |
| 关联标签           | ObjectForm 已 emit relate，当前 demo layout 未消费     | 确认含义是改对象所属标签还是追加关系；确定 schema 变化时旧属性迁移/丢弃策略后接入选择交互    |
| 合并对象           | ObjectForm 已 emit merge，当前 demo layout 未消费      | 明确目标对象、同/跨标签限制、属性冲突、标注去重与源对象清理；无规则时不得默认覆盖目标值      |
| 删除对象与解除标注 | delete/annotation-delete 分开，layout 负责关系         | 明确删除对象是否删除宿主几何、是否允许空对象；提示与实际级联范围一致，不把解除关系当删除几何 |
| 激活与回放         | annotation-active 与宿主入站 active                    | 本地发起才回发；入站定位只更新选中和面板，不造成循环                                         |

本段需要的弹窗遵循现有表单弹窗规范，模板发业务意图，由 layout 执行权限和模型规则；不能将未接入的 relate/merge 按钮视为已经实现。

验收：对象属性不串写；同名对象按 ID 区分；删除/解绑后的激活、空态和标注关系一致；宿主激活不回发无限循环；清空选择不沿用旧值；批量关系操作具有明确结果。

防错：模板不调用 API 或全局 store；不按列表索引/显示名关联；不因收到全量快照而重复创建对象；不自动复原用户已解除的关联。

### P4：业务布局加载、收集与持久化联调

实施：选择一个已明确协议的 layout 做基准，将 P1 转换和 P2/P3 UI 接入加载恢复、即时编辑、暂存/提交。构造后端约定的 frames/object/属性结构，统一 status/message/data；错误定位与重试保留编辑值，必要时防止重复提交与过期异步响应覆盖新上下文。

参考：demo 全对象收集顺序；SDK `saveAnnotations/submitAnnotations` 当前实现与 API 参数；`messages/collection.test.ts` 的握手、用途过滤和失败用例。

验收：保存→重新加载一致；暂存可保留未完成值，提交按规则阻止无效数据；保存失败不显示成功；保存后对象/标注身份可继续编辑；任务/样本切换不收旧状态；销毁后订阅与收集器均清理。

防错：不直接提交 demo state，不由 PropertyPanel 重复收集，不因 HTTP 200 忽略业务码；不把后端未联调标成通过。此段完成前不得启动 pc-tool 全数据层替换。

### P5：阶段一整体回归与交接

实施：按下面矩阵完成端到端验证，更新需求与 API 映射、调用方清单和已知限制；形成第二阶段可复用的对象定位/权限/错误提示基础，保留原 demo 对照入口。

参考：本计划、场景 requirements、旧动态表单组件 requirements、现有 demo/collection/API 测试。

验收：所有新功能有行为证据；基线失败逐项关闭或经负责方确认隔离；正式 API 成功/失败路径均验证。输出实际运行命令和结果，区分单测、构建、浏览器、后端联调。

防错：不把根 tsconfig 的空检查当应用通过；不写读取源码字符串的 UI 测试；不只测当前对象或正常保存；不以 mock 通过替代后端验证。

## 5. 验证矩阵与阶段退出条件

| 层面 | 必测情形                                               | 证据                                  |
| ---- | ------------------------------------------------------ | ------------------------------------- |
| 数据 | 七类型、0/false、空/数组、严格枚举、日期时间、独立对象 | 纯函数/fixture 行为测试               |
| 模板 | 七控件、只读、无对象、父级回填、错误展示               | 挂载真实组件的行为测试                |
| 通信 | ready 补发、字段即时回传、延迟消息按 ID 更新、卸载     | layout + 消息测试                     |
| 切换 | 原 demo↔templates，切对象后回来，编辑后切换           | 浏览器验证保留 label iframe 与 values |
| 收集 | 多对象错误定位、暂存跳过提交规则、不重复收集           | collector 行为测试                    |
| API  | 包装业务码、空响应、失败重试、保存恢复、身份回填       | 适配测试与真实联调记录                |
| 工程 | 格式、lint、显式 tsconfig.app、SDK/应用构建            | 命令日志，单列既有失败                |

`7d96725` 的历史基线有 8 项场景/API 测试失败、应用类型错误及 health 已删除导入导致的构建失败。`6bfbfdc` 已修复 getTaskInfo 测试命名与 health 查询入口，本次恢复需重新记录实际结果，不能继续把旧失败数量和构建阻断当作当前事实。P1/P4 必须处理其所依赖的剩余契约问题后，才能声明第一阶段正式可用。

完成顺序：P0 → P1 → P2/P3 → P4 → P5。P2 与 P3 在模型确定后可以并行；没有确认后端契约时可以继续 demo UI 开发，但不能交付生产保存闭环。不承诺缺乏接口信息支撑的精确工期。

## 首次实施与验证记录（2026-10-21，基线 7d96725）

本轮完成 P0 调试基座：新增全类型标签、对象与标注工厂，标题旁切换入口，公共 PropertyForm 的旧引擎桥接，schema 消息回填和全对象校验。P1～P5 为后续开发计划，尚未实施；未修改旧 dynamic-form 类型、旧渲染器与原 demo PropertyForm，未新增依赖。

切换方案已通过浏览器验证调整为同 iframe 消息切换。快速输入后立即双向切换，备注和多选数组均保留；PropertyPanel 即时更新当前展示快照，再按 objectId 回传，label 仍持有完整业务状态。未增加收集器、定时等待或第二份对象 store。

| 验证项                                                                                    | 实际结果                                                                                                                     |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 本次四组行为测试：demo、formDebugMock、propertyPanel、labelPanel                          | 25 项通过，覆盖原示例、七种类型、数组独立性、快速切换、必填错误、0/false、只读、回填与卸载                                   |
| `corepack yarn exec vitest run src/views/scenario-iframe src/api/scenario-iframe.test.ts` | 81 项中 73 通过、8 失败；失败仍为原 facade 导出 4 项、road-2d 注册 1 项、getTask 改名 1 项、API redirectOnNotFound 断言 2 项 |
| `corepack yarn exec vue-tsc --noEmit -p tsconfig.app.json`                                | 未通过；已有 API/health/layout 等类型错误，本轮 demo/templates 修改文件无诊断                                                |
| `corepack yarn exec vite build` 及 SDK 构建                                               | 均被 health/LabelPanel.vue 引用已删除的 getScenarioLabelListApi 阻断；不宣称完整构建成功                                     |
| Chrome 本地 demo                                                                          | 七类控件可访问，双向快速切换保留文本/数组，清空必填后提交显示错误，修正后错误消失，属性表单浅深色主题可切换                  |

本次变更文件的 ESLint（零警告）、Prettier、HTML 两段模块脚本语法检查及 `git diff --check` 均通过。构建自动生成文件已恢复到本轮开始时的状态，保留原有 `ATreeSelect` 声明。

浏览器检查发现原 demo 对象列表的深色选中背景与文字对比度不足，属于保留的旧模板样式；后续标签/对象阶段统一处理。后端真实加载、保存及 pc-tool 接入未在本轮联调，不能用 demo 收集与打印结果代替持久化验收。

## 最新代码恢复与验证记录（2026-10-21，基线 6bfbfdc）

恢复来源为 `stash@{0}`“动态表单”（`0ef96e0526734b236c14aec4ede2544c2afa33d2`）。开始时 stash 已应用并产生三个冲突，本次只合并现有内容，不重复 apply；原 stash 保留作为备份，不创建提交。

三个冲突文件分别为 `ScenarioDemo.html`、`layouts/demo/LabelPanel.vue` 和场景 `requirements.md`。保留上游管理器职责拆分、布局自行接收标注、标签就绪后初始化以及仅监听 objectId 的快照策略；将新增 schema、全类型 mock 和表单切换叠加到新链路。原 demo PropertyForm、旧字段类型和 DynamicFormPanel 未修改，无新增依赖。

新增跨协议回归通过真实注册消息入口验证：标签业务就绪 → 同步五条标注 → 激活第五条 → 编辑文本和多选 → 同对象激活不回流快照 → 切其他对象再返回 → schema 与值恢复 → 全对象提交收集。该用例补充上游的快照防回流测试，不恢复已删除的 annotationInfo prop。

| 验证项                                                                                    | 本次实际结果                                                                                                                                                                |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `corepack yarn exec vitest run src/views/scenario-iframe src/api/scenario-iframe.test.ts` | 83 项中 76 通过、7 失败；本次恢复的行为用例和上游快照用例通过。失败为旧 facade 导出 4 项、road-2d 注册 1 项、API redirectOnNotFound 断言 2 项，相关实现与测试均未在本次修改 |
| `corepack yarn exec vue-tsc --noEmit -p tsconfig.app.json`                                | 未通过，仍有既有 API、health、SDK 等类型错误；恢复的 demo/templates 文件无诊断，不能据此宣称整个应用类型检查通过                                                            |
| `corepack yarn exec vite build`                                                           | 通过；首次遭遇 components.d.ts 写入异常，重试成功。仍有既有构建警告，包括大体积 chunk                                                                                       |
| `corepack yarn exec vite build --config vite.sdk.config.ts`                               | 通过；只验证构建，不代表 SDK 已通过外部工作台部署或真实接口联调                                                                                                             |
| 恢复范围的 ESLint / Prettier                                                              | ESLint 零警告、Prettier 通过；HTML 两段模块脚本语法检查通过                                                                                                                 |
| Chrome 本地 demo                                                                          | 默认原 demo；就绪后同步五条标注；templates 七类控件可展示；快速双向切换保留文本和多选；切换对象后回显一致；必填错误可定位，修正后消失                                       |

本次校验不调用真实写入接口。P1～P5、第二阶段质检和第三阶段 pc-tool 仍未实施。保留用户原有 `.gitignore` 和 `ATreeSelect` 声明变更，构建生成器移除的声明恢复到开始时状态；本次只将恢复范围文件标记冲突解决。

## 标签与对象首轮实施记录（2026-10-22，基线 90c546d）

本轮先在现有 Demo 模型上完成 P2 的公共 UI 和交互链路，不代表 P1 后端模型适配、完整 P2 或第一阶段整体完成。

- 公共 `LabelForm` 保留 `{ label }` 作用域插槽，不导入 `ObjectForm`；对象过滤、数量聚合、状态和通信由 `layouts/demo/LabelPanel.vue` 负责。工作台定制放在 `layouts/road` 等对应目录，允许独立替换标签或对象组件。
- `ScenarioDemo.html` 增加标签/对象两个独立切换器，通过消息切换组件，不导航或重建 iframe。默认保留原 Demo，四种组合保留已保存的名称、属性值和选择。
- 对象操作覆盖选择/取消、名称修改/空名校验/取消、显隐、确认删除及标注选择/确认删除。标签层补数量、全部对象显隐及确认删除，删除不移除标签配置。`quality/view` 公共模板禁止改名删除，允许浏览与临时显隐。
- layout 先清理本地对象及全部关联标注，再通知场景删除；隐藏选中对象时清理属性/标注选择。一个对象多条标注时，单条隐藏只清除该标注的选择，其他可见标注仍可用。场景 `visible` 为 Demo 运行态，不承诺后端保存字段。
- 旧操作核对以 `pc-tool/src/components/Instance` 和 `DataManager.ts` 为依据，旧 dynamic-form 只负责属性渲染。关联/合并仍缺业务实现，公共模板移除空按钮、保留事件兼容；追踪 ID、跨帧分组及批量属性由后续工作台适配处理。
- 原 `layouts/demo/templates`、dynamic-form、road 业务接入未修改；没有增加依赖。公共模板使用现有主题变量，修复深色标题和操作图标对比度。

验证记录：新增真实 Ant Design 交互测试 9 项通过，覆盖四组合切换、多个关联标注显隐/删除、取消/确认、只读和入站隐藏同步；原四组 Demo/属性回归 26 项通过。场景/API 共 92 项，85 通过、7 项仍为既有 facade 导出、road-2d 注册、API 请求配置断言失败。显式应用类型检查仍未通过，本轮修改的公共 LabelForm/ObjectForm、Demo 布局/测试与类型文件没有诊断；根 `yarn type-check` 不能替代显式应用检查。

Chrome 实测通过：重命名后双向切换保值；隐藏/显示同步宿主标注表格；删除取消保留对象，确认后宿主关联标注移除；浅深色公共模板可读。浏览器记录未发现 error。Demo 数据仅用于界面及消息链路验证，没有调用真实保存接口。

本轮修改文件的 ESLint、Prettier 和 `git diff --check` 通过。常规 `vite build` 两次因 Windows 写入 `src/types/components.d.ts` 的 UNKNOWN 错误中断；使用临时配置仅关闭组件声明自动生成后，应用生产构建通过（仍有大 chunk 警告），临时配置已删除。该结果验证代码可打包，不表示原始构建命令的问题已修复。声明文件保留原有 `ATreeSelect`，只新增本次确认浮层需要的 `APopconfirm`。
