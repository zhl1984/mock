# pc-tool 质检与质检历史接入计划

承接 [common 面板接入批次](./pc-tool-public-road-integration-plan.md) 与 [阶段三完整计划](./phase-three-development-plan.md)。v0.9 工作台状态与权限以 2026-11-26 的接口约定为准。后续章节保留各批次的 Mock 设计和验证记录。

## 2026-11-26 v0.9 工作台状态与权限接入

工作台初始化和状态刷新使用 `GET /api/task-items/{taskId}`。业务成功后读取 `data`，按当前 `clipId` 匹配 `samples[].itemId`。接口按任务内固定顺序返回全部可见样本，无样本时返回空数组。[接口文档（taskItems）](http://sc.dev.whdei.com:8190/api/doc.html#/04-%E9%A1%B9%E7%9B%AE%E7%94%9F%E4%BA%A7/%E9%A1%B9%E7%9B%AE%E7%94%9F%E4%BA%A7%20--%20%E6%A0%87%E6%B3%A8%E4%B8%8E%E8%B4%A8%E6%A3%80%E5%B7%A5%E4%BD%9C%E5%8F%B0/taskItems)

### 字段与展示

| 接口字段               | 接入用途                                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data.taskType`        | `ANNOTATION` 为标注任务，`QUALITY` 为审核任务。用于识别任务身份和选择对应的质检历史查询路径。`READONLY` 模式下仍按任务类型选择查询路径。                                                                                         |
| `data.taskMode`        | 当前用户的工作台模式，必返。`ANNOTATION` 标注、`QUALITY` 质检及复审、`REWORK` 标注返修、`READONLY` 只读。原值传入 iframe 的 `taskMode`。                                                                                         |
| `data.status`          | 工作台任务状态，用于任务级展示。接口值为 `PENDING` 待领取、`ANNOTATING` 标注中、`QUALITY_CHECKING` 质检中、`REWORKING` 待返修、`COMPLETED` 已完成。                                                                              |
| `samples[].itemStatus` | 当前任务内样本状态，用于样本提交或审核状态展示。标注任务为 `UNSUBMITTED` 未提交、`SUBMITTED` 已提交、`REWORKING` 待返修。质检任务为 `UNREVIEWED` 未审核、`REWORK_REVIEW` 返修审核、`REVIEWED` 已审核。缺失或未知值按空状态处理。 |
| `samples[].editable`   | 当前用户能否操作本轮样本，必返且非空。布尔值 `true` 对应 iframe 的 `itemMode=1`，`false` 对应 `itemMode=0`。权限字段缺失或未能读取时关闭写入。                                                                                   |

已读的真实任务 `1338` 返回 `taskType=ANNOTATION`、`taskMode=REWORK`、`status=REWORKING`。样本 `8375` 和 `8376` 均为 `REWORKING`，前者 `editable=true`，后者 `editable=false`。样本状态展示和写权限分别使用各自的接口字段。

### 实施位置与刷新时机

1. 在 `pc-tool/src/scenario/sdk.ts` 补齐 PC 侧任务和样本类型。在 `pc-tool/src/hook/useTool.ts` 复用 `session.loadTask(taskId)` 初始化样本列表，沿用 `itemStatus → clipStatus` 链路。每次切换按目标样本同步 `clipStatus` 和 `editable`，样本加载失败时保留原样本上下文。工作模式从 `taskMode` 获取，替换 `useTool.ts`、`useFlow.ts` 与 `Editor.ts` 中基于旧 URL `mode` 的业务判断。
2. `Editor.ts` 和顶栏统一判断写权限。`ANNOTATION`、`REWORK` 模式下还须 `editable=true`，才开放标注保存、`Ctrl+S`、提交、画布编辑和标签写入。`QUALITY` 模式下，审核提交和驳回同时验证样本 `editable` 与当前审核记录的 `canReview`。样本和对象批注沿用当前记录的 `editable`，并校验当前任务、样本及审核轮次。归档记录始终只读。样本导航、对象详情和历史查看保持可用。
3. 在 `pc-tool/src/scenario/context.ts`、`components/RoadPanel/host.ts` 和 `components/RoadQuality/host.ts` 为标签、属性及质检 iframe 传入同一份 `taskMode` 与 `itemMode`。样本或权限变化时同步已挂载面板的路由上下文，同样本同权限下关闭和重开继续复用 iframe。改动优先落在 `pc-tool`，道路布局专属适配按需在 `layouts/road` 处理，沿用 common 权限规则。
4. 标注提交、审核通过或驳回成功后，通过 SDK 的 `getTaskInfo(taskId)` 获取新回包。同任务的 `session.loadTask()` 复用缓存，而 `session.submit()` 返回保存结果，任务状态及 `clipStatus` 应以刷新回包为准。更新样本列表及当前权限后再执行原有导航，末样本留在当前页并显示最新状态。仅接受与发起时任务和样本匹配的刷新结果。流转成功但刷新失败时，仅重试读取并暂时关闭写入，避免把已成功的流转重复提交。

### 验收

- 用 `1338` 的 `8375 → 8376 → 8375` 验证两样本均显示待返修，保存、快捷键、画布和已打开面板的写权限随样本同步切换。
- 用可提交的标注任务核对 `UNSUBMITTED → SUBMITTED` 的状态变化，覆盖中间样本自动前进、末样本停留及切回原样本。保存草稿、提交失败和接口刷新失败分别验证。
- 用真实 `QUALITY` 任务核对未审核、返修审核、已审核的展示，以及当前审核权限、历史详情只读和审核后状态刷新。任务 `1338` 的只读核查仅覆盖返修标注回包，实际提交和质检流转留待实施验收。

## 2026-10-28 恢复暂存与布局职责修订

当前管理端基线为 `feature/v0.8`、HEAD `a2dc2c91`，包含上游 `9160be85` 的质检增量。冲突功能以对方为先，保留样本批注入口、历史刷新事件、按审核人分组及相关 API/2D 适配，不以 PC Mock 接入覆盖已有工作台能力。

- PC 属性质检按钮和排版回归 `road/PropertyPanel.vue`，`road/PropertyEntry.vue` 校验对象、权限和当前上下文后发 `open-quality-comment`。撤回上一批为 PC 新增的 common PropertyPanel `qualityEntry/quality-open/QualityAction`；原 2D 内联质检、保存和 collector 保留。
- 质检 footer 由 `road/QualityEntry.vue` 通过 common QualityPanel 的 `actions` 作用域插槽（`saving/canSave/save`）单独绘制。common 不内置按钮、footer DOM 或样式；仍持有草稿、校验、失败反馈、防重与唯一保存，road 不另建保存流程。
- common QcHistory 合并两种刷新职责：旧 items 模式保持上游 `refresh` 事件，新数据源模式执行公共查询；保留 `showSampleComment/sample-comment` 和现有分组契约。
- 本轮验收要求：旧模式样本批注显隐/事件、刷新与审核人分组不退化；PC 业务 footer 调用公共保存，失败保留草稿、防重与权限变化仍有效；属性只读不误禁质检，无属性对象可进入，过期对象/帧消息不转发。已有 10-27 测试/浏览器记录是历史证据，本轮结果需另行记录。

以下当前职责已按此修订同步；10-27 将 PC 按钮和 footer 固定放入 common 的方案不再适用。

本轮验证：10 文件 41 项定向测试通过，包含上游入口、刷新、审核人分组和 PC 保存/权限/会话回归；`corepack yarn build`（含 SDK）通过，定向 Prettier 与 `git diff --check` 通过。定向 ESLint 无错误，测试替身有 3 条多组件警告。显式 app 类型检查有 147 项全仓诊断，本轮修改文件无诊断，未声称全仓类型通过。Git 未合并项已清空，保留原 stash，未提交。浏览器仅打开独立测试页和样本弹窗，本轮未完成保存/回读的端到端复验，不能沿用 10-27 的浏览器结果作为本轮证据。

## 2026-10-27 Mock 实现与验证记录

- 开发 PC 地址追加 `roadPanel=1&roadQualityMock=1`；`mode=qc` 可新增，`re/readonly` 只查看历史，继续受原任务能力与锁定条件约束。生产构建不启用这条 Mock 路径，关闭开关恢复旧质检入口。
- 当时对象入口由 `common/PropertyPanel.vue` 的可选 `qualityEntry` 和 `quality-open` 提供，road 仅摆放插槽；这一入口归属已由 10-28 修订替代。`common/QualityPanel.vue` 唯一执行保存；`common/QcHistory.vue` 管理查询、分页、重试、只读详情及定位状态，保留旧 collector/items 模式。当批未修改 2D 调用和 templates 源码。
- 新增 `road/QualityEntry.vue`，注册 `pc-qc`、`pc-qc-history`；消费公共 Panel，通过 `QUALITY_SESSION_SYNC`、`QUALITY_PANEL_READY`、`QUALITY_VALIDATE/RESULT`、`QUALITY_SAVED`、`QUALITY_CLOSE`、`QUALITY_LOCATE/RESULT` 交换前端会话。会话和请求 ID 隔离旧响应；保存前再次向真实宿主复核权限和冻结目标。
- PC 新增 `RoadQuality` 宿主，经 SDK 创建/移除 iframe，关闭时销毁监听。先在管理端执行 `corepack yarn build:sdk`；PC 开发代理提供 `/dist/sdk/scenario-client.js`，代理变更后重启 PC 服务。SDK 加载失败可重试，不回退真实保存。
- `src/api/scenario-iframe/qualityMock.ts` 使用公共模型，数据存于同源、同顶层标签页共享的 `sessionStorage["scenario-quality-mock-v1"]`。同标签页刷新保留，关闭标签页清理；在对应同源 DevTools 存储面板删除该 key 可重置。历史按 taskId + qualityTaskId 隔离，不按当前样本过滤；分页单位暂为意见条数。记录和扩展定位字段均标记为 Mock，不写入 Editor 的 backId 或标注脏状态。
- 故障/延迟注入位于场景 iframe 查询参数 `qualityMockFailure=save|list`、`qualityMockDelay=<毫秒>`，上限 10000 毫秒。PC URL 当前不自动透传这两个参数；自动化测试通过数据源选项覆盖失败、重试和过期响应。
- 定位仅支持同一样本，按明确 frameId 与 UUID/backId 调用 Editor 切帧和选择；跨样本、对象删除及缺失映射返回不可定位，保留详情。已实现跨帧路径与原切帧保护，本轮浏览器只验证同帧定位，不声称完整跨帧验收。
- 自动化：管理端 8 文件 34 项定向测试通过，涵盖公共/旧默认模式、Mock 回读分页、权限恢复与撤销、会话隔离、只读定位；PC 15 项定向测试通过。浏览器使用已有 PC Mock 场景与真实 Editor，验证样本/对象意见新增、空正文拦截、保存成功关闭、历史回读、刷新保留、只读详情，以及对象定位后重新显示属性浮窗。
- 构建：管理端 `corepack yarn build`（含两个 SDK 产物）与 PC `npm run build` 通过。定向 Prettier 和 `git diff --check` 通过；定向 ESLint 无错误，管理端 `qualityEntry.test.ts` 的两个测试替身有 `vue/one-component-per-file` 警告。管理端显式 `vue-tsc --noEmit -p tsconfig.app.json` 有 157 项既有错误，本批修改文件无诊断；PC 旧版 vue-tsc 全仓检查仍失败，不能称类型检查通过。
- 浏览器证据：`xtreme-frontend/.doc/scenario-quality/pc-quality-mock-20261027.png`，展示只读历史详情“已定位对象”及对应车辆属性浮窗。定位运行于真实 Editor，意见数据来自本批 Mock。
- 正式接口、最终审核迁移、跨样本定位、2D 完整浏览器流程及完整视觉矩阵仍待后续验收。类型检查存在仓库既有错误，不能据定向检查或构建通过宣称全仓类型通过。

**本接口及数据结构仅用于现阶段 Mock 调试，依据场景模块现有约定/Mock；缺失部分暂参考旧版质检接口，非已确认的当前版本接口。**

## 1. 当前基线与范围

本次最终核查基线为 fe-management `feature/v0.8`、HEAD `4ad7b117`，pc-tool 所在 xtreme-frontend `dev`、HEAD `1ae9f6d`，包括 pc-tool 当前未提交接入代码。此前误读 `dev` 时缺少 common 受控入口的结论已作废；实施时再次核对两端工作区，保留其他人的改动。

实施前已存在 `road/PropertyEntry.vue → common/PropertyPanel.vue`，通过 `#layout` 放置 road 元信息与公共字段；`pc-property` 已使用 property 平台身份。实施前受控 PropertyPanel 只提供属性字段，质检按钮在 road 外壳中，经 `open-quality-comment` 转到宿主旧质检窗口。本次沿已有公共 Panel 扩展入口并保留旧路径回退，没有重做属性接入。

本批目标：样本意见、对象意见、任务级质检历史、只读详情、可可靠解析目标的定位接入公共场景模块。意见保存不改变标注脏状态，也不代替最终审核。审核通过/驳回保留旧入口与现有流程，仅验证与意见保存互不重复；审核 API 协议统一单独处理。

### 本批接口与数据策略

当前版本后端接口定义尚未提供，本批以 **pc-tool 与公共场景模块的 Mock 数据交互和功能可行性验证** 为验收目标，不等待正式接口齐备。接口与数据结构按以下顺序取用：

1. 优先遵循场景模块现有约定、公共模型及 Mock 用例。
2. 场景模块未覆盖的部分，暂参考旧版质检接口结构补充开发 Mock；端点、字段、ID 类型、分页和排序均不视为当前版本已确认协议。
3. 在 API/Mock 源码、类型及对应文档中注明来源、临时字段和替换点，统一备注：**“本接口及数据结构仅用于现阶段 Mock 调试，依据场景模块现有约定/Mock；缺失部分暂参考旧版质检接口，非已确认的当前版本接口。”**

前端交互模型与请求适配分离；本批通过就近的质检数据源适配接入可变状态 Mock，后续确认接口后替换请求与字段映射，不将旧端点、数值 ID 或嵌套结构写入 Panel/宿主公共逻辑，也不预建多套保存框架。

Mock 仅在显式开发调试配置 `roadPanel=1&roadQualityMock=1` 下启用，会话标明数据源；未命中 Mock 不自动请求未经确认的后端。范围限定于新 PC 质检链，不替换全局请求、鉴权或 2D 数据源。验证报告须区分模拟数据与真实运行时行为，不将 Mock 通过表述为服务端落库或正式接口已可用。

不包含评论编辑、删除、回复、撤回，没有当前正式 API 证据支撑这些能力；不顺带迁移全部标注查询保存，也不启用 PC 多标注对象持久化。2D 原接入、默认参数、默认消息和保存时机保持不变，后续由其负责人适配。

## 2. Phase 0：资料发现与现状核对

以下路径未注明仓库时均相对于 fe-management；`pc-tool/` 相对于 xtreme-frontend。代码位置以函数和组件名为稳定查找锚点。

| 来源                                                                                                                                                | 已确认事实及可复用模式                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/requirements/quality-comment/quality-comment-iframe.md`；`src/views/quality-comment/index.vue` 的 `loadHistory`、`handleSubmit`、`notifyHost` | 旧正式入口是 `/tool/quality-comment`；参考校验、失败保留草稿、成功反馈与历史刷新。`src/quality-comment/bridge.ts`、`protocol.ts` 是旧过渡实现，不新增依赖          |
| `src/api/quality-comment.ts` 的 `getQualityCommentHistoryApi`、`createQualityCommentApi`                                                            | 历史按有无 qualityTaskId 选质检任务/标注任务端点；独立 history 入口不传 itemId，为任务级历史；新增意见要求 qualityTaskId                                           |
| `pc-tool/src/App.vue`、`components/Header/index.vue`、`EditClass/index.vue`、`QualityCommentLayer.vue`、`QualityCommentIframe.vue`                  | 样本/对象/历史入口、App 二次权限校验、居中意见窗口和右侧历史栏、关闭与高度、成功关闭、对象定位；复用体验与运行时能力，不复制旧通信协议                             |
| `pc-tool/src/common/BusinessManager.ts`、`pc-tool/src/packages/pc-editor/utils/result.ts`                                                           | 后端 ID 与运行时 UUID/frontId 的转换、保存后身份回填；不能把属性面板 objectId 直接当后端主键                                                                       |
| `layouts/common/PropertyPanel.vue`、`road/PropertyEntry.vue`、`road/PropertyPanel.vue`                                                              | 已有公共字段入口和稳定布局插槽；默认属性路径已有内联质检，受控路径隔离旧 collector。新 PC 能力应显式启用                                                           |
| `layouts/common/QualityPanel.vue`、`QcHistory.vue`、`qualityContext.ts`                                                                             | QualityPanel 有目标解析和表单收集，但回执是 `content/severity/target`；QcHistory 目前只消费 items、发 filter/select，没有查询分页；非法对象目标不得降级样本        |
| `templates/QcForm.vue`、`QcHistory.vue`、`qualityComment.ts`                                                                                        | 正文、性质、校验、历史卡片与可选分组；模板不负责 API、任务、路由或宿主通信                                                                                         |
| `layouts/demo/QcPanel.vue`、`QcHistoryPanel.vue`、`mock.ts`、`ScenarioDemo.html`                                                                    | 优先复用公共质检模型、Mock 用例及目标冻结/生命周期模式；Demo 保存目前仅收集打印，不构成保存后回读服务。历史有 annotationId 时仅定位，无则打开详情                  |
| `layouts/2d/QcHistory.ts`、`data.ts`                                                                                                                | 当前外层自己查首批 100 条、生成 items。其默认行为保留；不能复制为 PC 完整历史分页方案                                                                              |
| `src/api/scenario-iframe.ts`、`src/views/scenario-iframe/api.ts`；`messages/scenario.js`、`scenario.d.ts`、`quality.test.ts`；`场景接入通讯.md`     | 当前代码中的 API 签名、SDK 收集与窗口生命周期，仅作调试参考，不代表当前版本后端已确认。部分旧文档提到的 `src/api/scenario-iframe/config.ts/http.ts` 在本分支不存在 |

### 2.1 现有代码中的 API 参考（非当前版本已确认接口）

下表记录当前代码的调用形状，供补足 Mock 和后续适配核对；路径、参数、返回类型与必填要求不作为本批不可变契约，不据此直接启用未经确认的真实请求。

| 能力         | 现有调用与边界                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 保存一条意见 | `scenarioIframeApi.saveQualityIssue(qualityTaskId, input): Promise<number>`；POST `/quality-tasks/{id}/quality-issues`。正文映射 description，性质映射 issueLevel；业务码和返回 ID 必须有效 |
| 质检任务历史 | `scenarioIframeApi.getQualityRecords(qualityTaskId, { pageNo?, pageSize? })`；GET `/quality-tasks/{id}/quality-records`，分页单位是提交记录，非展开后的意见数                               |
| 标注任务历史 | 旧 `getQualityCommentHistoryApi` 已使用 GET `/annotation-tasks/{id}/quality-records`；公共 API 尚无等价入口，计划在 API 层增加兼容适配，分页参数需确认后使用                                |
| 最终审核     | `scenarioIframeApi.reviewSample(qualityTaskId, itemId, input)`；与保存意见分离。本批不迁移其协议                                                                                            |
| 窗口生命周期 | SDK `createIframe`、`removeIframe`、`destroy`、`post`、`request`；消息类型须在注册与类型中明确，不因传输层支持 request 就假定业务消息已存在                                                 |
| SDK 组合保存 | `client.saveQualityIssue(overrides?)` 收集 `quality-submit`，每份 data 必须为 API issue DTO，顺序保存后返回 true；没有参与者也返回 true，失败不回滚已保存项，不返回 issue ID 集合           |

`common/QualityPanel` 当前回执不能直接交给 SDK 组合保存；默认 `common/PropertyPanel` 虽返回 DTO，但把 objectId 当 trackId、从 annotationIds 取正整数的规则也不能直接套 PC。新增能力必须避免误用这两条链路。

旧计划引用的 `场景工作台交互接口设计v0.8-1010.md` 在当前仓库未找到，不作为本次已核实来源。字段先按上述来源优先级形成可替换的调试约定，正式必填约束待后续接口定义确认。

### 2.2 本批 Mock 数据链路

优先采用 `templates/qualityComment.ts` 公共模型与 `layouts/demo/mock.ts` 的 `createQualityHistory` 用例，不把旧 Demo 的 opinion 形状或固定 `demo-object-1` 身份直接套进 PC。现有 `src/api/scenario-iframe/roadMock.ts` 是面板/标注数据样例，不具备质检 CRUD；实施时在 API 目录就近补充专用质检 Mock，避免混入标注持久化。

Mock 从 pc-tool 当前选择与任务/样本/帧上下文生成数据，并在缺失处显式提供测试上下文；新增意见返回调试 ID，历史查询从同一份可变状态读取，详情与定位沿用保存时的目标快照。保存与历史 iframe 必须共享同一调试存储范围，不能各自持有互不可见的数据副本；同时声明数据寿命与重置方式，不承诺刷新后的持久化。

覆盖样本/对象意见、两页历史、长正文、空数据、延迟/失败与重试、已删除对象和定位映射缺失；临时增加的 frameId、runtimeObjectId、存续标记等只能标为 Mock 扩展，不能声称是后端返回字段。Mock 不能仅打印保存参数或每次查询重建固定数组，否则无法验收新增后的历史回读。

### 2.3 必须记录的文档/实现差异

1. 旧质检需求仍有“qualityTaskId 来自 label-config”的描述；当前 PC `QualityCommentIframe.vue` 实际读取 URL 或 `editor.bsState.query.qualityTaskId`。实施按当前入口来源核实，不从 annotationTaskId 猜测或降级。
2. `场景接入通讯.md` 规定驳回仅传 `reviewResult`，当前 `ScenarioIframeQualityReviewInput` 仍要求 `reason/feedbackType`。审核迁移前对齐真实后端和类型，本批不自行选择一种协议。
3. 当前公共历史 API 类型为 `records → samples → issues`，2D 适配仍读取扁平字段。本批增加独立的新适配并覆盖契约测试，不顺带改变 2D 数据形状或修复其旧路径。
4. 历史 issue 类型没有稳定 issue ID、frameId 和明确存续状态；旧合成行 ID 仅供列表展示，不能用于编辑、删除或假定存在的详情 API。

## 3. 对象入口与 footer：业务 layout 排版，公共 Panel 管理保存

PC 对象级质检按钮由 **`layouts/road/PropertyPanel.vue`** 提供，`road/PropertyEntry.vue` 校验对象、权限和当前上下文并发送宿主意图，宿主按打开时的目标建立会话。common PropertyPanel 继续提供公共字段；`templates/PropertyForm.vue` 仍只负责 schema、values、disabled 与字段 change。无动态属性的对象也必须能进入质检，不能把入口挂在字段是否存在的条件下。

沿用当前属性浮窗按钮位置和点击后打开意见窗口的习惯，不把 2D 内联批注强行切换成 PC 弹窗，也不把 PC 强行改成内联表单。

common PropertyPanel 不再为 PC 增加 `qualityEntry` 配置、`quality-open` 事件或 `QualityAction` 按钮。元信息、追踪 ID、按钮、样式、专属运行态条件属于 road；原 2D 内联质检保留，不借本次职责调整删除对方功能。

common QualityPanel 的 `actions` 作用域插槽只提供 `saving/canSave/save`。PC 在 road QualityEntry 内定义 footer 容器、保存按钮与样式，调用公共 `save`；不传插槽时不生成 PC footer。公共草稿、校验、防重、异常处理与会话隔离不搬到 road，其他工作台可独立选择操作区排版。

权限分离：属性 disabled 不等于禁止质检；quality 模式可评论但不能编辑属性；view 只读；最终能力取模式、真实任务权限、锁定状态、对象有效性及宿主运行态的交集。多选/批量首期不提供单对象评论，不能用批量临时 ID 代替目标。宿主收到事件后再次校验上下文和权限。

PC 模式按当前 Editor 规则映射：`qc` 可新增并查看历史，`re/readonly` 只查看历史，普通标注模式不开放质检；继续叠加 `modeConfig.ui.qualityComment`。公共 iframe 的 quality/view 由该能力映射得到，不沿用属性试接的固定 annotation 模式。

公共 ObjectForm 已有的可选质检入口和 Demo 用例继续保留，PC 不开启该入口；本次不全局删除模板功能。

## 4. 分层与文件落点

| 层                   | 本批职责与拟修改文件                                                                                                                                                | 不应承担                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| templates            | 默认复用 `QcForm.vue`、`QcHistory.vue`；仅确有展示契约缺口时增加可选字段                                                                                            | 任务解析、HTTP、宿主通信、PC 对象转换                           |
| common PropertyPanel | 公共属性字段与受控字段插槽；保留原属性与 2D 内联质检分支                                                                                                            | PC 质检按钮、trackId 语义、PC 原始 userData、专属外壳           |
| common QualityPanel  | 表单/详情模式、草稿、校验、提交中/成功/失败、唯一保存流程；actions 插槽提供保存状态与动作                                                                           | 固定 footer 排版/按钮样式、画布定位、三维对象引用               |
| common QcHistory     | 查询状态、分页、重试、刷新、并发响应隔离、选中详情和定位请求；保留原 items 受控模式                                                                                 | 直接切帧、修改 Editor、推测对象删除                             |
| common 方法          | 在现有 `common/composables` 中按实际复用增加质检会话/历史逻辑，统一目标与权限检查、通用展示格式；Panel 必须实际使用这些能力                                         | 仅把函数搬入 common，却让 road 再组合整套模板和公共状态         |
| API/Mock             | 在 `src/api/scenario-iframe/` 就近增加质检调试数据源与适配；优先公共模型，缺口暂借旧 DTO，注明来源与替换点；`views/.../api.ts` 继续聚合，不改变旧调用默认行为       | 把临时端点/字段固化到 Panel、页面专用 Display 文案、三维运行时  |
| road                 | `PropertyEntry.vue`、`PropertyPanel.vue`、`QualityEntry.vue`、`index.ts`；直接调用 common Panel，绘制对象质检按钮和 footer，提供独立排版、道路身份适配及定位意图    | 重复正文校验、分页状态机、请求/保存逻辑、直接使用模板绕过 Panel |
| pc-tool              | `EditClass/index.vue`、`RoadPropertyIframe.vue`、`Header/index.vue`、`QualityCommentLayer.vue` 及专用场景质检宿主；提供真实身份和权限、承载窗口、执行切帧/选择/定位 | 第二份质检草稿、重复请求保存、复制旧 quality-comment 协议       |

没有专属结构差异时直接注册 common Panel，不为目录对称强行新建 road 组件。本批以一个 `road/QualityEntry.vue` 复用两个公共 Panel，提供通信、紧凑布局和定位适配；公共会话类型集中在 `common/qualitySession.ts`，没有额外拆出仅一处使用的状态框架。

## 5. 身份、目标与保存链路

### 5.1 明确身份，不沿用含混的 objectId

| 字段               | 来源与用途                                                                       |
| ------------------ | -------------------------------------------------------------------------------- |
| annotationTaskId   | 标注任务上下文；标注查询、历史回退端点使用                                       |
| qualityTaskId      | 质检任务身份；旧新增接口要求必填，Mock 可显式提供测试值，不用标注 taskId 冒充    |
| itemId / itemName  | 当前样本真实 ID/名称；历史任务范围不能被当前样本静默过滤                         |
| frameId / frameNo  | 真实帧身份与展示序号；不是 itemId，不能互换                                      |
| runtimeObjectId    | 当前实例 UUID，只用于当前运行时选择及消息关联                                    |
| annotationObjectId | 后端对象主键，旧恢复链写入 `userData.backId`；保存回填与新对象身份映射需实证核查 |
| trackId            | 跨帧轨迹身份，作为独立可选字段；不能用 UUID 或公共 objectId 伪造                 |
| annotationIds      | 对象关联标注身份；不能只因某值可转成整数就当作 annotationObjectId                |
| recordId / issueId | 提交记录与问题主键分开。无 issueId 的历史可用组合 rowKey，但该值不可冒充后端主键 |

上表描述真实身份语义，非当前版本 DTO 定义；Mock 来源需另行标记。公共前端会话模型持有任务、样本、对象身份及可选定位提示；road 将 PC 字段转换为该模型，API 层适配当前数据源。字符串大整数不做有损 Number 转换；公共 DTO 当前 number 限制留作正式联调项，不将该限制带入通用会话模型。

itemName 优先使用 `editor.bsState.clipName` 或真实样本查询结果；Mock 中缺失的 qualityTaskId、itemName 等由显式测试上下文补充，记录模拟来源，不冒充真实任务/名称；真实模式按届时确认的必填契约校验。对象 ID、名称、标签必须来自同一个确定的对象快照：旧属性状态可能选轨迹中的优先 3D 对象，而 `pc.selection[0]` 是另一标注，不能拼接两者。旧 `Editor.getAnnotationTaskId()` 当前返回 clipId，不能仅凭函数名用于任务参数。

点击入口时复制目标、任务、样本、权限及会话标识，后续选择 B 不将 A 的草稿转移给 B。同对象属性回声不清空意见；切样本、关闭、重新打开生成新会话，迟到 ready/save/locate 响应不能影响新窗口。跨任务切换使会话失效；删除对象或权限撤销后禁止继续提交。

Mock 模式允许使用 runtimeObjectId 或显式 Mock 身份映射关联未保存对象，验证新增对象评论与定位；不得写入假的 `userData.backId`、污染 Editor 标注保存或把 UUID 当真实后端主键。真实模式若契约要求后端主键而尚无可靠身份，再禁用对象提交；不自动提交标注、不降级为样本意见。两种数据源都拒绝无效/多选目标；后端身份缺口不阻塞本批 Mock 验证。

### 5.2 公共 Panel 唯一保存，首期写入 Mock 数据源

沿用旧独立意见窗口：**common QualityPanel 是当前窗口唯一保存所有者**，公共方法校验后调用质检数据源适配写入一条意见。本批 Mock 返回调试 ID 和数据来源，再发出保存成功事件，后续真实返回值由适配层归一；不把临时 ID 命名为已确认的后端主键。road PropertyPanel 只提供入口，road QualityEntry 的 footer 只调用公共 `save`，不同时注册 PC 质检提交；宿主只负责容器与反馈，不再次写接口。

该模式显式启用，新 PC 会话不注册会被全局 `quality-submit` 再收集的写入参与者。既有 2D/Demo collector 行为保留；不修改 SDK 全局默认，也不在保存后再次调用 `client.saveQualityIssue()`。宿主容器不得同时出现第二个可独立提交的保存按钮。

若以后要求宿主统一收集保存，另行切换为互斥策略，先保证 ready、预期唯一参与者、合法 DTO、上下文与结果检查；不能直接将 QualityPanel 当前表单回执送入组合保存，也不能把空回执 true 当作保存成功。本批不增加双模式抽象来承载尚未使用的流程。

提交成功后按旧习惯关闭意见窗口并使相关历史失效；请求失败保留正文和性质。保存成功但历史刷新失败只重试查询，不重复新增。Mock 覆盖重复点击、延迟与写入结果未知的状态处理；模拟成功不代表服务端具备幂等能力，真实超时重试策略留待后续接口确认，不编造后端幂等参数。

## 6. 历史、详情与定位

### 6.1 操作反馈

公共质检保存、历史查询、对象定位及质检宿主初始化的操作结果使用 Ant Design `message` 提示，不在表单或详情顶部追加占用内容区的错误/成功 `Alert`。失败时保留正文草稿和历史重试入口；校验错误仍通过输入框错误态表达，静态说明和空数据状态不作为操作消息。

- 历史保留任务范围；Mock 显式模拟质检任务/标注任务两种查询上下文，后者仅查看。旧端点选择仅作适配参考，不成为 common 的固定分支；保持原 `getQualityRecords` 调用兼容。
- 分页、排序和分组依据数据源的明确调试约定；若暂借旧 records/samples/issues 结构，分页单位仍为提交记录，不能把展开后的意见数当 total。API 层转换为公共业务记录，common 生成 `*Display` 字段；不固化旧结构为未来协议。
- 首期搜索明确作用于已加载记录；Mock 扩展筛选必须注明仅调试支持，不伪称真实接口全量搜索。列表分页、范围变化和重试由 common 管理；过期响应丢弃，加载失败不显示成正常空数据。
- 按数据源记录身份分组，不仅按时间/审核人合并；分开提交人与审核人。Mock 示例人员、时间均标注模拟来源；真实数据缺值时不补虚构人名/当前时间。页内排序不等于全局顺序。
- 样本/对象名称优先来自当前 PC 上下文，缺口可显式 Mock；任务历史须区分跨样本同名目标。零问题提交不伪造意见卡，当前页无意见时保留正确分页。
- 点击意见先可查看完整详情，对象可定位时再提供定位操作；保留旧可定位能力，但不照抄 Demo 的“有 annotationId 就不打开详情”。无详情 API 时使用查询到的原始记录，不发明 `getQualityIssue(qcId)`。
- 定位请求携带目标样本、可靠业务对象身份与已知帧/轨迹提示。common 负责意图和状态，road 适配道路目标，pc-tool 执行既有切样本/切帧、加载、选择流程，并回报成功/不可定位/失败。跨样本必须经过原未保存数据保护；缺少可靠样本切换能力时保留详情并明确不可定位，不猜路由。
- 当前旧定位要求 frameId/frameNo，但历史适配没有提供这些字段。本批可在 Mock 中显式补充帧/运行时对象映射验证交互，并注明 Mock 扩展；真实字段或标注查询映射留作正式联调项。轨迹跨多帧不能任取第一条假装精确命中；未加载、映射缺失和确认已删除分别处理，不能把未找到等同删除。
- 连续定位时只接受最新请求；请求期间切任务/样本、关闭窗口后迟到结果不再改选中对象。镜头聚焦是否需要增强以旧真实行为为准，不凭“定位”一词额外承诺已实现相机移动。

## 7. 分阶段实施与验收

### P0：整理调试约定、Mock 来源与回归基线

- **内容/文件**：读取第 2 节来源与现有测试，记录任务入口、权限、单选/多选、对象身份和旧窗口行为；先整理公共已有模型/Mock，再标记借用的旧字段与新增调试字段，为适配准备 Mock 行为测试，不等待后端定义。
- **参考**：旧 `index.vue/handleSubmit`、`api/quality-comment.ts`、PC `BusinessManager` 的 backId 恢复、`EditClass/index.vue/onQualityComment`；不以旧入口能传 UUID 作为后端认可证据。
- **验证**：样本/对象意见、两页历史、上下文缺失/模拟补充、未保存对象映射、大整数保真；明确新增后回读、存储共享范围和重置方式。
- **边界**：未经确认的真实写入不开放，缺口由明确标注的 Mock 补齐；不改 2D，不恢复误切分支时缺少的文件，不先重构全部标注数据层。

### P1：业务 Property 入口与公共质检会话

- **内容/文件**：先补默认/受控属性关键行为回归；road PropertyPanel 绘制对象入口，road PropertyEntry 校验目标与上下文，common PropertyPanel 复用字段且保留 2D 内联质检。common QualityPanel 提供显式会话、只读详情与 actions 作用域插槽，公共方法管理草稿、权限、目标和单次提交；road QualityEntry 自行绘制操作区。
- **参考**：现有稳定 `PropertyFields` 与 `#layout` 模式、`qualityContext.ts` 拒绝无效目标、Demo QcPanel 固定目标和清理生命周期。
- **验证**：无属性对象仍有入口；quality 可评论但字段只读；view/多选不能新建，Mock 下未保存单对象可凭显式映射评论；连续属性回填不重挂载字段；打开 A 后选 B 不串目标；旧 2D 内联保存/collector/尺寸上报不变。
- **边界**：PropertyForm 不增加业务入口；不把 route mode 当完整权限；不让 road 重写公共表单和提交判断。

### P2：pc-tool 窗口与 Mock 保存回读

- **内容/文件**：扩展 road 注册的消息出口，样本入口和对象入口接公共 QualityPanel；PC 场景质检宿主沿现有容器布局使用 SDK 登记/注销窗口，提供运行时上下文与能力，缺失测试上下文显式标来源。API 适配执行第 5 节唯一保存链，写入共享质检 Mock 并支持历史回读；保留旧入口供显式回退使用。
- **参考**：`场景接入通讯.md` 的 `createIframe/removeIframe`；旧 QualityCommentLayer 的居中窗口/历史侧栏、QualityCommentIframe 的 source/origin 校验与成功关闭；已有 PROPERTY 消息上下文校验。
- **拟新增契约**：明确质检会话初始化、ready、保存成功（调试记录 ID 与数据来源）、关闭、resize、定位请求/结果等载荷和注册；属于前端通信约定，不等同于后端 DTO。复用现有 OPEN_QUALITY_CREATE/VIEW 等名字前核对消费方；road qc/qc-history 当前没有完整消息出口，不能只更换 URL。
- **验证**：同一意见仅新增一次；未 ready 不可提交；样本/对象目标正确；失败保留内容；成功关闭后历史能查到新增意见；重载、快速关闭重开、模式变化、重复消息和会话销毁无串写；主题/语言/焦点与快捷键行为保持。
- **边界**：不把 qualityTaskId 写入共享标注 client 的默认 taskId；上下文显式分离。不接新旧两套监听、不绕过真实登录、不使用通配 origin，不要求本批顺带迁移全部标签 SDK。

窗口继续使用场景路由，明确 qc/qc-history 平台身份；只读标注任务历史显式标注查询来源，不靠含混 taskId 推断端点。正文/详情通过结构化消息同步，不拼入 URL。SDK 构造即初始化，不发明 `init()`；验证已发布产物和开发代理路径，不能假定 `yarn dev` 自动生成 SDK 文件。定位消息只由一处消费，避免 SDK 专用回调与通用 onMessage 重复执行。

### P3：公共历史查询、详情与道路定位

- **内容/文件**：API 层新增不影响 2D 的历史适配；common QcHistory 增加显式数据源模式，复用公共分页/刷新方法；road 仅提供布局与定位适配，PC 执行原运行时动作。保存事件与重新打开触发历史刷新。
- **参考**：旧任务级 `loadHistory` 与嵌套 records/samples/issues 结构；公共 QcHistory items/select 契约；PC `QualityCommentIframe.vue/locate` 只作运行时操作参考，修正其依赖缺失帧字段的局限。
- **验证**：Mock 任务范围覆盖多样本；分页、空数据、失败/重试、旧响应覆盖、新增后刷新；审核人与分组映射；样本/对象详情，当前帧/跨帧/跨样本、目标删除/未加载/映射缺失。用实际宿主动作验证定位；运行时不支持的分支明确不可定位，不能用模拟成功代替。原 2D items 模式与分组行为不变。
- **边界**：无明确帧不能盲选轨迹首条；不将行 key 或 Mock ID 当真实主键；允许复用 Demo 模型和用例，不用其固定目标或一页 100 条声称真实全量历史。

### P4：集成验收与回退

- **内容/文件**：补齐 common、road、pc-tool 的风险行为测试与接口适配测试，更新本计划、road 需求及宿主 `pc-tool/docs/public-road-panel.md`；通过后只停用新分支已替代的旧质检调用，不删除其他工作台依赖。
- **验证**：运行两仓库已有定向测试、格式、ESLint、类型检查及构建（包括 SDK 产物）；仓库既有失败单独记录，不能称全量通过。浏览器在 PC 宿主与公共场景间验收 Mock 新增 → 历史 → 详情/定位，以及最终审核不重复保存；分别记录模拟数据源和实际执行的运行时动作。对照旧窗口位置、滚动、关闭、焦点、长正文、深浅主题。正式接口另行联调，不作为本批前置。
- **静态核查**：road 不直接编排 QcForm/QcHistory；PropertyForm 无质检 API/消息；PC 新路径不调旧 createQualityComment；新会话无全局 quality-submit 双写；不把 UUID/时间戳当后端对象 ID。
- **回退**：会话创建时固定新旧质检路径，使用 `roadPanel=1&roadQualityMock=1` 显式启用。切换只影响新建窗口，先关闭并注销旧会话，不中断正在写入的请求；出现身份错配、重复保存或定位越界即关闭新入口。关闭 Mock 后不自动触发真实保存；回退不删除已保存意见，Mock 数据寿命见本批实现记录。
- **完成条件**：2D 现有路径未变，PC 三入口通过公共 Panel 跑通，新增能回读历史，详情及可执行定位链可验证，权限/只读/失败状态可靠；来源、临时字段和未支持分支明确。该结论仅证明前端 Mock 交互可行性，不证明当前版本后端、落库或真实跨样本接口可用。

## 8. 后续正式接口联调待确认项

| 待确认项                           | 当前调试依据                                     | Mock 验证方式与正式联调边界                          |
| ---------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| 对象主键、保存回填与大整数协议     | PC backId 与 UUID 不同；公共 DTO 当前使用 number | Mock 显式运行时映射验证；真实主键与类型待接口确认    |
| 历史稳定问题 ID、帧映射与存续字段  | 现有类型无 issueId/frameId，存在 trackId         | Mock 标注扩展字段验证关联/定位；正式响应能力后续核实 |
| 标注任务历史分页、排序和筛选契约   | 旧端点存在，公共 SDK 尚未封装                    | Mock 明确分页/范围约定；不据此宣称真实服务端支持     |
| 保存后是否立即进入 quality-records | 旧页面会刷新，但不能证明未审核意见可查           | 本批同一可变 Mock 新增后回读；正式查询可见性另行验收 |
| 超时后的重复保存处理               | 未发现幂等键或撤销接口                           | Mock 验证前端防重与未知结果状态；不承诺服务端幂等    |
| 审核驳回参数                       | 通信文档与类型冲突                               | 后续最终审核协议迁移，本批保留旧流程                 |

以上事项不阻塞本批 Mock 数据交互验证；正式接口落地时需重新核对来源、字段与能力，并替换临时适配/数据。不得把调试约定或 Mock 扩展当作当前版本后端已经提供的能力。
