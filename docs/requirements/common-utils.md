# 公共工作台跳转工具需求

## 功能目标

提供 `goToScenarioWorkbench`，根据 `designerCode` 和任务上下文参数生成对应工作台地址并在新窗口打开。

## 参数与规则

- 入参为 `designerCode` 与 `{ taskId, itemId?, taskType, status?, sampleStatus? }`。`taskId`、`itemId` 为数字或字符串；`taskType` 为 `annotation`（标注）或 `review`（审核/质检）；`status` 为 `pending`、`inProgress` 或 `completed`。
- 提供 `itemId` 时直接定位该样本；未提供时，通过 `getTaskDetailApi` 查询当前任务的无筛选第一页（仅取一条），用返回样本的 `itemId` 和状态继续打开。无样本或查询失败时提示并终止跳转。
- `sampleStatus` 为样本业务状态：`unsubmitted`、`submitted`、`reworking`、`unreviewed`、`reworkReview`、`reviewed`。只用于决定 `mode`，不写入查询参数。
- 查询串的 `taskType` 直接写入入参取值（`annotation` 或 `review`）。标注与审核都把入参 `taskId` 写入查询参数 `taskId`，不写入 `qualityTaskId`。
- `sampleStatus` 为 `reworking` 时写入 `mode=re`，优先于任务状态推导的模式。其余情况：`review` 的 `inProgress` 写入 `mode=qc`，`pending` 与 `completed` 写入 `mode=readonly`。`annotation` 的 `inProgress` 不写 `mode`，`pending` 与 `completed` 写入 `mode=readonly`。未传 `status` 且样本不是待返修时不写 `mode`。
- `3D_DY` 额外使用 `clipId`（由 `itemId` 映射）。其他工作台使用 `itemId`。
- `IMAGE_2D_DESIGNER` 使用 `VITE_IMAGE_TOOL_URL` 配置的入口，并在通用任务类型与模式处理后写入 `itemId`；不得请求医学影像元数据。
- 仅 `CT_DESIGNER` 通过 `GET /annotation-tasks/ohif/{itemId}` 查询 `studyInstanceUID` 后写入 `StudyInstanceUIDs`；查询失败时提示并终止跳转。
- 未配置地址时提示并终止跳转。

## 验收标准

- 地址参数按工作台协议生成并进行 URL 编码。
- 2D 工作台携带正确编码的 `taskId`、`itemId`、`taskType` 及适用的 `mode`，不携带 `sampleStatus`。
- 入参 `sampleStatus` 为 `reworking` 时地址包含 `mode=re`，不再按任务状态写入 `qc` 或 `readonly`。
- 跳转使用新窗口及 `noopener,noreferrer`。
- 缺少 `itemId` 时按同一任务查询默认样本，地址使用该样本 ID 和状态；无样本时不开窗口。

# 活动 ID 生成补充

提供 generateId():string，经 common.ts 与 commonUtils 暴露；纯实现放在 id.ts，供独立 SDK 直接引用，避免带入本文件已有业务依赖。优先 crypto.randomUUID；API 缺失或调用异常时仅回退 Math.random().toString(16).slice(2)，不添加时间戳或序号。降级结果不保证 UUID 格式，不用于安全凭据。降级不保证跨标签页或平台唯一性；测试验证优先级与随机字符串降级。
