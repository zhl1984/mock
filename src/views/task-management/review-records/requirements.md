# 审核记录页（任务管理入口）

## 功能目标

任务管理模块下任务详情页「审核记录」进入的审核记录列表页，面包屑为四级「任务管理 / 项目任务 / 标注任务详情（或审核任务详情）/ 审核记录」。

## 页面结构

- 路由：`/task-management/:id/task/:taskId/review-records`（路由名 `task-management-review-records`，`developing: true`）。
- 页面负责设置四级面包屑、透传 `taskId` 并承载公共组件 `TaskReviewRecords`；列表、搜索与接口见 `src/components/TaskReviewRecords/requirements.md`。
- 第三级标题按任务详情页跳转时携带的 `type` query 展示「标注任务详情/审核任务详情」；直达地址缺失 `type` 时退回通用「任务详情」。

## 验收标准

- 从任务详情页「审核记录」进入后面包屑四级正确；刷新直达地址页面可访问，面包屑第三级退回「任务详情」。
