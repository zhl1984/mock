# 公共工作台跳转工具需求

## 功能目标

提供 `goToScenarioWorkbench`，根据 `designerCode` 和任务上下文参数生成对应工作台地址并在新窗口打开。

## 参数与规则

- 入参为 `designerCode` 与 `{ taskId, itemId, qualityTaskId?, status? }`。
- `3D_DY` 使用 `taskId`、`clipId`（由 `itemId` 映射）和状态模式参数；质检任务场景额外传 `qualityTaskId`，普通标注任务不传。
- 医疗设计器已移除；`CT_DESIGNER` 保留为接口类型，入口统一提示“建设中”并终止跳转，不再读取医疗工作台地址或拼接参考检查参数。
- 未配置地址时提示并终止跳转。

## 验收标准

- 地址参数按工作台协议生成并进行 URL 编码。
- 跳转使用新窗口及 `noopener,noreferrer`。
- 医疗项目及真实医疗任务入口均不打开新窗口，点云的任务参数、状态模式和质检上下文保持原规则。

## 浏览器 UUID 兼容（2026-10-23）

- 为 2D 工作台对象、审核批次及批注提供 `createUUID()`，从已有 `utils` 入口调用；无接口或依赖变更。
- HTTPS、localhost 及普通 HTTP 均可使用。支持原生 `crypto.randomUUID()` 时优先使用；方法缺失时使用普通 HTTP 下可用的 `crypto.getRandomValues()` 生成 UUID v4，保留版本位、变体位及标准字符串格式。
- 不覆盖浏览器全局 API，不修改已有 ID、业务数据和存储键，其他公共工具的行为保持不变。
- 验收原生路径、缺少 randomUUID 的路径、UUID v4 格式和连续生成的独立性；浏览器验证普通 HTTP 下完成新建对象及保存对象/样本批注，并确认刷新保留。
