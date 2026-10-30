# PC 场景接口核对与修订（2026-10-29）

## 目标与依据

核对 PC 接入公共场景后的接口及调用职责。依据后端《场景工作台交互接口设计v0.8-1010.docx》和用户提供的 quality-records 实际响应；后者覆盖文档中的嵌套历史示例。本次结论优先于旧接入计划的兼容及待确认说明。

## 统一工作台链接适配补充（2026-10-29）

本轮验收：PC 相关 5 文件、41 项测试通过，定向 ESLint、格式/差异检查及构建通过；全量类型检查仍有 1020 条既有诊断，与前轮归一化比较无新增诊断。指定任务 535、样本 8375 的浏览器页面已成功打开真实评论表单，并加载 6 条质检历史。未保存意见或提交真实审核；只读身份、审核参数及切任务草稿失效由测试覆盖。

管理端当前统一传 taskId，PC 的质检评论、历史和审核已改为读取 Editor.getTaskId()，再赋给公共质检消息已有的 qualityTaskId。后端 quality-tasks 路径不变；任务 535 按 535 请求，不转换成其他标注任务 ID。只读历史同样使用该身份，任务/样本切换后旧窗口与审核草稿失效。旧标注详情和质检详情页面暂不处理。

本次不改变权限策略：PC 仍按 mode 识别空/qc/re/readonly 四种行为，taskType 尚未参与约束。管理端正常生成 annotation+空、annotation+readonly、review+qc、review+readonly 四种组合；其他交叉组合与返工历史身份留待确认，详见 PC docs/public-road-panel.md。

## 已确认契约

- 质检历史为分页扁平 `data.list[]`，每行是一条问题，`total` 为问题数。使用 `id/qualityTaskId/itemId/itemName/trackId/annotationObjectId/annotationObjectName/issueLevel/description/createdAt/createdByName`；对象及轨迹标识允许 null。截图另含 `createdBy`，当前 UI 不使用。保留现有适配，不转换为 `samples[].issues[]`。
- 2026-10-30 用户确认驳回仅需 confirm 二次确认，按后端 1.10 请求示例只发送 `reviewResult: REJECTED`，通过只发送 `reviewResult: APPROVED`；不再附带原因、意见类型或新建评论。字段表关于驳回必填 reason/feedbackType 的说明与示例冲突，已记录待后端核对，公共类型保留这些可选字段供其他调用方使用。
- 任务详情使用 `designerId: number`，补齐 `productionTaskType: string`；不以 `designerCode` 替代后端设计器 ID，不改变其他模块独立的设计器编码。
- PC 的资源查询、标注查询和保存回读均显式发送合法 `frameIds`。公共 API 的省略参数用法仍有 2D/医疗调用方，不属于 PC；本次不把“省略即查全部”作为已确认后端能力。
- heartbeat 不在当前 PC 版本范围；OHIF 属于医疗，两者均不是 PC 漏接接口，也不删除公共医疗方法。

## 已接通能力与待确认项

1. 标签层字段表写 `toolBinding: Object/null`，响应示例写 `toolBindings: Array/null`。用户确认暂时保留数组并记录待确认，真实响应确认前不改为单对象，也不添加猜测兼容。属性层 `attributes[].toolBindings` 另有明确数组定义。
2. 文档 1.6 已定义可选 `globalLabelAttributes` 数组，沿用查询项的 `id/name/labelId/labelAttributes`；不能再说后端没有全局写入字段。用户已确认仅全局变更必须发送 `frames: null`，本次已接通 PC 属性输入 → 公共会话草稿 → 保存及回读。仅全局保存不重写未修改帧；失败保留草稿，写入成功但回读失败时重试只查询，保存期间的新编辑继续保留。全局编辑需要已加载样本帧和全局结果；无帧样本不开放该编辑。
3. 公共 API 的无 `frameIds` 调用需由 2D/医疗工作台核实并迁移；PC 无漏传，本次不跨工作台修改行为。

## 调用职责

2026-10-30 全局保存校验修正：`globalLabelAttributes` 为样本级 JSON 集合，接口未定义与帧对象相同的主键生成/稳定性约束。保存后按 `labelId` 与属性值确认回读，不因可选 ID 缺失、为空或变化而卡在待同步状态；记录缺失或值不符仍保留草稿，手动重试先回读已写版本，再保存期间产生的新编辑。

以下省略统一 `/api` 前缀。公共 SDK/业务会话可运行在 PC 宿主窗口；浏览器 Initiator 显示 PC，不等于 HTTP 实现归属 PC。

| 端点                                                                      | 动作发起方           | 实际请求与业务实现                                      |
| ------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------- |
| GET `/task-items/{taskId}`                                                | PC 初始化            | 公共 business session → 场景 API/SDK                    |
| GET `/annotation-tasks/{taskId}/label-config`                             | PC 初始化            | 公共 business session → 场景 API/SDK                    |
| GET `/annotation-items/{itemId}/frames`                                   | PC 加载/切样本       | 公共 business session，含完整分页加载                   |
| POST `/annotation-items/{itemId}/frames/resources/query`                  | PC BusinessManager   | `client.api.queryResources`；PC 另负责资源下载解析      |
| POST `/annotation-tasks/{taskId}/items/{itemId}/annotation-results/query` | PC 加载/保存回读     | 公共 business session → 场景 API/SDK                    |
| POST 同上根路径 `/annotation-results/save`                                | PC 保存/提交前保存   | 公共 business session 组装快照、写入及回读              |
| POST 同上根路径 `/submit`                                                 | PC 提交              | 公共 business session 确认保存后调用场景 API/SDK        |
| GET `/quality-tasks/{qualityTaskId}/quality-records`                      | road 历史面板        | 公共 QcHistory → qualityReal → 场景 API                 |
| POST `/quality-tasks/{qualityTaskId}/quality-issues`                      | road 意见面板        | 公共 QualityPanel → qualityReal → 场景 API；PC 校验目标 |
| POST `/quality-tasks/{qualityTaskId}/items/{itemId}/review`               | PC RoadReviewActions | `client.api.reviewSample`，场景 SDK 发 HTTP             |

主要代码：管理端 `src/api/scenario-iframe.ts`、`src/views/scenario-iframe/layouts/common/business/session.ts`、`src/api/scenario-iframe/qualityReal.ts`；PC `src/common/BusinessManager.ts`、`src/scenario/persistence.ts`、`src/components/RoadQuality/RoadReviewActions.vue`。

## 后续独立任务：移除非场景旧入口

用户确认非场景旧入口不再保留，不需要支持或兼容。本轮只记录，后续单独清理，不将旧代码仍存在解释为继续维护要求。

- 先删旧入口分支，再按调用关系删除旧 API、DTO/适配及测试；保留当前场景实际使用的转换和几何工具，不机械删除整个文件。
- 无当前可执行调用者的候选：`startAnnotationItem/updateAnnotationTaskCurrentFrame/getAnnotationTaskFrames/startAnnotationTaskFrame`，以及仅由旧帧函数引用的 `getAnnotationTaskCurrentFrame/getAnnotationTaskFrameBySortNo`。
- 旧链路候选：`getTaskLabelConfig/getAnnotationTaskClips/getAnnotationItemFrames/queryAnnotationItemFrameResources/queryAnnotationResults/saveAnnotationResults/submitAnnotationItem/getDataFile/getResultSources/getDataSetInfo/getFrameSeriesData`；删除前逐个核实调用方。
- 重点旧 URL：`/annotation-tasks/{taskId}`、`/labelCenter/label/{labelId}`、单数 `/annotation-task/{taskId}/current-frame`、`/annotation-task/{taskId}/frames/sort-no/{sortNo}`、`/annotation-task/{taskId}/frames/{dataId}/start`、`/annotation-task/{taskId}/frames/{dataId}/submit`、`/annotation-tasks/{taskId}/items/{itemId}/start`、`/data/getDataModelRunResult/{dataId}`。
- 当前场景入口的 `getResultSources` 直接使用 MODEL/HUMAN 来源，不请求旧模型来源接口。
- 文档外还保留 PC 自有模型 API：`/models/findByPage`、`/data/modelAnnotate`、`/data/modelAnnotationResult`、`/data/removeModelDataResult`。`loadModels` 当前没有生产初始化调用；`Tool/useTool.ts` 的 `runModel/onModel` 未绑定当前工具栏入口。旧轮询函数仍在，且 `type=modelRun` 分支会调用它（仅有未完成模型记录才发请求）。这些代码归 PC，未迁到场景模块，后续与旧入口一起核实清理。

## 状态与验收

- 缺原因、只读、上下文变化及请求失败继续沿用已有拒绝/保留输入规则，不兼容旧审核枚举。
- 回归覆盖默认“必须修改”、选择“建议修改”的提交参数，以及审核通过不带原因和类型；公共 API/会话及质检适配测试验证传输与恢复。
- 运行两项目相关测试、类型检查及构建，失败区分本次与既有问题。静态核对和 Mock 单测不能代替登录态后端联调。

## 本次验证结果

- 管理端定向 5 文件、68 项测试通过；PC 定向 11 文件、88 项测试通过，覆盖审核值、全局独立/联合保存、失败回读及并发编辑。
- 管理端定向 ESLint 通过；PC 定向 ESLint 无错误、5 条未使用绑定警告。定向格式及差异检查通过。
- PC 生产构建、公共 scenario/tracking SDK 构建通过，产物包含 setGlobalLabelAttribute。
- 管理端标准 build 在自动声明文件 components.d.ts 写入时遇到 UNKNOWN 文件错误；恢复生成副作用后，仅以临时配置关闭 dts 生成，应用构建通过。临时配置已删除，正式构建配置未改。
- 管理端项目 type-check 脚本退出成功，但根 tsconfig 只有 references；显式应用类型检查仍有 111 条诊断。PC 全量类型检查仍有 1020 条诊断，与前轮日志比较无新增诊断种类。未将完整类型检查记为通过，本次修改的公共 API/会话及 PC 保存 TS 文件未报错。
- 实际浏览器验证了驳回弹窗的 MUST_FIX/SUGGESTION 选项与切换，随后取消；未提交真实审核或全局属性写入。前端回归不等于真实后端落库验收。

## 2026-10-30 全局独立保存联调反馈

用户确认空数组触发的 100001/不能为空为后端问题，并明确新规则：没有具体帧修改时传 frames: null；有帧修改时只传真实脏帧数组。公共会话统一生成载荷，覆盖手动、切帧、自动保存；失败保留全局草稿并允许手动重试。本轮不执行真实写入。
