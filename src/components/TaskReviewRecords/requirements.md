# TaskReviewRecords 审核记录公共组件

> UI 设计分支说明：本组件为 v0.8 设计稿的「审核记录」公共实现，供任务管理模块（`src/views/task-management/review-records/`）与项目管理模块（`src/views/project-management/review-records/`）两个入口复用。列表已接入真实接口（`GET /task/{taskId}/review-records`），分页与搜索由服务端执行。

## 功能目标

按任务展示审核记录列表：记录序号、样本名称、提交人、审核人、审核时间、问题数量、审核结果（通过/未通过），支持样本名称搜索与服务端分页（默认每页 20 条，可选 10/20/50）。

## 使用场景

- 任务详情页（标注/审核任务）点击「审核记录」进入，按任务维度查看历史审核结果。

## Props

- `taskId?: string`：任务 ID；缺失时不发起请求，表格展示空态。

## 字段与展示内容

- 页面卡片标题「审核记录」，右上为样本名称搜索框（请输入样本名称）。
- 列表列与业务模型 `TaskReviewRecord`（`src/api/task.ts`）：记录序号（`recordNo`）、样本名称（`itemName`，主色文字）、提交人（`submitterName`）、审核人（`operatorName`，两者缺失时用「-」占位）、审核时间（`createdAt`，`formatDateTime` 格式化为 `YYYY-MM-DD HH:mm:ss`）、问题数量（`issueCount`）、审核结果（`result`）。
- 审核结果标签：通过（绿色 `dm-tag-3`）/ 未通过（红色 `dm-tag-4`），与平台状态标签样式一致。
- 分页由 `DmAppTable`（`mode="service"`）托管：「第 x-x 条，共 y 条」+ 每页条数切换；表格标题栏自带字段管理器按钮；行 `row-key` 使用 `operationLogId`。

## 交互规则

- 分页与搜索均由服务端执行（`pageNo`/`pageSize`/`sampleName`）：搜索回车或清除后回到第一页重新查询；翻页与调整页大小保留关键词条件。
- 样本名称当前仅按设计稿展示主色文字，无点击行为；后续如需跳转工作台再补充交互。

## 状态处理

- 加载中表格区域 spin；失败清空当前页数据并 message 提示（优先后端业务消息，无则「审核记录加载失败」）；筛选结果为空时展示统一空态（`components.table.empty`）。
- 请求序号守卫过期响应：连续翻页或任务切换时丢弃旧请求结果。

## 接口依赖

- `getTaskReviewRecordsApi(taskId, query)`（`src/api/task.ts`）：`GET /task/{taskId}/review-records`，`query` 含 `pageNo`/`pageSize` 与样本名称模糊查询 `sampleName`（空字符串不传）；后端协议字段（`itemName`/`submitterId`/`submitterName`/`operatorId`/`operatorName`/`createdAt`/`reviewResult`(`PASS`/`FAIL`) 等）在 API 层逐字段校验并转换为业务模型（`reviewResult` → `passed`/`rejected`；姓名为可选字段，缺失或空串归一为 `null`）。接口处于联调期，已配置 `redirectOnNotFound: false`，联调稳定后移除。

## 验收标准

- 从任务详情页「审核记录」进入后按任务加载记录列表，面包屑为四级「…/任务详情/审核记录」。
- 搜索按样本名称走服务端查询并回到第一页；分页与每页条数切换触发服务端查询；空结果显示空态。
- 通过/未通过标签样式正确；深色主题与内容溢出展示正常。

## 空值展示统一规则

- 字段空值占位统一引用 `src/constants/format.ts` 的 `DEFAULT_EMPTY_TEXT`，不硬编码占位文本。
- 保留原有空值判断和有效值格式化规则；表单回填不将占位文本作为提交值。
- 无新增接口依赖；验收时确认空值展示一致，非空内容与原有交互保持不变。
