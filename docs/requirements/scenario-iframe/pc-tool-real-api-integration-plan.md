# PC 工作台公共场景与真实接口接入方案

## 接口核对修订（2026-10-29）

最新契约与待处理范围见[接口核对记录](./pc-tool-api-contract-audit.md)。heartbeat/OHIF 不属于 PC 漏接；质检历史按后端扁平响应；审核枚举、任务字段按后端修正。非场景旧入口确定移除，本轮仅记录，后续单独清理；下文保留旧分支或兼容的历史描述不再作为当前要求。用户已确认全局独立保存允许 `frames: []`，本次已接通保存、回读及草稿保护；下文“全局未接通/协议未确认”属于早期阶段记录，由本节及接口核对记录覆盖。

## 当前入口修订（2026-10-28）

用户确认以 P2—P5 已实施代码为基础，PC 普通入口全部使用新场景模块，不再保留旧面板切换和兼容目标。标签/对象、属性、质检直接加载 road 公共布局；公共业务会话只等待任务和样本身份就绪，不依赖 `roadPanel`。SDK 加载及接口失败明确报错，不回退旧模块。验收需覆盖不带开关的正常任务入口和只读/质检权限。

本节覆盖下文的显式开关、旧链兼容及“本批仅 P2”历史限制；P2—P5 完整业务验收、全局属性保存契约和其他未验证事项仍需按实际结果记录，不因默认入口切换自动视为通过。

本轮已修复同任务切样本失败丢失旧业务缓存：候选样本完整加载并复核未保存状态后才提交身份切换，迟到响应不得覆盖当前样本。验证为 PC 全量 201 项、公共会话/道路编解码/API 定向 58 项通过，PC 和 SDK 构建通过；全量类型检查尚未通过。3200 返回的新面板模块已核实，但独立浏览器真实任务请求为 401，未完成登录态后端全流程验收。全局属性保存协议未确认，当前仍只读。

状态：2026-10-28 用户批准继续实施至 P5。本批修复真实保存结果的初始化回填，并接入公共编辑会话、保存回读和真实质检；验收结果以文末记录为准。本文是[阶段三完整计划](./phase-three-development-plan.md)的当前实施细化，保留其完整目标和 P0—P6 编号。历史 UI/质检 Mock 验收不能当作本计划验收。

当前响应证据：518/8375 的 query 使用 `list[].objects`，对象 12614 的 `classAttributes` 是平铺 PC 几何（`type/size3D/center3D/rotation3D`）。初始化必须同时兼容这类历史结构与 `modelObject/frontObject` 包装，不把解码失败当空结果。P4 保存通过公共方法并在成功后查询恢复身份；P5 真实质检必须使用明确的 qualityTaskId，不能拿 annotationTaskId 猜测。readonly 规则、2D 原接入和现有工作区改动保持。仍用 roadPanel=1 验证新链，P6 默认入口切换不在本批。

本批边界：readonly 权限及管理端跳转保持原样，调试地址仅去掉 `mode=readonly`，保留 `roadPanel=1` 显式启用新链路；只用现有 3200 服务。公共查询失败不回退旧协议，P4 完成前新链路禁止旧保存和提交，脏数据阻止切帧/切样本及保存后离开；无草稿可正常浏览。绘制暂时沿用 PC 命令用于本地体验，不宣称已完成 P3。2D 调用方和默认 SDK 行为不变。

核查基线：fe-management `feature/v0.8 / 0a3cb26e`；xtreme-frontend `dev / ea617aa`，包含现有未提交的 PC 接入代码。PC 的环境配置由用户修正，本计划不覆盖该配置。文中的“2D 已接入”仅表示源码存在真实接口调用，本轮没有重新验证其服务端落库。

路径约定：`src/` 属于 fe-management；`pc-tool/`、`image-tool/` 属于相邻 xtreme-frontend。下文保留原计划，标记“拟新增”的能力是否落地以第 9 节为准，P3—P6 仍待实施。

## 1. 当前故障与迁移缺口

### 1.1 标注按钮没有反应

若沿用上一条提供的 `mode=readonly` 地址，创建会被明确拦截：

`Tool/useTool.ts:createObjectWith3 → ActionManager.execute → Editor.isAnnotationReadOnlyMode()`。

- `pc-tool/src/common/Editor.ts:142`：`qc`、`readonly` 禁止标注写入。
- `pc-tool/src/packages/pc-editor/common/ActionManager/index.ts:103`：写动作直接返回，只输出控制台日志。
- `pc-tool/src/components/Tool/index.vue:19`、`item.ts:73`：工具仍可显示，没有同步只读禁用，导致点击似乎失效。

这是已经确认的权限与界面不一致，不足以证明合法可编辑入口的绘制算法也失效。先使按钮、快捷键、命令使用一致权限并展示禁用原因；不能删除只读保护或自动改写 URL 取得编辑权限。可编辑验收必须从真实允许操作的任务入口进入。

### 1.2 接口成功不代表标注恢复正确

| 环节     | PC 当前实现                                        | 当前公共接口 / 2D 用法                                                      | 后果与改造要求                                      |
| -------- | -------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| 任务样本 | `GET /annotation-tasks/{id}`                       | `getTaskInfo → GET /task-items/{id}`，返回 `samples[]`                      | 纠正 404；不迁到管理端分页 `/task/{id}`             |
| 结果查询 | 读取 `list[].model.objects/human.objects`          | 读取 `list[].objects`，按 `source`、`originObjectId` 和 `reviewAction` 解析 | PC 可能把正常响应解析为空；不能用空数组掩盖协议错误 |
| 几何     | 扁平 `classAttributes.type/center3D/...`           | `classAttributes: { modelObject, frontObject }`                             | 需要 PC 几何适配，不能复制 2D 的 contour 转换       |
| 保存结果 | 期待 `frames[].idMappings`                         | 返回 boolean；保存后 query，用 `frontObject.id` 对应运行时 ID 回填后端 ID   | 缺失身份回填会影响重试、更新和对象质检              |
| 状态归属 | Editor/DataManager 管业务状态，road 消费宿主快照   | 目标要求公共场景管业务状态                                                  | 现有 UI 试接不能视为数据层迁移完成                  |
| 公共入口 | `roadPanel=1` 才启用，质检另需 `roadQualityMock=1` | 正式路径应无需手加 Mock 参数                                                | 用户原 URL 未开启新面板；正式切换须在验收后执行     |

依据：`pc-tool/src/api/common.ts:715/776/816`、`src/common/BusinessManager.ts:168`、`src/common/Editor.ts:496/548`；公共 `src/api/scenario-iframe.ts:285/342/358`；2D `AnnotationApiAdapter.ts:19/114`、`annotation-object.ts:180`。

## 2. 2D 复用范围

直接参考下列现有模式，但把通用业务放到公共模块，不复制进 PC 形成第二份业务系统：

- `image-tool/src/adapters/scenario-sdk.ts`：同源 SDK 加载、Cookie 鉴权、失败重试；SDK 源码与发布产物路径分别核查。
- `image-tool/src/adapters/AnnotationApiAdapter.ts`：真实任务、标签、帧、资源、结果查询，以及 boolean 保存成功后的重新查询回填。
- `image-tool/src/views/annotation-workbench/components/ScenarioPanel.vue:378`：保留表单校验回执、避免多面板重复拼帧；保存成功但提交失败时仍必须回填后端 ID。
- `src/views/scenario-iframe/layouts/2d/LabelPanel.ts`、`QcHistory.ts`：标签 schema 转换、历史刷新、样本批注和按审核人分组的现有能力。
- `src/views/scenario-iframe/layouts/common/composables/objectRelations.ts`：去重和新增归属；只用于首次创建，不能给 redo 重新归属。

不能照搬的部分：

1. 2D 顶部保存走 SDK，切样本仍从 Session 调 Repository 保存；PC 必须收敛为一个保存入口。
2. 2D 属性最终回写宿主 Shape，标签也有宿主入口；这不是业务所有权完全迁到公共层的终态。
3. 2D 加载当前样本首帧；PC 必须支持完整帧序列、多相机、跨帧轨迹和批量操作。
4. 2D 历史只取第 1 页最多 100 条；PC 应使用现有公共历史分页能力，不能称首批记录为全部历史。
5. 2D 对象质检关联尝试从 annotationId 取数值 ID；PC 必须明确 backId 映射，不能将 UUID 或 trackId 冒充后端对象主键。
6. 2D 只发送 `reviewResult: REJECTED`，而当前公共 API 类型要求附带 `reason/feedbackType`，两者有差异；实施审核前以真实请求/接口约定核实，不能认定任一边已经证明服务端契约。

## 3. 目标职责与会话承载

| 层                | 负责内容                                                                                            | 主要落点                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| PC 初始化与运行时 | 入口解析、资源下载解析、点云/图像渲染、几何操作、选择定位、投影、插值/轨迹算法、命令执行和撤销重做  | `pages/execute.ts`、`hook/useTool.ts`、`common/Editor.ts`、`packages/pc-editor`、`pc-render` |
| 公共业务会话      | 任务/样本上下文、标签配置、对象关系/名称/属性、身份与来源覆盖、脏版本、查询恢复、保存提交、质检审核 | 拟新增 `layouts/common/business/` 下纯 TypeScript 会话及针对性转换模块                       |
| common Panel      | 复用现有标签、对象、属性、质检表单与历史；通用交互/校验；消费同一会话快照                           | 原 `LabelPanel/PropertyPanel/QualityPanel/QcHistory` 及现有 composable                       |
| road              | PC 独立布局、筛选排版、属性元信息、质检按钮/footer、道路几何协议转换                                | 现有 `layouts/road`，拟新增就近 PC 几何 codec                                                |
| 公共 SDK/API      | 窗口登记、消息校验、会话能力发布、真实 HTTP 与 DTO 转换                                             | `src/sdk/scenario.ts`、`messages/`、`src/api/scenario-iframe.ts`                             |

**建议调整原计划的物理承载位置：业务会话代码仍归 common，但通过 SDK 额外导出可选工厂（拟新增），由 PC 宿主创建一个实例。** 它与工作台同寿命，iframe 只订阅快照、提交意图，避免标签/属性窗口重载导致未保存业务草稿丢失。不在 PC 仓库实现这份业务状态，也不在多个 iframe 各建一个会话；PC 的 userData 仅保留运行时需要的业务投影，不再独立决定对象归属、来源覆盖和保存内容。

这是对旧计划“长期标签 iframe 承载唯一会话”的修订，P2 已实现只读业务会话；编辑和保存所有权后续迁移。该方案复用现有受控 Panel 和宿主桥接。会话模块不依赖 Vue 单例、Pinia、Router、UI 或 Three.js；几何以可序列化快照接入，不建设通用插件框架。SDK 现有构造函数、API、消息及 collectData 默认行为保持兼容；2D 不创建新会话就不受接管。

对象级质检入口继续在 `road/PropertyPanel.vue`，上下文检查在 `road/PropertyEntry.vue`，不放回 common 或纯 `PropertyForm`。质检 footer 继续由 road 使用 common `actions` 插槽排版。2D 原 common 内联质检保持不变。

## 4. 真实接口基线及未决点

以下 URL 不重复写部署层 API 前缀；使用已有 SDK `api`，不在 PC 新建一套 HTTP 封装。

| 能力       | 现有方法与端点                                                                                | 关键返回/约束                                                |
| ---------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 任务及样本 | `getTaskInfo`：GET `/task-items/{taskId}`                                                     | `samples[]`；审核任务与标注任务身份需分别解析                |
| 标签/属性  | `getLabelConfig`：GET `/annotation-tasks/{taskId}/label-config`                               | `labels/globalLabels`、属性及工具绑定                        |
| 帧         | `getFrames`：GET `/annotation-items/{itemId}/frames`                                          | `{list,total,pageNo,pageSize}`；公共方法目前无分页入参       |
| 资源       | `queryResources`：POST `/annotation-items/{itemId}/frames/resources/query`                    | 请求合法 `frameIds`，PC 下载解析资源                         |
| 结果       | `queryAnnotations`：POST `/annotation-tasks/{taskId}/items/{itemId}/annotation-results/query` | `list[].objects`、全局属性、MODEL/HUMAN                      |
| 保存       | `api.saveAnnotations`：POST 同上根路径 `/annotation-results/save`                             | 完整人工帧快照，必须返回 `true`；空 objects 会清空该帧人工层 |
| 提交       | `submitSample`：POST `/annotation-tasks/{taskId}/items/{itemId}/submit`                       | 保存/身份恢复/校验完成后调用                                 |
| 质检意见   | `saveQualityIssue`：POST `/quality-tasks/{qualityTaskId}/quality-issues`                      | 返回问题 ID；样本意见与对象意见关联字段不同                  |
| 质检历史   | `getQualityRecords`：GET `/quality-tasks/{qualityTaskId}/quality-records`                     | 按问题分页，使用真实审核人及时间                             |
| 审核       | `reviewSample`：POST `/quality-tasks/{qualityTaskId}/items/{itemId}/review`                   | 与意见保存分开；驳回字段存在上述实现差异                     |

实施时以 `src/api/scenario-iframe.ts` 和 `src/views/scenario-iframe/api.ts` 为源码依据。旧文档提到的 `src/api/scenario-iframe/config.ts` 当前不存在；SDK 构建目前通过 `vite.sdk.config.ts` 精确别名替换 HTTP 层，不能按旧文档直接引用缺失文件。

以下不是要求先做一轮问答，而是实施 P0 时要采集的证据和相应的局部门槛：

- **审核身份**：`annotationTaskId`、`qualityTaskId` 分离；现公共 Task 类型未明确给关联标注任务字段，2D 也不能证明统一 taskId 适用于全部端点。只阻塞审核入口归一化，不阻塞普通标注链。
- **完整帧列表**：PC 旧代码硬取前 100 帧，公共 getFrames 无分页请求字段。比较 total 与已载入帧数，依据后端实际支持补可选分页；不能静默截断或猜一个极大 pageSize，未完整加载不能提交整个样本。
- **PC 几何契约**：确认真实 3D、相机 2D、特殊形状和 MODEL-only 数据的 `modelObject/frontObject` 样例、坐标系/单位；先复用原几何算法，不能给未知类型造单位框或丢弃后继续覆盖保存。
- **保存回填**：验证 `frontObject.id` 原样回读，并核对新增/修改/删除覆盖的后端主键。缺映射时进入“已写入、身份待同步”，重试查询；不能当作未保存再次新建。
- **全局属性**：查询有 `globalLabelAttributes`，当前保存输入只有 frames，2D 也未证明其持久化。先保留读/展示和草稿，不把它塞进某个对象属性；缺契约时不能宣称全局属性保存成功或完整迁移验收通过。
- **字段范围**：现接口 `source` 可区分人工/模型，但旧 `sourceId`、多模型运行、作者/时间、自由对象名称及轨迹命名要逐项核对。缺少生产字段不补虚构值、不静默移除原筛选能力。
- **真实环境**：当前 Vite 读取 `VITE_API_MOCK_ENABLED`，以现源码为准；检查插件 `enabledByDefault` 与 URL Mock 开关，记录实际响应来源，避免真实资源混入旧 Mock 标注而误判联调成功。只用已有 3200 服务。

## 5. 目标业务流

### 初始化与切换

管理端入口 → PC 解析 task/qualityTask/clip 和权限 → 创建公共会话及 SDK → 公共 API 查询任务、标签、帧与结果 → 会话解析对象与来源覆盖 → PC 接收资源信息和有效几何投影并渲染 → common Panel 接收业务快照。

资源请求可由 PC 初始化通过公共 SDK 触发；对象查询及业务恢复只有公共会话负责。首屏不等待属性/质检弹窗。iframe ready 后重发最新快照，frame/item 切换用会话版本拒绝迟到消息。资源失败和业务结果失败分别显示，不能把“结果查询失败”当作“空帧允许覆盖保存”。

### 创建、修改、删除及撤销

1. 公共会话提供当前标签、可用工具、创建权限和对象策略；PC 保留绘制算法。
2. 几何完成且首次命令入栈前，由公共会话准备关系与业务差量，冻结 frontId、对象归属、名称及属性初值；PC 执行原 add/select/track 命令组。失败撤销本次准备，不留空业务对象。
3. 成功后公共会话确认差量，更新受控面板；PC 的 `ANNOTATE_ADD` 用于通知执行结果，不作为第一次归属决策。
4. PC 显式 `allowMultipleAnnotationsPerObject=false`；每条新标注一个对象，同标签下新增。trackId 可以跨帧关联对象，但不能把多帧同轨迹误合并成一个当前帧对象。true 的公共能力保留给其他工作台。
5. 改名/属性/删除先经公共校验，再执行带 before/after 业务差量的原命令；公共状态只在命令确认后提交。undo/redo 复用同一命令栈和冻结差量，不能再建第二个会互相错位的历史栈。
6. MODEL 原对象保持；人工修改为 HUMAN MODIFY，originObjectId 指向模型；删除模型产生 HUMAN DELETE 覆盖，删除纯人工对象从人工快照移除。策略由公共会话管理，PC 渲染缓存不再重复演算。

### 保存、提交和质检

所有保存触发（顶部、快捷键、切帧、切样本、关闭保护、已有自动保存入口、提交前保存）→ 同一个公共保存方法 → 等待当前命令确认 → 固定 context/revision → 获取完整几何快照 → 合并公共对象属性/来源覆盖 → 每帧一次完整 HUMAN 快照 → API 保存 true → query 回读 → frontId/backId 映射 → 仅清理成功版本的脏状态。

- 查询未完成、未知几何未可靠保留、会话/帧不一致、必需参与者未就绪时阻止写入；零 collector 不等于空帧合法保存。
- 筛选与显隐只是展示投影，不能漏保存被隐藏对象；不包含未载入的帧，更不能用空数组清空它们。
- 提交先保存并完成身份恢复，再做样本提交校验和提交 API；保存成功、提交失败时保留已恢复 ID，重试不会重复新增。编辑版本在保存过程中变更时不能清除新脏数据。
- 保存失败或身份恢复失败阻止切帧/切样本，草稿保留；退出提示委托同一保存，不偷偷走旧接口。
- 对象质检使用真实 annotationObjectId，未保存对象先完成身份闭环；不把 UUID 转成数字或生成 mock 身份。readonly 可查看，qc 可批注但不能改标注。
- 真实 QualityDataSource（拟新增）复用现有公共 API，替换 road 当前仅 Mock 的数据源；公共 Panel 继续管草稿、校验、防重复和失败恢复。保存响应仅有问题 ID 时重查历史，不伪造审核人/时间。
- 历史定位优先通过对象 ID → frame 映射，trackId 只能辅助；跨帧/样本沿同一切换保护。目标删除、无法映射时明确不可定位，不定位到同名对象。

## 6. P0—P6 具体实施顺序

| 阶段                  | 修改落点与实现                                                                                                                   | 本阶段通过条件                                                                               | 防偏差约束                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| P0 当前故障与契约     | PC `Tool/index.vue`、`item.ts/useTool.ts`、权限入口；为 API 差异建立真实响应样例和适配测试；从 2D 引用契约                       | readonly/qc 按钮与命令一致；合法可编辑入口能绘制；任务列表真实读取；P4 所需身份/几何样例齐全 | 不去掉权限；不把 `/task/{id}` 当工作台列表；不先批量重构 Editor                  |
| P1 单一 SDK/会话入口  | PC RoadPanel/RoadProperty/RoadQuality 共用 SDK 生命周期；公共 `src/sdk/scenario.ts` 可选发布会话；扩展消息类型与 ready/快照保护  | 单实例登记与清理；属性/质检重载不丢业务草稿；旧 2D client 不自动启动新能力                   | 不新增全局消息总线，不重写 SDK，不硬编码 annotation 模式覆盖 readonly/qc         |
| P2 公共查询与恢复     | common 业务会话接 task/labels/objects；road 几何 codec；PC `execute/useTool/BusinessManager.getFrameObject` 接收初始化及渲染投影 | 真实人工/模型结果正确显示；对象、属性、标签一致；多帧/多相机和空帧明确；任务导航恢复         | 新模式停用 PC 同类业务查询；现有旧入口仅隔离保留，失败不自动回退旧协议           |
| P3 编辑与统一归属     | common 复用 objectRelations；road 意图接公共会话；PC `ActionManager/action/create.ts`、CmdManager/DataManager 接业务差量确认     | 新增、改名、属性、删/批删、显隐、跨帧轨迹操作、撤销重做完整；无重复对象                      | 不在 ADD/全量同步里按当前选择重归属；不把 trackId 等同对象 ID                    |
| P4 保存/回读/提交     | common 唯一业务保存；PC `Editor.saveObject/submitCurrentItem/loadFrame/handleSaveAllClip` 及 Header/页面动作全部委托             | 新增保存再保存不重复；刷新回显一致；删除覆盖不复活；失败不丢；提交失败可重试；多帧正确       | 不期待 idMappings；不提交筛选子集；不以 false/缺 data 为成功；不保留活动的旧写链 |
| P5 真实质检与审核     | 公共 API 真实 QualityDataSource；增量扩展 qualitySession 来源类型；road QualityEntry/PropertyEntry；PC 宿主只开窗及定位          | 样本/对象真实落库、分页历史、刷新、精确定位、权限；真实审核 ID 与驳回字段验证                | 保留 2D 内联入口、样本批注、审核人分组；不发送 mock 字段/身份                    |
| P6 正式入口与兼容回归 | 真实场景路径成为 PC 正常入口；停止被替代的旧业务分支；更新两仓接入文档、生产 SDK/代理路径                                        | 不加 roadPanel/roadQualityMock 即可完整业务流；3200 浏览器验收；2D 旧路径回归通过            | 旧模式回退只在受控重载并处理草稿后进行，不自动双写；不删除仍被其他入口使用的能力 |

P2/P3 联调期间允许只读核对或显式禁写，待公共 P4 接管后才开放新路径持久化；不能让新业务状态与旧 Editor 保存共同作为临时正式方案。阶段依据依次收敛，每批独立可审查，不以“一次重写整个 PC”推进。

## 7. common 的实际修改范围和 2D 影响

1. **主要新增**：无 UI 依赖的业务会话、结果归一化/完整人工快照/身份回填、真实质检数据源；道路几何转换留在 road，资源和 GPU 留在 PC。
2. **少量扩展**：SDK 可选会话入口；common `types.ts` 与受控 composable 的会话/版本/操作结果数据；qualitySession 支持明确的真实来源和后端身份。现有 Mock 来源和数据源继续独立。
3. **原 Panel 继续复用**：优先沿现有 `controlledView`、`session/dataSource`、插槽接入，不重做 Label/Property/Quality/History，不复制 templates。
4. **2D 默认路径不变**：不改 `layouts/2d/*`、image-tool 源码、legacy `useLabelPanelState` 的监听/删除保存策略；不替换旧 collector，不改变旧消息名，不让 2D 自动使用新会话。
5. **兼容验证不能省**：同一 Panel 的旧模式同步/选择/删除保存/属性质检/高度上报；QcHistory 的 items/refresh/sample-comment/审核人分组；SDK 原 collect/save/submit 行为；新 PC 受控路径不能同时启动 legacy 分支。

简化方向是逐批停用 PC 中重复的业务查询、属性 schema 决策、对象归属和保存 DTO 组装，保留现有几何和命令能力；不新增依赖、不引入第二套传输协议或多工作台通用插件框架。

## 8. 验证与交付口径

- 先写针对性回归：只读按钮/快捷键/命令一致；新旧 query 格式差异不得默认为空；MODEL 修改/删除；新增保存后重复保存；保存成功回读失败；保存中又编辑；切换旧响应；首次创建/redo 归属；筛选不改变完整快照。
- 转换测试覆盖已确认的 PC 全部几何类型、数值/数组/false/清空属性、全局字段未闭环时的阻止成功提示；不能用只含单位框的 Mock 自证完整兼容。
- 两仓分别运行定向测试、格式、ESLint、类型检查、构建；保留全仓既有诊断基线，新改动不得新增诊断。不得用构建通过代替类型检查通过。
- 浏览器只使用 3200，分别从真实只读、可编辑、审核入口验证：创建 → 属性 → 保存 → 刷新回读 → 再编辑/删除 → 再保存 → 提交；质检新增 → 分页历史 → 定位 → 审核。
- 写接口验收使用可修改测试任务/样本，记录请求、响应、对象 ID 及回读结果；当前 readonly 的 518/8375 不是默认写入对象。实施时按已有授权及实际任务权限选取可编辑数据。
- 生产检查 SDK/iframe 同源、Cookie、产物地址、初始化失败重试；开发代理成功不能代替生产检查。
- 交付分别列出：源代码验证、自动测试、浏览器、真实保存回读、未就绪契约。全局属性、多帧完整性、几何协议或身份映射存在缺口时，只报告已完成子链，不宣称全流程完成。

本轮证据来自需求/源码和调用链核查，未运行业务测试、未操作浏览器、未验证当前后端真实写入。原有文档中的历史测试数及浏览器截图不作为本轮验收证据。

## 9. P2—P5 实施记录（覆盖上文方案核查时的未实施描述）

公共模块新增 `layouts/common/business/session.ts`、`layouts/road/pc/objectCodec.ts` 及 SDK 可选导出；PC 新增 `src/scenario`，原三个 iframe 宿主统一使用 SDK。`useTool/execute/BusinessManager` 的显式新路径委托公共查询；`Editor/DataManager` 隔离旧写入并恢复相机标注的稳定前端身份。没有修改 2D、公共 Panel、templates 或 readonly 权限。

验证：公共 132 项定向测试通过；公共类型检查、ESLint、格式检查及 SDK 构建通过。PC 68 项定向集成测试通过，生产构建通过，定向 ESLint 无错误（旧 Editor/DataManager 有 4 条 unused 警告）。PC 全仓 typecheck 仍失败，包含旧模板标识符和历史类型诊断，不宣称全仓类型检查通过。

管理端标准 build 在声明生成器写 `src/types/components.d.ts` 时发生 UNKNOWN 文件错误；使用仅临时关闭 dts 生成的配置完成生产构建，原配置未改、生成声明恢复。随后重新构建 SDK。HTTP 检查确认 3200 页面、场景 iframe、SDK 可访问；发现 Vite 缓存旧 dist SDK，开发脚本加载加入独立缓存参数，确保读取新导出的会话和几何转换。

P2—P5 的代码和定向测试已完成，但当前浏览器和桌面工具连接不可用，未执行真实写接口。真实空样本是否省略帧/返回空结果 ID、后端 PC 几何字段及坐标单位仍需通过实际登录会话核对。全局属性继续只保留读取，保存契约未确认；跨帧复制和真实审核响应待联调。POST 超时但服务端已落库时，后端未提供幂等键或问题 ID，前端无法证明重试不重复。P6 默认入口切换和旧业务链退役仍未实施。
