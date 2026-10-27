# pc-tool 接入公共质检与质检历史计划

> 状态：实施计划，尚未开始业务代码修改。核对日期：2026-10-27。
> 源码基线：fe-management `a82c08c4`、xtreme-frontend `f0f7661`，并包含当前工作区已有的 road 表单接入改动。实施前重新核对工作区，不覆盖现有未提交修改。

## 1. 本轮目标与边界

保留 pc-tool 现有的样本评论、对象评论、质检历史入口和弹窗位置，将内部内容接到 scenario-iframe 的 road 布局，复用公共 `QcForm`、`QcHistory`，完成真实保存、历史查询和可验证的定位。

- 评论保留居中弹窗，独立历史保留右侧抽屉；复用 `QualityCommentLayer.vue` 的关闭、尺寸适配等行为。
- 公共 `templates` 不修改。表单与历史的加载、错误、操作按钮、分页、业务转换放在 road 布局或 API 适配层。
- 现有标签、对象属性表单接入保持当前结构；本轮不以整个 Editor 数据层迁移为前置条件。
- 不增加通过/退回、评论编辑/删除、批量评论，不因保存评论改变任务状态，不修改标注脏状态。
- 样本评论可先闭环；对象评论先覆盖具有真实持久化身份的对象。未保存对象策略见第 4 节，不能用临时 ID 冒充后端 ID。
- 本计划细化第三阶段计划的质检子任务，不表示第三阶段 P4/P5 或审核能力全部完成。

## 2. Phase 0：已完成的资料发现与当前差异

### 2.1 应作为实施依据的资料

以下路径除注明 pc-tool 外均相对 fe-management；位置以本次源码基线为准。

| 依据                                                                                                              | 已核实内容与用途                                                         |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `docs/requirements/scenario-iframe/phase-three-development-plan.md` §5.5、P5                                      | 固定评论目标、正式身份、权限、历史定位及保存职责边界                     |
| `src/views/scenario-iframe/layouts/road/requirements.md`                                                          | 当前 road 对象和属性接入边界；实施时补充本轮正式需求                     |
| `src/views/scenario-iframe/templates/requirements.md`、`templates/qualityComment.ts`                              | 模板输入、事件、正文与意见性质校验                                       |
| `src/views/scenario-iframe/场景接入通讯.md` 第一步、第二步及收集章节                                              | SDK 发布方式、同源要求、窗口登记、收集与生命周期                         |
| `src/views/scenario-iframe/场景工作台交互接口设计v0.8-1010.md` §1.7、§1.8                                         | 分页嵌套历史、质检任务 ID、保存字段和响应                                |
| `src/views/scenario-iframe/layouts/demo/QcPanel.vue`、`QcHistoryPanel.vue`、`index.ts:36`                         | 复制目标固定、collector 注销、ready 事件和模板组合方式；不复制 mock 数据 |
| `src/views/scenario-iframe/ScenarioDemo.html:710`、`:804`                                                         | 参考收集和窗口创建；仅打印数据不代表正式保存成功                         |
| `docs/requirements/quality-comment/quality-comment-iframe.md` 开头现行架构说明、§3.2                              | 旧入口与不增加审核按钮的边界；与源码冲突处见下表                         |
| pc-tool `src/App.vue:51`、`src/components/QualityCommentLayer.vue`                                                | 三入口统一打开、弹窗位置、关闭与尺寸行为                                 |
| pc-tool `src/common/Editor.ts:137`、`tests/unit/common/Editor.spec.ts:461`                                        | `qc` 可新增，`qc/re/readonly` 可查看历史；还需保留现有功能开关           |
| pc-tool `src/api/common.ts:213`、`src/packages/pc-editor/utils/result.ts:127`、`src/common/Editor.ts:529`、`:818` | 后端 ID、运行时 ID、轨迹 ID、保存后回填的真实关系                        |

### 2.2 文档和实现差异

| 项目                 | 当前证据                                                                                                                | 本轮处理                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| road 质检布局        | `layouts/road/index.ts` 中 qc 指向 common `QualityPanel.vue`，qc-history 指向 common `QcHistory.vue`；均未注册业务事件  | 增加 road 专用布局组合公共模板，接通消息、保存与历史查询                    |
| 现有公共壳           | common collector 返回 `{content,severity,target}`；历史默认空数组                                                       | 不能只替换 iframe 地址，也不能把模板数据直接提交给保存 API                  |
| API 文件结构         | 当前请求实现在 `src/api/scenario-iframe.ts`，`views/scenario-iframe/api.ts` 为语义门面                                  | 不按旧文档寻找已不存在的 config/http/sdk 分文件结构                         |
| 2D 历史转换          | `layouts/2d/data.ts` 仍按扁平字段转换；当前 API 已是 `list[].samples[].issues[]`                                        | 不能照搬；本轮不顺手修改 2D                                                 |
| 质检任务来源         | pc-tool `QualityCommentIframe.vue:22` 使用入口 URL 或 `editor.bsState.query.qualityTaskId`，不是旧文档所说 label-config | 以当前入口链路为基线，核实后同步文档；禁止从 annotationTaskId 推算质检任务  |
| 无质检任务的只读历史 | `src/api/quality-comment.ts:75` 已支持 annotation-task 历史查询；旧文档写缺少 qualityTaskId 一律阻断                    | 保留现有只读能力，在公共 API 适配层补齐已有端点；写入仍必须有 qualityTaskId |
| 独立历史范围         | `src/views/quality-comment/index.vue:123` 对 HISTORY 不传 itemId                                                        | 保留任务级、跨样本历史，不缩成当前样本历史                                  |
| 对象评论身份         | pc-tool `EditClass/useEditClass.ts:297` 中 state.objectId 实际为 uuid；旧入口可能直接传它                               | 新链路明确使用 backId 提交 annotationObjectId                               |
| 历史定位             | 旧 `QualityCommentIframe.vue:56` 仅查当前 samples/frames 上下文内的帧；历史适配还丢失部分定位信息                       | 不能把旧逻辑当作完整跨样本定位能力                                          |
| 样本名称             | 接口 §1.8 要求 itemName，当前 TypeScript 类型仍为可选                                                                   | 本轮请求适配明确校验真实样本名称；不拿 ID 或占位文案顶替                    |

### 2.3 允许直接使用的现有 API

| API / 模板                                                              | 契约与限制                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `new ScenarioMessageClient(options)`                                    | 构造即初始化，无额外 `init()`；声明见 `messages/scenario.d.ts:49`                          |
| `createIframe(src, {type, container, title, className})`                | qc、qc-history 分别登记正确的平台身份；销毁用 `removeIframe` / `destroy`                   |
| `collectData("quality-submit")`                                         | 返回参与窗口的回执数组，可能为空；见 `messages/scenario.js:149`                            |
| `client.api.saveQualityIssue(qualityTaskId, input)`                     | 调用公共单条问题 API，返回问题 ID；见 `src/api/scenario-iframe.ts:377`                     |
| `scenarioIframeApi.getQualityRecords(qualityTaskId, {pageNo,pageSize})` | 返回分页提交记录，见 `src/api/scenario-iframe.ts:361`；没有声明 itemId 筛选                |
| `registerCollector`、`registerMessageHandler`、`post` / `request`       | 沿用现有 SDK 协议，不另写一套 postMessage 通道                                             |
| `QcForm`                                                                | 受控 form、target、viewOnly、validationRequested；`update:form`；已有正文和性质校验        |
| `QcHistory`                                                             | 接收 items，select 返回原始 record；加载、错误、分页由 road 外壳承担                       |
| `ObjectForm`                                                            | 已有 `qualityCommentEnabled` 与 `quality-comment:{objectId}`；可在 road 启用，无需修改模板 |

`client.saveQualityIssue()` 是已有组合方法，但无参与者时也可能返回 true，且不返回问题 ID。本轮采用显式收集、检查、调用单条 API 的编排，不直接用该 boolean 判定保存成功。不存在可直接调用的单条质检详情 API；只读详情从已加载历史快照打开。

## 3. 推荐职责与通信方案

| 所属层                              | 本轮职责                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| pc-tool 宿主                        | 保留入口/权限/窗口；解析被点击对象的真实快照；维护一个质检 SDK 实例；统一执行保存编排；调用现有 Editor 能力定位 |
| road `QcPanel.vue`（拟新增）        | 组合 QcForm，维护当前目标的草稿、校验与只读详情，注册单条 collector，发出保存意图                               |
| road `QcHistoryPanel.vue`（拟新增） | 组合 QcHistory，查询与翻页，生成展示字段，发出定位/查看意图                                                     |
| 公共 API 及适配文件                 | 保留统一请求/业务码处理；转换正式 DTO 和嵌套历史，校验数据结构；不引入 pc-tool/Three.js 依赖                    |
| 公共 templates                      | 继续只负责展示与用户输入，本轮不修改                                                                            |

### 3.1 SDK 和上下文

1. 首轮仅登记 qc / qc-history 窗口；当前 label/property 手写宿主桥接不在本轮整体迁移。最多一个可写 qc collector，历史和只读详情不参与 quality-submit。
2. 复用 `QualityCommentLayer.vue` 容器，通过 SDK 创建 iframe；业务 ready 后才允许保存，iframe load 不等于 ready。
3. 使用已发布 `ScenarioSDK` IIFE 或 ES 产物中的一种。`yarn dev` 不自动提供 `/sdk/`，开发代理和发布静态映射都要验证；保持同源和真实鉴权。
4. 使用现有 `/scenario-iframe/:scenarioType/:taskId/:itemId` 路由，scenarioType=road，layoutId=qc/qc-history。写质检时按通信文档传质检任务上下文；只读 annotation-task 历史显式区分查询来源。布局不得仅凭含混的 route.taskId 猜请求端点。
5. 宿主上下文分别保留 annotationTaskId、qualityTaskId、itemId、itemName、当前模式和窗口会话标识；API 写入永远显式传 qualityTaskId。模式由现有权限计算：可新增为 quality，只读为 view，不沿用表单试接中固定的 annotation。
6. ready 后同步结构化目标/详情，目标锁定后才可编辑；完整评论正文不拼入 URL。新业务 payload 在 road 与宿主的类型中明确约定，不能声称已经由 SDK 提供。
7. 复用 `QUALITY_PANEL_READY`、`OPEN_QUALITY_CREATE`、`OPEN_QUALITY_VIEW` 的已有模式。保存意图、提交状态、历史刷新及定位结果若需新增事件，先在 road 协议表登记方向和 payload，再用现有 SDK 承载。
8. 关闭/切换时注销 collector、handler 并移除窗口；宿主销毁时 destroy。校验当前窗口会话和任务/样本，迟到回执不能更新新窗口。关闭后不新增“自动恢复原帧/选择”的行为。

### 3.2 唯一保存执行者

保存流程：road 发出保存意图 → 宿主检查权限、上下文和 pending → `collectData("quality-submit")` → 确认当前唯一 qc 回执成功、DTO 与固定目标匹配 → `client.api.saveQualityIssue(qualityTaskId, dto)` 一次 → 成功通知/关闭并使历史刷新。

- road collector 调用 API 层适配函数，将模板数据转换成正式 DTO；road 不再次发 POST，pc-tool 也不启用旧 `api/quality-comment.ts` 作为第二出口。
- 空回执、多个 qc 回执、无效目标、只读模式、缺少真实名称、窗口已关闭等均不得写入。
- pending 期间禁用重复提交；校验和明确保存失败保留草稿。保存成功而历史刷新失败，只提示刷新问题，不将意见重置为“待保存”。
- POST 超时可能已经落库，禁止自动重发。当前未见幂等键/单条问题查询契约，需先核对服务端结果；无法确定时明确提示结果待核实，不能保证透明重试不重复。

## 4. 身份、目标与权限契约

| 数据              | 可信来源与使用规则                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------- |
| annotationTaskId  | 现有入口上下文中的标注任务；用于标注任务只读历史等明确端点                               |
| qualityTaskId     | 现有 URL / bsState.query；质检保存、质检任务历史使用它；缺少时禁止新增，不以标注任务替代 |
| itemId / itemName | Editor 当前真实样本；名称来自 bsState.clipName 或经确认的任务样本信息；不能构造业务名称  |
| runtime uuid      | 查找被点击运行时对象；不提交为 annotationObjectId                                        |
| userData.backId   | 经加载/保存回填的后端标注框 ID，校验后提交 annotationObjectId                            |
| userData.id       | 可能来自 frontId 或自动 UUID，不能作为 backId 的兜底                                     |
| userData.trackId  | 独立轨迹标识，原值提交 trackId；不能代替后端标注框 ID，也不因缺失而临时生成质检专用轨迹  |
| frameId / frameNo | 供宿主定位的上下文；当前质检保存接口未定义这些字段，不擅自加入 DTO                       |
| 对象名称 / 标签   | 打开时固定的真实对象快照；标签名不是对象名的随意替代值                                   |

本轮按“一个评论对应一个明确目标”实施。公共模板的 `target.objectId` 是展示/目标关联模型，不能直接据此推断 annotationObjectId 或 trackId；API 转换使用单独保存的明确身份。一个 ObjectForm 行若聚合多个标注，必须先解析用户所指的具体标注，不能取 annotationIds 第一项蒙混提交。

建议未保存对象可以展示目标，但禁止提交并说明需要先完成标注保存；不偷偷触发整帧保存。此策略在阶段 0 联调确认，尤其核实质检模式下模型对象/无 backId 对象是否本应可评论。没有正式身份时只完成 UI，不宣称对象质检已验收。

权限沿用现有 `canCreateQualityComment()`、`canViewQualityHistory()` 和功能开关。对象行按钮与属性浮窗按钮都按该权限显示并二次检查，不因公共模板的 `disabled` 与 `qualityCommentEnabled` 独立而误放行。选中 A 后点击 B 的评论始终绑定 B；切为样本评论时彻底清除旧对象身份。

## 5. 分阶段实施与验收

### 阶段 0：补齐接口实证和实施需求

**实施与文件**：以第 2 节文档/源码为依据，将目标、状态、权限、字段与验收写入 `layouts/road/requirements.md`，同步第三阶段进度文档；在 pc-tool 当前 `docs/public-road-panel.md` 中追加质检接入说明。记录真实 API 样例，不保存账号/令牌。

需要核实：① backId 与 annotationObjectId、轨迹与样本关系；② itemName 来源和必填；③ annotation-task 历史端点的分页/权限；④历史是否在单条保存后立即可见，还是仅在质检提交后归档；⑤能否由现有标注查询找到历史框所属样本/帧。当前计划按已声明的嵌套质检历史处理。

**验收**：每项契约有源码或实际请求证据；每项未知标明阻塞哪个阶段。此阶段不阻塞窗口 UI 开发，但阻塞对应正式写入、历史即时回读、完整定位验收。

**防误用**：不把旧完成记录、Demo mock、SDK true 返回或同名字符串当后端证明；不为绕过未知问题新增假字段。

### 阶段 1：接通公共窗口和表单交互

**实施与文件**：参考 demo 的 QcPanel / QcHistoryPanel 及布局 messageEvents，新建 road 对应布局，更新 `layouts/road/index.ts`。pc-tool 在现有 `QualityCommentLayer.vue` 内增加公共质检宿主（具体文件按当前组件组织命名），接通 `App.vue`、Header、EditClass 的现有三个入口。

通过 road `Pc.vue` 启用已有 ObjectForm 的质检事件，扩展当前 road 宿主意图映射，将事件 objectId 解析为固定目标。已接入属性浮窗的评论入口汇入同一打开流程。不要另建不同的对象评论弹窗。

**验收**：样本/对象两种表单、只读详情和历史空壳可打开；位置、宽高、关闭、主题/语言正确；A选中B评论不串目标；非法目标不回退成样本评论；重复开关无重复监听；只读窗口不注册 collector。

**防误用**：本阶段可以用测试夹具验证 UI，但不将 Demo mock 接入生产查询，不宣称正式保存/历史完成。公共 templates 不动，不复制模板形成 road 私有副本。

### 阶段 2：样本与已保存对象的正式评论闭环

**实施与文件**：复用 `templates/qualityComment.ts` 校验；参考 common `PropertyPanel.vue:189–260` 的真实样本名解析、DTO 和 collector 结构，但按本计划明确的 backId/trackId 分离规则编写 API 适配，不能直接照搬其“取第一个 annotationId”逻辑。变更限定公共 API 适配、road QcPanel、宿主保存编排及必要 i18n。

DTO 使用 `description=content.trim()`、`issueLevel=severity`、真实 itemId/itemName；对象再附准确的 annotationObjectId、trackId、annotationObjectName。样本评论不带上一轮对象字段。保存按钮、busy、错误提示由 road 壳承接，宿主执行唯一 POST。

**验收**：真实样本评论和真实已保存对象评论均能得到后端问题 ID；缺质检任务/名称/正式对象身份不发请求；空正文、超长、重复点击、业务失败、网络失败、迟到回执有行为测试；网络面板确认一次操作只发一条质检 POST，标注保存/提交无额外请求。

**防误用**：不把 UUID 转成数字硬塞、不将 trackId 填入 annotationObjectId、不新增另一套 http 请求、不在只读模式允许写入。尚未解决的未保存对象只标记能力限制。

### 阶段 3：真实任务级历史、分页和只读详情

**实施与文件**：road QcHistoryPanel 查询公共 API，API 适配规范化嵌套结构，布局生成 `QualityHistoryItem`。必要时在公共 API 中增加已存在的 annotation-task 只读查询能力，保持 quality-task 现有签名兼容，扩展前检查所有调用方。

转换规则：

1. 按 `list[].samples[].issues[]` 展开；保留提交记录 id、itemId、itemName、trackId、annotationObjectId、原始时间和正文，供定位与详情使用。
2. `inspectorName` 才是质检员；缺失显示统一缺省状态，不改用 submitterName。日期使用现有 `formatDateTime`；无效时间不生成当前时间。
3. `total` 是提交记录数量，分页仍按后端 pageNo/pageSize/total；不能用展开问题数替代。零问题提交也不能伪造成意见卡，当前页无问题但还有其他页时仍保留分页与准确空状态。
4. `qcId` 可用提交记录 ID、样本 ID 和问题序号组成页内 UI key；它不是后端问题 ID，不能拿来请求不存在的详情接口或跨刷新长期缓存定位。
5. 维护 road 自有记录与定位上下文的映射，不扩展公共模板职责；只读详情使用本次已加载的记录快照。任务级历史的目标展示包含真实样本名称及对象名称，避免跨样本同名对象混淆；若启用审核分组，显式以提交记录 ID 生成 groupKey，不以同一时间/同名审核人猜测分组。定位失败仍允许查看完整正文。
6. 默认保留任务级范围；不擅自向 §1.7 增加 itemId 筛选，也不把当前页过滤结果称为完整样本历史。
7. API 层处理业务码、空/异常结构；布局区分加载、失败重试、空结果，切页/切任务后旧响应不能覆盖新页。
8. 保存成功触发重新查询。若服务端只返回已提交的历史，按阶段 0 确认的语义说明可见时机，不向历史列表插入伪造的服务器记录。

**参考**：接口 §1.7；`templates/QcHistory.vue`；demo QcHistoryPanel 的展示字段模式；旧 `src/api/quality-comment.ts:75` 的双端点选择事实。

**验收**：多提交、多样本、多问题、分页、空 issues、缺质检员、加载失败均可验证；qc/re/readonly 的现有历史入口不退化；保存成功后的刷新失败不能再次触发 POST。

**防误用**：不照搬 2D 扁平转换，不只拉第一页100条伪装全量，不把未加载对象标记为已删除，不把 UI key 当真实问题主键。

### 阶段 4：历史定位与对象状态

**实施与文件**：road 历史选择事件携带已保留的目标上下文，pc-tool 宿主通过当前样本切换、loadFrame、查找 backId/轨迹与选择能力执行定位；必要映射从已存在的任务/标注查询获得，不以扫描任意巨量帧作为默认实现。

- 同样本先按真实后端标注 ID 找到所属帧及对象；轨迹可用于后续选择，但不能因同名/相同显示编号选中别的对象。
- 跨样本先走现有样本切换守卫，保留未保存标注的处理；加载完成后定位。用户取消切换或权限不足时，停止定位并保留意见查看。
- 若后端未提供帧、也无法经现有查询建立准确映射，显示“暂无法定位”的真实原因；不得跳当前帧或猜测第一个匹配轨迹。
- 区分加载中、当前未加载、定位失败与已证实删除；当前历史接口没有 objectExists，不能因本地集合查不到就传 objectExists=false。
- 对象已删除仍能查看历史；有可信样本信息时可定位到样本，不假装选中了对象。关闭沿用旧行为，不主动恢复原帧。
- 定位只由一处消费；SDK 内置 onAnnotationActive 与 onMessage 都收到同一消息时不能重复执行。

**参考**：旧 `QualityCommentIframe.vue:56` 的 loadFrame/选择调用仅作为局部参考；pc-tool 后端身份加载与回填链；demo 的 annotation-activate/quality-view 出口。

**验收**：同帧、跨帧、跨样本、重复轨迹、对象不存在、未加载、取消切换、迟到定位结果均有明确结果；真实跨样本定位需实际操作证据，不能只用 mock 标记通过。

**防误用**：不按名称关联、不拿帧序号冒充帧 ID、不因为缺字段新增假后端 API。契约不足时保留可用历史/详情，完整定位仍列未完成。

### 阶段 5：回归、发布与旧链路退出

**实施与文件**：更新 road requirements、第三阶段进度和 pc-tool 接入说明，明确哪些旧质检文档已由本方案替代。保留可回退的接入开关，单会话固定新/旧实现；用户草稿未处理前不热切换。

**验证顺序**：

1. 在 pc-tool 按仓库要求先写有回归价值的行为测试再实现；主要保护真实对象身份、目标固定、权限、单次写入、空收集和生命周期。管理端覆盖 DTO/历史转换与关键组件协作；不用 `.vue` 源码字符串断言冒充用户行为。
2. 管理端使用项目 Yarn 4.16.0 运行相关 Vitest、变更文件 ESLint/Prettier、`yarn type-check`、应用和 `yarn build:sdk` 构建。全仓已有失败与新增失败分别报告，不把绕过类型检查的 Vite 构建称为全量通过。
3. pc-tool 使用现有 `test:unit`、`typecheck`、`build` 脚本及项目配置的 ESLint/Prettier。无 lint 脚本时对变更文件运行已安装 ESLint，不臆造项目命令、不改包管理器。
4. 浏览器实测三个入口、只读权限、样本/对象保存、历史翻页与详情、跨帧/样本定位、深浅色和窄窗口；用真实请求证明 API 路径、qualityTaskId、itemName、backId 与一次写入。
5. 验证 SDK 实际发布路径、同源 iframe、鉴权、重复打开/销毁、开发与预发布一致性；扫描新增生产代码没有 Demo mock、旧质量通道双重处理、虚构 ID/时间/人名。
6. 确认 pc-tool 新分支不再请求旧 `/tool/quality-comment`。灰度期间保留旧实现供开关回退；稳定后只删除已无调用方的 pc-tool 旧桥接，管理端旧页面需核对其他工作台再决定退役。

**最终验收**：表单功能不回归；质检保存、任务历史和定位各有独立证据；没有新旧双写；公共 templates 无改动。只完成前几阶段时按阶段报告，不把 UI 可见等同于全部接入完成。

## 6. 尚待核实的事项与推进边界

| 事项                              | 推荐处理                                                               | 阻塞范围                                |
| --------------------------------- | ---------------------------------------------------------------------- | --------------------------------------- |
| 无 backId 的对象/模型对象可否评论 | 暂不发送正式对象评论，不自动保存标注；核实后端身份要求                 | 对应对象的正式保存，不阻塞样本评论与 UI |
| 新增问题何时进入 quality-records  | 用真实保存后查询核实是否只收录已提交轮次；按真实语义刷新提示           | 即时历史回读验收，不阻塞已有历史展示    |
| annotation-task 历史分页与权限    | 沿用现有只读入口，核实端点结构再纳入公共 API                           | 无 qualityTaskId 的新历史替换           |
| 跨样本/跨帧精确映射               | 优先利用真实 annotationObjectId 与已有标注查询；不足时补充确认接口契约 | 完整定位，不阻塞历史与详情              |
| POST 超时后的重复风险             | 不自动重发；确认后端幂等或结果核实能力                                 | 无感安全重试，不阻塞明确成功/失败路径   |

建议按“窗口与目标 → 样本/已保存对象的真实保存 → 历史与详情 → 精确定位 → 回归切换”逐段推进，每段独立留下测试和操作证据。
