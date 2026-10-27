# 场景公共模块迁移可行性与三阶段计划

后续细化：[第一阶段详细开发计划与方案](./phase-one-development-plan.md)。其中 P0 提供七类属性 mock 与原 demo / templates 切换；本报告仍保留此前架构核查的基线与三阶段范围。

第二阶段细化：[公共质检表单与历史开发计划](./phase-two-development-plan.md)（2026-10-22，公共模板与 Demo 接入已实现）。旧 quality-comment 仅作为表单内容和功能点参考；公共 QcForm/QcHistory 已在当前 Demo 质检弹窗与历史中展示，沿用现有通信和 quality-submit 收集逻辑。公共 ObjectForm 增加质检按钮，打开现有弹窗并携带被点击对象的信息。保留 `layouts/demo/templates` 原组件，调整限于公共 UI、Demo 编排、宿主及 mock；真实保存和生产工作台接入仍未完成，验证记录见第二阶段计划末尾。

第三阶段细化：[pc-tool 接入与业务数据层迁移完整开发计划](./phase-three-development-plan.md)及[当前状态与后续修改计划](./phase-three-status-and-follow-up.md)（2026-10-26）。完整目标包含公共查询、对象关系、属性、保存提交和质检职责迁移，同时尽量保持旧版 pc-tool 样式与交互，工作台定制放在 `layouts/road`。当前实现仅为公共模板 UI 试接与旧命令桥接；原试用文档已改为历史记录，不再定义最终架构。本文下方带历史日期的核查结果保留为基线，阶段三实时状态以新状态文档为准。

## 当前工作安排与保留设计（2026-10-22，2796e02）

已认可通过布局层配置区分“交通每次新增标注创建独立对象”和“医疗向当前对象追加标注”的设计方向，详见[第一阶段计划 3.5 节](./phase-one-development-plan.md#35-对象与标注数量策略2026-10-22设计保留暂缓实施)。该项暂缓实施，待场景需求明确后再改代码；选中同步、去重、历史关系保留及删除生命周期边界一并登记，不提前改变当前 Demo 或生产布局行为。

本轮第二阶段已完成公共表单、历史和对象质检入口，布局负责上下文、收集和定位。意见保存与样本通过/驳回保持独立；后端契约和定位字段仍须以当前实现及已确认接口为准。本轮完成不代表第一阶段全部完成，也不代表后端持久化已联调。

## 标签与对象模板进展（2026-10-22，90c546d）

已在 P0 基座上实现 P2 的首轮 UI：公共 LabelForm 通过作用域插槽交由 layout 组合 ObjectForm，工作台定制仍放在 layouts/road 等对应目录。Demo 的标签、对象可独立切换原 demo/templates，保留状态；补齐对象重命名、显隐、确认删除、标注选择/确认删除，以及标签级对象批量显隐/确认删除。删除清理关联标注，标签配置与其他标签对象保留。

对象操作来源已核对：旧 dynamic-form 负责属性渲染，显隐/删除实际位于 pc-tool 的 Instance 及 DataManager；trackId、跨帧分组、合并和批量属性仍需工作台规则，不把 Demo 的关联/合并占位按钮当成完成能力。此次未开发 road 实际接入及后端持久化，完整验证记录见第一阶段计划末尾。

## 上次恢复核查（2026-10-21，6bfbfdc）

本次将基于 `7d96725` 的“动态表单”stash 适配至 `feature/v0.8` / `6bfbfdc`。三阶段目标不变，当前仅恢复 P0 调试基座。以下更新覆盖后文历史研究中对应的旧结论：

- `ScenarioMessageManager` 只提供通信注册能力，不再保存或透传 `annotationInfo/taskId`。demo 标签布局自行消费 `ANNOTATIONS_SYNC`，初始化后通过 `LABEL_PANEL_READY` 通知宿主补发最新标注；iframe load 不再承担业务同步。
- 普通属性快照只监听对象 ID，属性编辑和同对象激活不回流快照；就绪请求、对象切换及错误定位仍携带 schema 和当前值。属性面板先更新展示快照再按对象 ID 回传补丁，因此切换原 demo / templates 不依赖旧深监听。
- 上游 health 布局已改为 `scenarioIframeApi.getLabelConfig(taskId)`，读取 `config.labels`；旧查询导入造成的构建阻断已修复。本次应用与 SDK 构建均通过，不能继续沿用历史“构建被删除导入阻断”的结论；构建通过仍不等于外部发布与后端联调完成。
- 当前场景/API 测试为 83 项中 76 通过、7 失败；剩余为旧 facade 导出、road-2d 注册和 API 配置断言。显式应用类型检查仍有既有错误，恢复范围内的 demo/templates 文件未报错。真实后端加载与持久化仍未联调。
- Chrome 本地验证通过五条标注初始化、七种控件展示、双向表单切换、跨对象回显及必填错误定位。完整恢复结果见第一阶段计划末尾，历史验证不代表当前结果。

## 历史架构研究（基线 7d96725）

日期：2026-10-21。以下保留此前研究记录，其中“当前”“本轮”均指 `7d96725` 基线。范围：架构熟悉、业务迁移可行性、阶段目标与验收边界；不包含逐文件实施步骤、代码改造或工期承诺。

本次修订：以上次 `ddc4266` 报告为基线，核对最新 `7d96725` 的 demo 类型、回执、API 命名和文档更新。下文“已接入接口”表示已存在 HTTP 请求封装或 SDK 调用链，不代表真实后端联调通过。三阶段目标保持不变；demo 已完成新回执与独立类型调整，剩余门槛集中在公共类型、生产布局、保存数据适配和 SDK 发布验证。

## 1. 结论与研究边界

**迁移方向可行，已有场景基底值得继续建设；当前还不能直接接管 pc-tool 的完整业务数据层。** 三阶段顺序合理：先完善标签、对象和属性表单，再完善质检，最后在 pc-tool 中完成业务数据职责的转移。

| 判断                                         | 置信度     | 依据与限制                                                                                             |
| -------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| 标签、对象与动态属性表单可以在现有框架内完善 | 高         | 已有模板注册、布局编排、对象关系模型和收集机制；旧表单已有可复用的渲染与校验能力                       |
| 旧质检可以迁入 QcForm / QcHistory            | 高         | 已有评语编辑、历史与真实接口；需要迁移业务规则并替换旧入口通信，生产场景模板目前仍占位                 |
| pc-tool 可以接入并统一业务数据管理           | 中，附前提 | 新接口覆盖任务、标签、帧、资源及标注读写，但布局适配、几何转换、保存后身份恢复、撤销和跨帧状态尚未贯通 |
| demo 可作为完整生产实现直接复制              | 不成立     | demo 使用独立 mock 和模板；按钮仍只收集/打印，展示的 SDK 示例已具备请求编排，二者不能混为已联调闭环    |

本文将“已核实”用于当前代码事实，“建议”用于迁移方案，“待确认”用于源码无法决定的业务或后端契约。当前结论基于源码、需求文档和有限的本地检查，没有进行浏览器交互验收或后端联调。

研究基线：

- `fe-management`：当前 `feature/v0.8` 分支，HEAD `7d96725`；本轮增量范围为 `ddc4266..7d96725`。初版基线为 `shenchaoyi` / `f804d76`。
- `xtreme-frontend`：沿用此前 `dev` / `becc944` 的研究结论；重点分析 `pc-tool`，辅助检索 `image-tool`，本轮未重新扫描该仓库。
- `fe-health`：沿用此前 `e0516e7` 的工作台形态和既有质检入口核查，本轮未复查医疗业务。
- 前两个仓库进入研究时已有未提交改动，结论针对本地工作区，不代表远端最新状态。本次只修订本报告，保留 `.gitignore`、组件类型声明及 pc-tool 环境文件等既有改动。

本轮增量结论：[E21][E23][E24]

| 变化          | 当前事实                                                                    | 对计划的影响                                                                |
| ------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| demo 回执更新 | LabelPanel/QcPanel 已返回 status/message/data，质检局部测试同步更新         | 删除“demo 仍返回 valid/errors”的旧结论；公共 type.ts 与 health 布局仍需统一 |
| demo 类型独立 | 新增 DemoLabel/DemoLabelAttribute，demo 属性链路不再导入已删除的旧 API 类型 | 可继续参考其交互和消息编排；这些类型只服务 mock，不能作为生产 API 模型      |
| API 名称变化  | getTask 改为 getTaskInfo，SDK 声明随聚合集合自动更新                        | 更新查询入口名称；旧名称的测试新增一项失败                                  |
| 源文档更新    | 新回执、真实 SDK 写入、demo 只打印、质检上下文等主体说明已统一              | 撤回“源文档仍大面积保留旧写入占位”的描述，保留具体剩余矛盾                  |
| 生产接入边界  | 核心请求实现与 SDK 流程本轮未改，生产布局仍存在旧导入和旧回执               | 三阶段顺序不变，不能把这次 demo 修订视为真实接口闭环                        |

## 2. 项目边界与场景模块架构

### 2.1 项目之间的关系

按本次目标，`fe-management` 是公共业务模块的承载方；`fe-health`、`pc-tool`、`image-tool` 是专业标注工作台。公共能力通过 iframe 嵌入工作台，工作台加载场景 SDK 进行调度。

`xtreme-frontend` 虽然还有自己的 `main` 等目录，本次不将其扩展为新的主平台改造范围。此前核查时 `fe-health` 仍有自己的属性面板和旧质检 iframe，且未发现它或 `pc-tool`、`image-tool` 已完成新 ScenarioSDK 接入；本轮沿用该基线。框架可以跨技术栈提供面板，不等于这些工作台已经完成迁移。[E1]

```mermaid
flowchart LR
  W[工作台宿主：pc-tool / fe-health / image-tool]
  R[专业运行时：绘制、选择、几何、帧与视图]
  S[ScenarioMessageClient：窗口登记、同步、中继、收集]
  M[平台 iframe：ScenarioMessageManager]
  L[layouts：业务状态、初始化、校验协调、接口编排]
  T[templates：标签、对象、属性、质检界面]
  A[公共 API 与场景业务适配]
  B[后端]
  W --- R
  W --- S
  S <-->|postMessage| M
  M <--> L
  L <--> T
  L --> A
  S -->|收集后保存、提交、审核| A
  A --> B
```

图中的“公共 API”表示代码与业务契约归公共模块维护。SDK 已调用新版接口，布局侧尚未整体适配；图表示分层和调用方向，不表示各层已经贯通。宿主可以触发 SDK 收集和写入流程，HTTP 不必全部在某一个 iframe 内执行。

### 2.2 当前分层及职责

| 层次     | 当前代码位置                                     | 已核实职责                                                                           |
| -------- | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| 页面入口 | `scenario-iframe/index.vue`                      | 校验 scenarioType/taskId/itemId/layoutId，解析布局，初始化主题和语言，包裹消息管理器 |
| 布局注册 | `layouts/index.ts`、各场景 `index.ts`            | 受控懒加载；每个布局指定 component、platformType、出站事件映射                       |
| 业务布局 | `layouts/health`、`road`、`common`               | 组合模板并承担业务状态与接口；目前不同布局完成度差异较大                             |
| 通用模板 | `templates`                                      | 负责展示、输入与校验；设计上不负责路由、API 或消息客户端                             |
| 消息管理 | `messages/ScenarioMessageManager.vue`            | 入站消息透传，布局事件出站，注册/注销业务监听和收集器，克隆数据以便跨窗口发送        |
| SDK      | `messages/scenario.js`、`platform.js`、`base.js` | 窗口通信、按用途收集和销毁清理；新增真实保存、先保存再提交、问题保存及样本审核编排   |
| 接口门面 | `scenario-iframe/api.ts`                         | 通过 scenarioIframeApi 暴露 12 个新版请求入口和类型；旧命名导出已移除                |
| 请求实现 | `src/api/scenario-iframe.ts`                     | 任务、标签、帧、资源、标注查询/保存、质检记录/问题、样本提交/审核及医疗查询          |
| 演示系统 | `ScenarioDemo.html`、`layouts/demo`              | 独立 mock/模板、消息联调；按钮保持不写入，代码区更新为新版 SDK 用法                  |

这是“模板提供能力，布局拥有业务，消息层提供通信”的设计。不能因为目标文件是 `LabelForm.vue`、`QcForm.vue`，就将数据请求、对象状态和 postMessage 全部搬进模板。[E2]

### 2.3 数据模型与通信机制

当前模型区分三种实体：[E3]

- 标签：标签定义以及属性配置。
- 业务对象：`id / label / labelKey / annotations / form`；关联一个标签，拥有属性值，并关联多个绘制标注 ID。
- 绘制标注：`annotationId / annotationName / annotation`；`annotation` 保存场景相关内容。

因此，**标签下的业务对象与画布上的一个框不是天然一一对应关系**。这对交通连续帧和医疗多形状关联都很重要。

工作台向平台发送 `ANNOTATIONS_SYNC`，动作包含 `sync / add / update / delete / active`。当前实现中，`sync` 用于全量对账、清理过期关联；`add` 才会按当前激活标签/对象分配新标注。不能用“给空面板发一次全量列表”代替历史对象及其属性的加载恢复。

平台通过 `ANNOTATION_ACTIVATE`、`ANNOTATION_REMOVE` 请求工作台定位或删除；自定义业务消息经宿主中继。普通完整业务状态不默认回传并缓存到宿主。

暂存和提交通过 `COLLECT_DATA` 按 purpose 收集。当前预定义用途是 `annotation-draft / annotation-submit / quality-submit`，也允许自定义用途。每个 iframe 独立握手和回执，同类型多个 iframe 的结果分别保留；未参与者会跳过，接受后超时则失败。[E4]

**新版 SDK/消息基类及 demo 的标签、质检收集器已采用 `{ status, message, data? }`；health 布局和公共 `type.ts` 的 ScenarioCollectResponse 仍沿用 `{ valid, data, errors? }`。** `base.js` 只提取 status/message/data，不转换旧 valid/errors；提交和问题保存只拦截 `status === false`。因此 health 的旧校验失败仍不能可靠传到新版业务入口；demo 已修复这一回执字段问题，但不等于生产布局与 API 数据结构已贯通。

`saveAnnotations()` 收集暂存数据，将每项 `data.frames` 顺序合并后保存一次；`submitAnnotations()` 收集并检查后先保存，只有保存返回 `true` 才提交样本。它们没有自动将当前布局的 labels/objects/annotations 状态转换为后端帧对象，也不合并同一 frameId 的重复快照。`saveQualityIssue()` 按回执逐条保存问题；`reviewSample()` 单独审核，不隐式收集或保存意见。[E4][E21]

需要保留这个通信基础，同时补充生产业务的“必需面板已就绪、结果完整、任务上下文正确”判断。**收集 Promise 完成不等于完整业务数据已收齐，更不等于已保存。**

### 2.4 SDK、鉴权与部署限制

已有构建配置以 IIFE 和 ES 两种 SDK 为发布目标：`dist/sdk/scenario-client.js`、`scenario-client.es.js`。外部工作台的预期接入方式是普通 script 或模块；**本次独立 SDK 构建失败，当前版本不能据此认定可发布。**[E5]

当前场景端发送和接收固定使用 `window.location.origin`，因此现有实现以同源部署为前提；不同端口也属于不同源。跨域支持不能仅靠换 iframe URL 或修改平台端 targetOrigin 得到。

新 `/scenario-iframe/...` 路由要求鉴权；旧 `/tool/dynamic-form` 和 `/tool/quality-comment` 路由标记不要求路由鉴权。迁移必须核对实际登录态、Cookie、反向代理路径和 iframe 加载结果，不能继承旧入口“页面一定可以打开”的假设。[E6]

SDK 已引用新版 API，依赖链进入 `http.ts → router`，不再满足旧“只有写入占位、可裁剪应用依赖”的前提。本次构建沿该链加载应用模块，并因 health 布局仍引用已移除的 `getScenarioLabelListApi` 失败。构建配置中相关旧注释也已过时。修复入口衔接后，还需验证 HTTP baseURL、Cookie、登录跳转和应用依赖在外部宿主中的行为；当前没有成功发布产物的验证结论。

## 3. 现阶段代码完成度

| 位置                  | 已有能力                                                                       | 仍缺少或需要收敛的部分                                                                        |
| --------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| 公共 LabelForm        | 标签手风琴、激活与插槽                                                         | 完整业务选择规则、模式约束由布局补齐                                                          |
| 公共 ObjectForm       | 激活/取消、重命名、删除、关联标注列表与选择                                    | relate/merge 仅发事件，父布局没有完整业务处理                                                 |
| 公共 PropertyForm     | TEXT、NUMBER、BOOLEAN、ENUM、DATE、其他类型 textarea；简单必填/长度/范围校验   | 旧表单控件覆盖、条件联动、完整值契约、默认值初始化、全局只读                                  |
| health/LabelPanel.vue | 原有标签加载流程、对象内存状态、标注动作分发和收集逻辑                         | 标签查询仍引用已删除导出；历史回填、按标签过滤、对象动作、错误/切上下文处理及新收集契约未完成 |
| road/Pc.vue           | 已注册 road/pc，放入三个公共模板                                               | 尚未传业务数据或组织消息与收集，不是已完成的 pc-tool 布局                                     |
| 公共 QcForm/QcHistory | 模板与 common 布局入口                                                         | 目前仅占位，无旧质检完整业务                                                                  |
| api.ts / 请求层       | 12 个新版请求入口，包含标注读写和样本提交/审核                                 | 调用方旧导出迁移、业务对象映射、真实响应与权限联调                                            |
| SDK                   | 暂存、先保存再提交、顺序保存问题、独立样本审核                                 | 与现有布局的回执/数据适配、必需参与者完整性、保存后身份恢复及独立发布                         |
| demo                  | 多标签、多对象、独立属性面板、质检输入与历史查看；独立类型和新版回执、SDK 示例 | 按钮仍不写接口；业务 data 仍为本地模型，不覆盖生产全部控件、权限、帧/轨迹与持久化             |

关键证据：[公共属性模板](/D:/document/code/fe-management/src/views/scenario-iframe/templates/PropertyForm.vue:16)、[对象事件](/D:/document/code/fe-management/src/views/scenario-iframe/templates/ObjectForm.vue:136)、[医疗业务布局](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/health/LabelPanel.vue:9)、[道路布局](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/road/Pc.vue:1)、[质检占位](/D:/document/code/fe-management/src/views/scenario-iframe/templates/QcForm.vue:1)、[历史占位](/D:/document/code/fe-management/src/views/scenario-iframe/templates/QcHistory.vue:1)。

旧 `getScenarioAnnotationApi()` 已从门面移除，不能再描述为“当前只返回任务详情”。新版 `getTaskInfo()` 与 `queryAnnotations()` 明确分开；前者本轮由 getTask 改名，后者查询任务样本的人工/模型结果。已有 API 封装并不表示布局已使用它恢复对象与属性，目前没有对应的历史加载闭环。[E7][E24]

### 3.1 新接口已经明确的范围

下表为代码中的相对请求路径，部署前缀由 HTTP baseURL 决定；它描述前端契约，不代表服务已经部署或响应已验证。[E7][E22]

| 能力           | 新入口及请求范围                                                                                                             | 当前边界                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 任务与标签     | getTaskInfo：`GET /task-items/{taskId}`；getLabelConfig：`GET /annotation-tasks/{taskId}/label-config`                       | 标签包含 labels/globalLabels；布局仍需适配新版结构，config 仅约束为 JSON      |
| 帧与资源       | getFrames：`GET /annotation-items/{itemId}/frames`；queryResources：`POST /annotation-items/{itemId}/frames/resources/query` | 帧返回分页但方法暂无分页入参；资源必须提供 frameIds                           |
| 标注查询       | queryAnnotations：`POST /annotation-tasks/{taskId}/items/{itemId}/annotation-results/query`                                  | 可按 frameIds 查询，省略查询全部；返回 HUMAN/MODEL、覆盖关系和几何数据        |
| 标注保存与提交 | saveAnnotations：同前缀 `/annotation-results/save`；submitSample：同前缀 `/submit`，均为 POST                                | 保存提交帧的完整人工快照，返回布尔值；提交样本成功允许没有 data               |
| 质检历史与意见 | `GET /quality-tasks/{qualityTaskId}/quality-records`；`POST /quality-tasks/{qualityTaskId}/quality-issues`                   | 历史按提交记录分页；意见逐条保存并返回问题 ID                                 |
| 样本审核       | reviewSample：`POST /quality-tasks/{taskId}/items/{itemId}/review`                                                           | APPROVED/REJECTED；驳回带 reason/feedbackType；路径任务 ID 的文档说明仍有歧义 |
| 医疗查询       | getOhifMetadata / getOhifStudy                                                                                               | 已有请求入口；元数据结构仍为 unknown，本次不扩展医疗业务分析                  |

普通包装接口检查业务 `code` 为字符串或数值 0；需要数据的接口拒绝 null/undefined，列表入口检查外层数组。保存保留 false，提交样本仅检查业务码；医疗原始元数据采用单独的原样响应路径。这些是基础校验，不能证明深层对象、权限和全部响应契约已验证。

### 3.2 尚未贯通的关键接口边界

- **布局与门面兼容：** health 布局和旧 facade 测试仍调用已移除函数，公共 PropertyForm 仍引用已移除类型。本次显式类型检查及 SDK 构建均证实此断点；demo 已改用本地独立类型，本轮应用类型检查没有报告 demo 文件错误。
- **回执与保存结构：** demo 已统一 status/message，health 仍返回 valid/errors，公共收集类型也未更新。demo 标签 data 仍为对象状态而非 SDK 所需的 { frames }；质检仍为 annotationId/opinion，而新接口要求 issueLevel/description 等字段。回执统一与业务 DTO 转换是两个验收点，不能直接把 mock 数据写入 API。
- **保存后对象身份：** 新保存协议有 id/frontId，但只返回 boolean，没有 pc-tool 当前使用的 frontId → 后端 objectId 回填结果。保存成功后的 ID 恢复方案仍待确认，不能沿用旧“直接读取保存响应映射”的假设。
- **全局标签属性：** 标签配置区分 labels/globalLabels，结果查询含 globalLabelAttributes，但当前保存 DTO 只有 frames。需确认这部分与“内部标签”目标的业务对应关系及写入方式，不能认为全部标签属性已能持久化。
- **任务上下文：** 最新接入文档已明确质检场景 params.taskId 表示质检任务 ID，SDK 便捷方法将其用于问题保存及审核。底层审核接口文档的路径是 quality-tasks，参数表仍称“标注任务 ID”；质检模式同时读取标签、标注结果时所需的标注任务 ID 仍需明确来源与映射。应按当前前端约定接入并完成后端契约核对，不以字段同名推断含义。
- **完整性与失败：** 无收集参与者会得到空数组；标注便捷入口可能继续保存空 frames，问题保存会直接返回 true。已有面板缺失、同帧多个回执、部分问题已保存后失败以及任务切换的处理，都还需要业务层约束。

上述是源码或本地检查已经能定位的前端缺口；后端是否能正常响应、是否具备幂等或事务保证，本次没有运行证据。[E21][E22][E23]

## 4. 第一阶段的迁移可行性：标签、对象与属性表单

### 4.1 应复用什么

旧动态表单已分成入口适配与可复用渲染器。`views/dynamic-form/index.vue` 负责旧 `READY / INIT / SET_CONTEXT / CHANGE / REQUEST_VALIDATE` 协议；`components/dynamic-form/DynamicFormPanel.vue` 负责字段 UI；`dynamic-form/validation.ts` 负责校验。旧模块本身不查询标签、不管理对象，也不保存业务结果。[E8]

建议复用渲染、条件显示、值归一化和校验能力；由新的 PropertyForm 承接场景表单模型，布局提供 schema/值并协调全对象校验。旧 iframe 协议没有必要再嵌套进新平台 iframe。

| 能力     | 旧动态表单                                                    | 当前公共场景属性模板             | 迁移判断                           |
| -------- | ------------------------------------------------------------- | -------------------------------- | ---------------------------------- |
| 控件     | RADIO、MULTI_SELECTION、DROPDOWN、TEXT、NUMBER、DATE、BOOLEAN | 主要按 valueType 选择简化控件    | 旧能力可复用，但需要映射新属性协议 |
| 条件显示 | parent/parentValue，支持标量或数组父值                        | 无对应完整实现                   | 应纳入第一阶段功能范围             |
| 日期时间 | DATE 控件输出日期与时分秒                                     | DATE 仅日期；TIME 仅 demo 有分支 | 日期、日期时间、时间需明确区分     |
| 附加展示 | 单位、描述、必填标记                                          | 主要为名称与必填                 | 保留业务需要的信息                 |
| 只读     | 全局 disabled 与字段 readOnly                                 | 主要为字段 readOnly              | 需要由模式统一约束标签、对象和属性 |
| 校验     | 必填、类型、枚举、数字范围、范围配置错误                      | 必填、长度和数值范围为主         | 复用并统一编辑/收集校验语义        |

新任务属性类型是 `attributeId + config + toolBindings`，旧字段类型是 `id + type + options + parent/parentValue...`；仅凭 valueType 无法确定枚举单选/多选、展示控件或所有联动规则。转换必须依赖确认的字段契约，不由模板猜测。[E9]

新版接口文档的标签字段表仍写 `toolBinding: Object/null`，示例与新 TypeScript 类型则使用 `toolBindings: Array/null`。这也是待联调确认的结构差异，不应由 UI 同时猜测两套正常协议。[标签字段说明](/D:/document/code/fe-management/src/views/scenario-iframe/场景工作台交互接口设计v0.8-1010.md:126)

### 4.2 需要完善的业务编排

对象关系应以场景模型为基础，并参考 demo 的有效实现：按标签过滤对象，修改当前标签时保留其他标签对象；属性回写携带对象 ID；新建标注、切换激活、删除对象与标注联动保持一致。

生产 health 布局目前给每个标签槽传完整 `state.objects`；demo 已按 `labelKey` 过滤。二者并未同步演进。`merge`、`relate` 也不能因为已有按钮就认定具备功能。合并冲突、换标签后属性保留和删除范围，需要业务规则先行。[E10]

历史恢复必须同时恢复对象、标签归属、属性和标注关联。新版 queryAnnotations 已提供查询入口，但公共 health 布局仍是原标签加载和内存对象流程，且旧导出引用尚未适配。接口返回的帧对象还没有转换为场景对象关系，不能依靠重新播放 add 随意重建历史关系。

新版 labels/globalLabels、globalLabelAttributes 与当前标签/对象/form 的关系也需在阶段一明确；当前保存只定义帧对象快照，不能假定全局标签属性会随对象属性一并落库。[E7][E22]

### 4.3 不能原样继承的旧行为

- 旧渲染器按 visibleFields 显示，但旧校验遍历完整 schema，隐藏必填字段仍可能阻断提交；迁移前要明确隐藏字段的校验和保留规则。
- 旧 schema 虽声明 `value`，渲染器主要读取传入 values；默认值初始化并未由其自动完成。
- 公共 PropertyForm 用 `当前值 ?? defaultValue` 回显，而提交校验读取对象原始 form，存在显示了默认值但数据并未写入的风险；清空为 null 也可能再次显示默认值。
- 旧字段 DATE 与新 DATE/TIME 的语义不同；未知类型转为 textarea 不能作为完整字段支持。

这些是需要纳入阶段一验收的行为边界，不应通过复制代码延续。[E8][E10]

## 5. 第二阶段的迁移可行性：质检

旧质检已经承担真实业务，迁移要保留其上下文、数据契约和操作边界，而不是仅复制 demo 的“标注 ID＋审核意见”。公共 QcForm/QcHistory 适合作为展示层，布局负责数据读取、提交协调和定位消息。

当前旧入口按 `entry=clip|object|history` 分发，核心能力包括样本/对象意见、严重程度、历史列表以及对象定位。`taskId` 表示标注任务，`qualityTaskId` 表示质检任务；创建评语必须使用真正的 qualityTaskId，不能拿 taskId 代替。[E11]

应以 `views/quality-comment/index.vue` 这个正式路由页面为迁移基准；`quality-comment/App.vue`、bridge/protocol 还有过渡代码，不能全部按现行架构复制。当前业务范围是新增意见和历史查询，未发现完整的意见修改/删除能力。

旧表单规则包括：意见 trim 后必填、最多 1000 字；严重程度为 MUST_FIX（必须修改）或 SUGGESTION（建议修改），默认必须修改。当前页面提交防重复，成功后刷新历史、通知宿主并清空草稿，失败保留草稿。历史显示时间、质检员、范围/目标、性质和内容；对象级记录在有 objectId 且未明确删除时提供定位。这些是可以迁移的业务行为。[E19]

需要在目标模块中分别表达以下动作：

| 动作           | 业务含义                                | 与新场景的关系                                                                                  |
| -------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 创建质检意见   | 对样本或对象记录问题                    | 新 saveQualityIssue 已封装真实请求，SDK 按回执逐条保存；QcForm 与布局仍待适配                   |
| 查询与查看历史 | 查阅质检轮次/记录及问题，必要时定位对象 | QcHistory 展示，布局加载和发送定位/查看事件                                                     |
| 样本标注提交   | 当前样本完成标注                        | submitAnnotations 校验、保存成功后调用 submitSample；不等同于整个任务送检                       |
| 标注任务送检   | 标注任务进入质检流程                    | 旧 submitScenarioQualityApi 已从新门面移除；原任务送检 API 仍属旧业务，需要确认与样本提交的关系 |
| 样本通过/驳回  | 对当前样本作审核决定                    | 新 reviewSample 已调用样本 review 接口，独立于意见保存；与旧任务级 PASS/FAIL 不是同一操作       |

旧意见对象包含样本、帧、对象、标签、轨迹等定位快照；demo 的 annotationId 不能直接替代这些信息。应沿用“定位标注”和“打开质检详情”两个动作的区分：前者交给宿主切帧/高亮，后者打开只读记录；样本级意见没有可跳转标注，仍应可以查看。

模式还需覆盖返修。pc-tool 的 `qc / re / readonly` 与场景的 `quality / annotation / view` 不是简单同名映射；返修可编辑且允许查看历史，不能被吞并为普通标注后丢失原能力。

已有评语和历史业务是可复用基础，新场景现在也有对应请求封装。SDK 的 saveQualityIssue 已明确为逐条顺序请求，后续失败不回滚此前成功项，便捷方法只返回 true、不汇总问题 ID；无参与者同样返回 true。因此保存时机、部分成功的展示与重试去重仍需业务确认，不能把多条请求认定为一次原子保存。

旧模块已有请求分别为：创建意见 `POST /quality-tasks/{qualityTaskId}/quality-issues`；历史按上下文查询质检任务或标注任务记录；任务送检 `POST /annotation-tasks/{taskId}/submit-quality`；任务级最终结论 `PATCH /quality-tasks/{qualityTaskId}/status`，使用 PASS/FAIL。新版场景新增样本级 `POST /quality-tasks/{taskId}/items/{itemId}/review`，使用 APPROVED/REJECTED，驳回须带 reason 和 REQUIRED_CHANGE/SUGGESTED_CHANGE 类型。两种审核粒度及枚举不能混用，样本审核如何推动任务状态仍待确认。[E20][E22]

新历史以 `list[].samples[].issues[]` 返回分页提交记录，并补充 trackId，但没有明确的单条问题 ID、frameId/frameNo 或 objectExists；仍需场景适配、稳定定位与空态规则。旧历史展示能力可以复用，不能把旧数据适配器直接当作新接口适配器。

有三项不能按“旧模块已有”直接承诺：

- 旧历史适配将 `records[].samples[].issues[]` 展平，但没有完整提供 frameId/frameNo、tracingId、objectExists，问题 ID 还使用记录、样本和序号组合。新接口虽有 trackId，仍未提供完整定位信息；历史能够显示不等于已经具备稳定详情查询与跨帧定位依据，demo qcId 不能直接作为真实接口契约。
- 当前正式页面将三项 capabilities 初始化为 true；旧入口权限还依赖宿主与后端。迁移应明确模式、任务状态和真实权限来源，不能把这一默认值或 demo viewOnly 当作完整权限模型。
- 历史 API 类型、转换 target 与旧展示类型对 taskId/qualityTaskId 的要求不一致；本轮显式类型检查也暴露了缺失 qualityTaskId。需统一业务模型，避免复制两套相互冲突的类型。[E19][E20]

## 6. 第三阶段的迁移可行性：pc-tool 接入与数据层替换

### 6.1 当前 pc-tool 拥有什么

当前新任务入口通过 `taskId + clipId` 加载；clipId 在该入口实际对应样本 item ID。主要流程如下：[E12]

```text
useTool：任务、样本、标签、帧列表
  → BusinessManager：资源与标注查询、后端模型转换
  → LoadManager：资源/对象加载、渲染对象创建
  → DataManager：帧缓存、MODEL/HUMAN/effective、脏状态、ID 映射
  → 编辑器命令：几何与属性修改、撤销重做
  → Editor：保存快照、回填后端 ID、样本提交
```

当前新版入口固定 MODEL/HUMAN 来源；旧 `getResultSources → getDataModelRunResult` 链路只用于兼容旧入口。不能按旧版本认识设计本轮主迁移路径。

MODEL、HUMAN 和 effective 有实际业务差异：对模型结果修改会生成 HUMAN 覆盖数据，originObjectId 记录来源，删除可能用 DELETE 标记表达。保存提交 HUMAN 快照，成功后按 frontId 回填后端 objectId，并清理脏状态。把屏幕上可见的 effective 列表直接作为完整保存数据，可能丢失删除和覆盖语义。[E13]

### 6.2 替换范围应按职责划分

建议目标是将业务定义、查询/写入入口、对象与属性、质检状态和保存提交编排统一到公共场景模块；交通专属结果转换放在 road 对应适配职责中，避免把所有工作台都绑定到点云模型。

| 转移或统一的业务职责                  | pc-tool 保留或适配的专业职责                 |
| ------------------------------------- | -------------------------------------------- |
| 任务/样本业务上下文与权限语义         | 点云与图像资源加载执行、二进制解析、GPU 资源 |
| 标签、对象关系、动态属性和校验        | 2D/3D 几何、坐标与相机转换、绘制操作         |
| 质检意见、历史、审核流程和定位请求    | 当前帧切换、选择与高亮、轨迹定位             |
| 标注业务模型、结果查询/保存与 ID 契约 | 渲染对象与业务数据间的序列化/反序列化        |
| 统一脏状态含义、保存结果与提交状态    | 交互命令执行、undo/redo、运行时帧缓存        |

**不应按文件名整体删除 DataManager 或 Editor。** 它们同时含业务数据和渲染运行时，需逐步转移职责。最终应只有一套权威业务状态和写入路径；过渡时可保留新旧入口用于对照与回退，但同一次编辑不能由两套业务保存流程同时写入。

### 6.3 必须接通的两端

输入端要覆盖任务/样本、标签配置、帧列表、帧资源信息、MODEL/HUMAN 结果以及对象/属性关系的恢复。新版 getTaskInfo/getLabelConfig/getFrames/queryResources/queryAnnotations 已覆盖相应查询入口；剩余工作是布局消费、分页与资源加载编排、业务模型转换及历史恢复，不能再按“只有任务详情查询”规划。

输出端要将几何、对象关系、属性、来源覆盖、删除标记、轨迹和帧身份组合成后端认可的数据。新版保存 DTO 已定义 frames/objects、id/frontId、originObjectId、reviewAction、trackId 及 modelObject/frontObject；保存仅覆盖提交帧的完整人工快照，遗漏人工对象会删除，objects 为空会清空该帧人工结果，模型原对象不变。人工修改还要求同步 modelObject，不能只传编辑器前端几何。[E22]

已有 DTO 并未完成场景对象和交通模型之间的转换。尤其新保存只返回 boolean，而 pc-tool 当前保存路径依赖对象 ID 回填；查询结果里的 globalLabelAttributes 也没有对应保存字段。应先确认保存后重新查询或其他身份关联契约、全局属性写入方式，以及同帧快照的唯一所有者；不能把 SDK 简单拼接 frames 视为已经完成数据层迁移。

pc-tool 已有新版接口可作为迁移依据：任务 label-config，item frames/resources，任务样本 annotation-results/query 与 save，以及 item submit。公共模块已封装这些业务范围，后续重点是对齐并复用既有前端适配、统一权威状态与请求路径；不能再分别建设两套同类接口，也不能仅因 URL 相同便认定响应契约兼容。[E14]

### 6.4 决定可行性的关键边界

1. **实体身份。** scenario objectId、annotationId 与 pc-tool 渲染 uuid、frontId、后端 objectId/backId、originObjectId、trackId、frameId 分别承担不同职责。必须先确认业务对象与轨迹是否对应、属性是否跨帧共享，不能统一改名为 objectId。
2. **双向修改与撤销。** 旧属性编辑进入编辑器命令链；新面板若只更新 iframe 内状态，会与几何撤销脱节。对象删除、合并、换标签、属性编辑和撤销重做需要统一的动作语义。
3. **保存完整性。** 面板未就绪、握手跳过、校验失败、保存失败均不能被当作已保存；切任务/样本后晚到响应不能写回新上下文。
4. **模式和定位。** 保留标注、质检、返修、只读行为；历史要能跨帧定位，也要处理对象已删除或样本级意见。
5. **数据规模。** pc-tool 现有帧加载有第一页 100 条的调用；新版 getFrames 返回分页却暂不接收分页参数，接口设计也未明确该请求参数，不能假定已经覆盖全样本。全量对象加载和跨 iframe 深拷贝也存在成本。需要以大样本、长轨迹、多相机证明能力，不以四个 mock 对象推断性能；点云数组和 Three.js 实例应留在专业运行时。[E15][E22]

当前还有两个应进入回归范围的边界：切帧在保存失败时会停留原帧，但切样本路径直接进入清缓存/加载，不能假定同等保护已具备；新版提交先保存再 submit，完整样本检查属于独立入口，不能声称现在每次提交都会自动完成全量检查。[E16]

## 7. demo 的正确使用方式

demo 源码中的设计思路很有价值：两个标签、四个对象、四个标注，独立属性 iframe，按对象 ID 回写；属性就绪后补发快照；标签面板作为对象属性数据持有者，属性面板不重复参与收集；标签布局提交校验遍历所有对象并定位首个错误；质检历史区分样本与标注记录。新回执字段已对齐消息基类，质检局部测试验证了失败 message、成功 data 与卸载注销；这些仍是局部编排证据，不代表真实保存闭环。[E17][E21][E23]

但 demo 使用 `layouts/demo/templates`，与生产公共 `templates` 明确隔离。只修改公共模板不会自动覆盖 demo；demo 测试通过也不能证明新公共模板无回归。后续应保留 demo 作为通信参考，并为真正使用公共模板的业务路径建立验收证据。

上轮已更新的代码展示继续使用 saveAnnotations、submitAnnotations、saveQualityIssue/reviewSample，部分流程直接取 SDK 方法的 `toString()`；本轮 `ScenarioDemo.html` 本身未变。此次变化发生在布局收集器和属性类型：标签、质检收集已返回 status/message/data；新增 layouts/demo/types.ts，在标签、属性面板、属性模板、校验及 mock 中统一使用 DemoLabel/DemoLabelAttribute。它们描述演示数据，不替代生产 API 类型。[E18][E24]

**实际按钮仍刻意不调用写入接口。** 暂存/提交、意见按钮调用 collectData 后打印；通过/驳回按钮只打印操作与上下文，未执行 reviewSample。SDK 真实请求示例与 demo 实际执行路径必须分开描述；保存/审核按钮没有网络请求不是后端失败的证据。iframe 自身的加载、鉴权和查询仍取决于所选布局，不能扩大为“整个页面无任何网络请求”。

demo 已解决旧回执字段丢失问题，但标注 data 仍是 labels/objects/annotations 等本地状态，质检 data 仍为 annotationId/opinion，尚未转换为后端帧快照或问题 DTO。按钮调用 collectData 后仍未检查 status，失败回执同样会打印“参数已输出”；因此该提示只证明收集输出完成，不代表校验成功。也未新增草稿读取及回填流程，刷新只恢复连接配置和主题，不能作为持久化恢复验收。[E18][E21]

## 8. 三阶段目标与验收门槛

### 阶段一：完善公共标签、对象与属性动态表单

**目标：** 形成可供不同工作台使用的完整前端编辑能力，并确定业务实体、字段和值的稳定边界。

范围包括标签切换与对象归属、对象选择/重命名/删除及确认后的关联/合并规则；旧动态表单能力迁移；对象初始值与历史值回填、条件显示、默认值、只读、校验；标注与对象双向联动；草稿收集与提交校验的区别。demo 新回执和独立类型已经完成，后续先统一公共收集类型与生产布局、清理旧门面引用，再以现有新版 API 接通查询恢复与保存，明确全局标签属性的写入边界。

交付物是完善的公共模板与业务布局、字段/对象数据契约、覆盖完整控件与边界的验收案例。旧渲染器和校验优先复用，通信沿用新框架，demo mock 继续隔离。

阶段验收门槛：

- 多标签、多对象之间切换无串值，历史对象/标注关系可按确认契约恢复。
- 已确认支持的字段类型与联动规则完整，0/false/空值、默认值和日期时间语义一致。
- 暂存允许未完成输入；提交校验全部应校验的对象并能定位错误；只读模式不能改变业务数据。
- 对象操作、画布标注动作和收集结果一致；明确哪些结果已联调，哪些仅为隔离演示。
- 实际布局与 SDK 使用同一回执契约；保存只接收确认后的帧快照；缺失必需面板或格式不符时不能误判完成。新版 API 的成功、失败、空数据和历史恢复有可追溯验证。

前端交互可先用隔离数据验收。当前已经有读取/写入接口定义，后续是契约适配与真实联调；仍未确认的身份恢复、全局属性和字段协议需显式登记。仅完成前端时应标记“前端能力完成、真实读写待联调”，不能等同于生产闭环。

### 阶段二：完善公共质检能力

**目标：** 在新场景体系中承接旧质检的业务能力，提供可供工作台复用的 QcForm/QcHistory。

范围包括样本与对象意见、严重程度和输入校验、历史加载/查看/定位、只读与返修行为；区分意见创建、样本提交、任务送检及样本/任务审核；以已新增的 saveQualityIssue/getQualityRecords/reviewSample 接口为基础，统一上下文、通信、部分成功和重试规则。

交付物是质检模板与业务布局、质检上下文及定位契约、意见/历史/审核的状态规则与验收案例。

阶段验收门槛：

- 真实 qualityTaskId 正确使用，标注任务 ID 不冒充质检任务 ID。
- 样本与对象意见均能正确保存和回查；失败、空历史和只读有明确表现。
- 历史记录可以查看，标注级记录能发出完整定位信息，样本级记录不错误跳帧。
- 意见提交不会隐式等同于审核通过；最终审核有独立、经确认的后端与权限语义。
- 按新文档使用真实质检任务 ID，并与底层审核接口的任务说明统一；APPROVED/REJECTED 与旧任务 PASS/FAIL 各自粒度明确；逐条问题保存的部分成功可以识别，重试不盲目重复创建。

阶段二可在阶段一对象身份和模板边界稳定后推进；无需等 pc-tool 全面替换，但其定位契约必须为连续帧预留已经确认的业务信息。

### 阶段三：接入 pc-tool 并完成业务数据层迁移

**目标：** 将 pc-tool 从业务数据自行管理的工作台，迁移为使用公共业务模块的专业绘制工作台，保持既有交通标注能力。

阶段内部按四个成果节点推进，不在此展开实现细则：

| 节点     | 成果                                            | 通过条件                                                                                                 |
| -------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 接入验证 | 新公共面板可在 pc-tool 中加载并识别上下文       | SDK 可独立构建发布，同源/鉴权/HTTP 依赖/主题/模式、窗口生命周期和通信就绪正确                            |
| 双向闭环 | 查询恢复、绘制操作、属性/质检、保存提交完整贯通 | 几何与表单无丢失，布尔保存响应下的 ID 恢复有明确方案，全局属性和逐帧快照语义确认，失败不会清空未保存状态 |
| 职责切换 | 统一业务状态和 API 路径，停用被替代的旧业务链路 | 无双重写入、无旧 iframe 与新面板竞争，保留专业运行时与必要适配                                           |
| 回归收口 | 新版工作流可稳定承接真实数据                    | 模型覆盖/删除、撤销重做、轨迹、多帧、多相机、返修、历史定位、切样本和大数据量验证通过                    |

第三阶段的完成条件是完整工作流及业务数据职责已经切换，不能以“旧表单 iframe 已换成新 URL”作为完成标志。

## 9. 进入实施前需要明确的事项

这些事项不阻塞本次宏观计划，应在对应阶段需求确认时解决，不在此推测业务答案。

| 决策                                                                       | 最迟确认阶段                           | 影响                                           |
| -------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------- |
| 对象、标注、轨迹、逐帧属性及 globalLabels/globalLabelAttributes 的对应关系 | 阶段一的数据契约；阶段三前验证交通适配 | 决定状态模型、对象关联、全局属性写入和历史兼容 |
| 枚举单/多选、联动、日期/时间、默认值、toolBindings 的接口表达              | 阶段一                                 | 决定旧表单能力能否无损迁移                     |
| 合并冲突、换标签后属性保留、删除对象与删除标注关系                         | 阶段一                                 | 防止对象操作导致业务数据丢失                   |
| 质检 taskId/qualityTaskId、样本与任务审核关系、保存时机及返修权限          | 阶段二                                 | 决定新接口参数、逐条问题保存和状态流转         |
| 已定义保存 DTO 的场景转换、布尔响应后的 ID 恢复、同帧归属、分页与失败重试  | 阶段三前；前两阶段提前识别接口缺口     | 决定能否真正替代 pc-tool 业务数据层            |
| 同源部署、登录态、SDK 发布方式及旧入口兼容范围                             | 阶段三前                               | 决定上线与回退边界                             |

不建议当前给出确定人天数。相对而言，第一阶段是表单与对象业务完善，第二阶段是质检迁移与流程对齐，第三阶段的集成风险最高，主要取决于身份映射、后端契约和编辑器状态一致性。

## 10. 验证结果与现有基线问题

本次修订在 `7d96725` 工作区使用项目声明的 Yarn 4.16.0 重新验证，未修改业务代码：

| 检查                                                                                 | 结果                                                      | 可支持的结论                                                                    |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `corepack yarn vitest run src/views/scenario-iframe src/api/scenario-iframe.test.ts` | 13 个文件：9 通过、4 失败；61 项：53 通过、8 失败         | demo 相关测试通过；新增 getTask 改名后的旧断言失败，场景整体仍未通过            |
| `corepack yarn exec vue-tsc --noEmit -p tsconfig.app.json`                           | 失败                                                      | 包含旧导出/类型移除后的引用错误，以及原有类型问题                               |
| `corepack yarn exec vite build --config vite.sdk.config.ts --outDir <临时目录>`      | 失败                                                      | health/LabelPanel.vue 引用不存在的 getScenarioLabelListApi，当前 SDK 未构建成功 |
| 报告格式与源码链接检查                                                               | Prettier 通过；103 处文件/行号引用、24 个证据编号检查通过 | 只验证交付文档，不替代业务检查                                                  |
| 浏览器、真实后端读写、大样本、完整应用构建                                           | 本次未执行                                                | 不认定接口已跑通，也不认定后端失败                                              |

上轮 `ddc4266` 的 54 通过/7 失败和初版 `f804d76` 的 58 通过/1 失败均为历史记录，不能作为当前结果。初版旧质检 4 项通过、根 type-check 退出 0 也仅作历史记录，本次未重复；根 tsconfig 通过 references 组织项目，不能仅靠未显式指定应用项目的检查推断全部应用类型通过。本轮应用类型检查已不再报告 demo 文件错误，但 health、公共模板、旧 API 测试及其他应用类型问题仍存在。

本次检查的失败与边界：

- 4 项旧 facade 测试因命名导出移除而失败；这不是单纯过时测试，生产 health 布局也保留同一旧查询引用，已导致 SDK 构建失败。
- 2 项新 API 测试仍期待 `redirectOnNotFound: false` 请求配置，当前实现未传，因此失败。http.ts 已在上轮变更中把 404 处理改为仅显式 true 才跳转，本轮未改；这些失败反映配置约定漂移，不能解读为后端请求失败，也不能沿用旧“默认 404 会跳转”的描述。
- 1 项布局测试仍查找 `road/road-2d`，当前代码注册的是 `road/pc`，因此失败。
- 本轮新增 1 项 collection 测试失败：API 已改名 getTaskInfo，而实例覆写隔离测试仍对 getTask 执行 spyOn；显式类型检查也报出同一旧方法引用。该失败不表示 getTaskInfo 已被证明运行错误，应同步测试使用的名称。
- draft/quality 等测试通过替换 collectData/API 返回值验证保存顺序、失败中断和上下文覆盖；demo 局部测试已经改为断言 status/message/data，相关用例通过。它们仍未证明生产布局返回值到真实后端的完整链路，也没有覆盖 demo 按钮对失败回执的业务判断。
- `health/LabelPanel.vue` 是当前注册入口；同目录小写 `label-panel.vue` 仍保留旧的嵌套状态结构，显式类型检查报错，不能把两个文件都视为有效参考。
- 模板注册表要求 `ScenarioPanelId` 全量覆盖，但配置包含 `custom`，公共注册表没有该项；类型检查指出不一致。
- 消息声明文件、部分测试类型、质检 API 类型也有现有不一致。范围外的错误不在本次研究中修复。

源文档已清理旧写入占位、旧便捷方法和旧回执等主体描述，并补充 demo 与真实业务、收集完成与业务成功的区别。不能再整体判断为“仍未同步”。以下是本轮确认的剩余修订点；本次在报告中登记，未修改源需求与设计文档：[E22][E23][E24]

| 位置                                                                                                                                                                                                                                                                                        | 仍有的描述                                                          | 当前应依据的事实或待确认边界                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [需求同步说明](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:111)、[设计同步说明](/D:/document/code/fe-management/src/views/scenario-iframe/场景标注设计.md:240)、[通讯处理示例](/D:/document/code/fe-management/src/views/scenario-iframe/场景接入通讯.md:300) | 全量快照分配未关联标注，处理时只读取 annotations                    | sync 只对账并清理关联，add 才分配本次 annotation；单条动作允许省略 annotations         |
| [布局清单](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:171)、[属性模板说明](/D:/document/code/fe-management/src/views/scenario-iframe/场景标注设计.md:247)                                                                                                    | road/road-2d；已复用 DynamicFormPanel                               | 实际注册为 road/pc；公共 PropertyForm 仍直接使用 Ant 控件，旧渲染器复用属于阶段一工作  |
| [demo 旧验收](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:386)、[demo 加载规则](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:390)                                                                                                | 一条初始标注、点击加载才生效                                        | 当前为四条稳定标注、参数变化自动刷新；同文后续段落已更新，旧段落仍应收敛               |
| 接口设计的标签字段表及审核参数表                                                                                                                                                                                                                                                            | toolBinding 为对象；quality-tasks 审核路径的 taskID 注为标注任务 ID | 类型/示例使用 toolBindings 数组；新接入文档约定质检 taskId。两处都需对照后端确认后统一 |
| [SDK 构建配置](/D:/document/code/fe-management/vite.sdk.config.ts:28)                                                                                                                                                                                                                       | SDK 仅使用写入占位函数                                              | SDK 已进入真实请求依赖链，构建仍因旧布局导入失败；不能沿用该注释判断发布能力           |

报告建议的简化方向是复用既有表单/质检能力、沿用现有消息基底、让布局承担业务，避免新增第二套协议、复制整个旧 iframe 或将专业渲染状态塞进通用业务模板。

## 11. 关键源码索引

- **[E1] 项目与既有接入**：[xtreme 项目地图](/D:/document/code/xtreme-frontend/.codex/gitnexus/project-map.md:37)、[医疗质检 iframe](/D:/document/code/fe-health/extensions/default/src/ViewerLayout/QualityCommentIframe.tsx:32)、[医疗属性组件](/D:/document/code/fe-health/extensions/default/src/Panels/DmLabelPanel/DmAttributeSection.tsx:47)。
- **[E2] 分层**：[场景入口](/D:/document/code/fe-management/src/views/scenario-iframe/index.vue:69)、[消息管理器](/D:/document/code/fe-management/src/views/scenario-iframe/messages/ScenarioMessageManager.vue:54)、[模板/布局设计](/D:/document/code/fe-management/src/views/scenario-iframe/场景标注设计.md:46)。
- **[E3] 实体模型**：[type.ts](/D:/document/code/fe-management/src/views/scenario-iframe/type.ts:105)、[动作分发](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/health/LabelPanel.vue:217)。
- **[E4] 收集与消息**：[按 iframe 收集](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.js:149)、[握手及回执](/D:/document/code/fe-management/src/views/scenario-iframe/messages/base.js:88)、[保存与提交编排](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.js:72)。
- **[E5] SDK 发布与同源**：[构建配置](/D:/document/code/fe-management/vite.sdk.config.ts:27)、[来源校验](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.js:296)、[HTTP 应用依赖](/D:/document/code/fe-management/src/api/http.ts:5)、[布局残留导入](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/health/LabelPanel.vue:46)。
- **[E6] 路由鉴权**：[router](/D:/document/code/fe-management/src/router/index.ts:783)。
- **[E7] API 完成度**：[新版门面](/D:/document/code/fe-management/src/views/scenario-iframe/api.ts:23)、[任务与标签查询](/D:/document/code/fe-management/src/api/scenario-iframe.ts:261)、[标注查询与保存](/D:/document/code/fe-management/src/api/scenario-iframe.ts:316)、[业务响应检查](/D:/document/code/fe-management/src/api/scenario-iframe.ts:230)。
- **[E8] 旧表单**：[入口](/D:/document/code/fe-management/src/views/dynamic-form/index.vue:46)、[渲染器](/D:/document/code/fe-management/src/components/dynamic-form/DynamicFormPanel.vue:149)、[校验](/D:/document/code/fe-management/src/dynamic-form/validation.ts:33)、[日期值](/D:/document/code/fe-management/src/dynamic-form/LegacyDateTimePicker.vue:169)。
- **[E9] 字段契约**：[旧字段](/D:/document/code/fe-management/src/dynamic-form/types.ts:15)、[任务标签属性](/D:/document/code/fe-management/src/views/annotation-task/types.ts:110)。
- **[E10] 对象与属性差异**：[公共布局对象传参](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/health/LabelPanel.vue:9)、[demo 对象过滤](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/LabelPanel.vue:9)、[公共默认值读取](/D:/document/code/fe-management/src/views/scenario-iframe/templates/PropertyForm.vue:108)、[提交校验](/D:/document/code/fe-management/src/views/scenario-iframe/templates/PropertyForm.vue:197)。
- **[E11] 旧质检契约**：[现行需求基准](/D:/document/code/fe-management/docs/requirements/quality-comment/quality-comment-iframe.md:5)、[对象与定位类型](/D:/document/code/fe-management/src/quality-comment/types.ts:30)、[API](/D:/document/code/fe-management/src/api/quality-comment.ts:74)。
- **[E12] pc 初始化与查询**：[useTool](/D:/document/code/xtreme-frontend/pc-tool/src/hook/useTool.ts:82)、[BusinessManager](/D:/document/code/xtreme-frontend/pc-tool/src/common/BusinessManager.ts:21)、[LoadManager](/D:/document/code/xtreme-frontend/pc-tool/src/packages/pc-editor/common/LoadManager.ts:16)、[新版来源分支](/D:/document/code/xtreme-frontend/pc-tool/src/common/Editor.ts:835)。
- **[E13] 结果分层与保存**：[DataManager](/D:/document/code/xtreme-frontend/pc-tool/src/packages/pc-editor/common/DataManager.ts:167)、[HUMAN 覆盖](/D:/document/code/xtreme-frontend/pc-tool/src/packages/pc-editor/common/DataManager.ts:592)、[Editor 保存](/D:/document/code/xtreme-frontend/pc-tool/src/common/Editor.ts:496)。
- **[E14] pc 新版接口**：[common.ts](/D:/document/code/xtreme-frontend/pc-tool/src/api/common.ts:693)、[结果查询与保存](/D:/document/code/xtreme-frontend/pc-tool/src/api/common.ts:776)、[属性命令](/D:/document/code/xtreme-frontend/pc-tool/src/components/EditClass/useEditClass.ts:535)。
- **[E15] 规模与定位**：[帧加载](/D:/document/code/xtreme-frontend/pc-tool/src/hook/useTool.ts:160)、[旧质检定位](/D:/document/code/xtreme-frontend/pc-tool/src/components/QualityCommentIframe.vue:56)、[模式定义](/D:/document/code/xtreme-frontend/pc-tool/src/type.ts:15)。
- **[E16] 保存/切换/检查**：[切帧](/D:/document/code/xtreme-frontend/pc-tool/src/common/Editor.ts:794)、[切样本](/D:/document/code/xtreme-frontend/pc-tool/src/components/Header/useHeader.ts:637)、[提交](/D:/document/code/xtreme-frontend/pc-tool/src/components/Header/useHeader.ts:443)、[检查](/D:/document/code/xtreme-frontend/pc-tool/src/components/Header/useHeader.ts:535)。
- **[E17] demo 数据与编排**：[mock](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/mock.ts:20)、[收集与属性同步](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/LabelPanel.vue:112)、[消息注册](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/index.ts:6)。
- **[E18] demo 按钮与示例**：[标注暂存/提交按钮](/D:/document/code/fe-management/src/views/scenario-iframe/ScenarioDemo.html:606)、[质检收集按钮](/D:/document/code/fe-management/src/views/scenario-iframe/ScenarioDemo.html:654)、[审核按钮](/D:/document/code/fe-management/src/views/scenario-iframe/ScenarioDemo.html:671)、[SDK 源码示例](/D:/document/code/fe-management/src/views/scenario-iframe/ScenarioDemo.html:1329)。
- **[E19] 旧质检实际业务**：[意见校验](/D:/document/code/fe-management/src/quality-comment/validation.ts:8)、[提交与失败恢复](/D:/document/code/fe-management/src/views/quality-comment/index.vue:175)、[当前 capabilities](/D:/document/code/fe-management/src/views/quality-comment/index.vue:90)、[历史展示与定位条件](/D:/document/code/fe-management/src/quality-comment/components/QualityCommentHistoryList.vue:17)。
- **[E20] 质检 API 与限制**：[历史展平适配](/D:/document/code/fe-management/src/api/quality-comment.ts:74)、[意见创建](/D:/document/code/fe-management/src/api/quality-comment.ts:118)、[最终审核](/D:/document/code/fe-management/src/api/quality-task.ts:441)、[历史缺失字段说明](/D:/document/code/fe-management/docs/requirements/quality-comment/quality-comment-iframe.md:940)。
- **[E21] 已统一的 demo 回执与剩余生产断点**：[新版回执声明](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.d.ts:14)、[旧收集类型](/D:/document/code/fe-management/src/views/scenario-iframe/type.ts:172)、[health 旧回执](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/health/LabelPanel.vue:134)、[demo 新标签回执](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/LabelPanel.vue:134)、[demo 新质检回执](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/QcPanel.vue:51)、[问题保存与审核](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.js:111)。
- **[E22] 新接口契约**：[查询全局属性与保存 DTO](/D:/document/code/fe-management/src/api/scenario-iframe.ts:143)、[帧分页入口](/D:/document/code/fe-management/src/api/scenario-iframe.ts:287)、[质检入口](/D:/document/code/fe-management/src/api/scenario-iframe.ts:345)、[覆盖规则及布尔保存响应](/D:/document/code/fe-management/src/views/scenario-iframe/场景工作台交互接口设计v0.8-1010.md:586)、[审核任务 ID 歧义](/D:/document/code/fe-management/src/views/scenario-iframe/场景工作台交互接口设计v0.8-1010.md:840)。
- **[E23] 验证与文档边界**：[新版需求](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:9)、[暂存/提交隔离测试](/D:/document/code/fe-management/src/views/scenario-iframe/messages/draft.test.ts:4)、[逐条问题保存测试](/D:/document/code/fe-management/src/views/scenario-iframe/messages/quality.test.ts:4)、[新版回执局部测试](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/demo.test.ts:92)、[API 请求配置断言](/D:/document/code/fe-management/src/api/scenario-iframe.test.ts:28)、[404 当前处理](/D:/document/code/fe-management/src/api/http.ts:197)。
- **[E24] 本轮修正及遗留不一致**：[API 新名称](/D:/document/code/fe-management/src/views/scenario-iframe/api.ts:24)、[SDK 自动映射类型](/D:/document/code/fe-management/src/views/scenario-iframe/messages/scenario.d.ts:30)、[demo 独立类型](/D:/document/code/fe-management/src/views/scenario-iframe/layouts/demo/types.ts:1)、[未同步的测试名称](/D:/document/code/fe-management/src/views/scenario-iframe/messages/collection.test.ts:82)、[需求中的单条动作约定](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:93)、[需求中的旧全量分配描述](/D:/document/code/fe-management/src/views/scenario-iframe/requirements.md:111)。
