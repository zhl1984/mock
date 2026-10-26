# 公共工作台跳转工具需求

## 功能目标

提供 `goToScenarioWorkbench`，根据 `designerCode` 和任务上下文参数生成对应工作台地址并在新窗口打开。

## 参数与规则

- 入参为 `designerCode` 与 `{ taskId, itemId, taskType, status? }`。`taskId`、`itemId` 为数字或字符串；`taskType` 为 `annotation`（标注）或 `review`（审核/质检）；`status` 为 `pending`、`inProgress` 或 `completed`。
- 查询串仍写工作台协议编码：`review` 写 `taskType=QUALITY` 并把 `taskId` 写入 `qualityTaskId`，`annotation` 写 `taskType=ANNOTATION` 并写入 `taskId`，两者不同时出现。
- `review` 的 `inProgress` 写入 `mode=qc`，`pending` 与 `completed` 写入 `mode=readonly`。`annotation` 的 `inProgress` 不写 `mode`，`pending` 与 `completed` 写入 `mode=readonly`。未传 `status` 时不写 `mode`。
- `3D_DY` 额外使用 `clipId`（由 `itemId` 映射）。其他工作台使用 `itemId`。
- 仅 `CT_DESIGNER` 通过 `GET /annotation-tasks/ohif/{itemId}` 查询 `studyInstanceUID` 后写入 `StudyInstanceUIDs`；查询失败时提示并终止跳转。
- 未配置地址时提示并终止跳转。

## 验收标准

- 地址参数按工作台协议生成并进行 URL 编码。
- 跳转使用新窗口及 `noopener,noreferrer`。

# 活动 ID 生成补充

提供 generateId():string，经 common.ts 与 commonUtils 暴露；纯实现放在 id.ts，供独立 SDK 直接引用，避免带入本文件已有业务依赖。优先 crypto.randomUUID；API 缺失或调用异常时仅回退 Math.random().toString(16).slice(2)，不添加时间戳或序号。降级结果不保证 UUID 格式，不用于安全凭据。降级不保证跨标签页或平台唯一性；测试验证优先级与随机字符串降级。
