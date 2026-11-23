# 任务管理-任务详情页

> UI 设计分支说明：本页为任务管理模块的 v0.8 任务详情页入口，由项目任务列表行「标注/审核」操作进入，页面内容由公共组件 `TaskDetailView`（`src/components/TaskDetailView/`）承载，详情与样本列表已接入真实接口（组件文档中说明）。

## 功能目标

展示所选任务的任务信息卡与样本列表，供标注/审核人员查看任务并进入后续处理流程。

## 使用场景

- 用户在任务管理-项目任务列表对进行中任务点击「标注」或「审核」进入本页。

## 交互规则

- 路由 `/task-management/:id/task/:taskId`，路由名 `task-management-task-detail`；主布局、无菜单项、沿用任务管理权限键与 `developing` 标记；路由标题「任务详情」。
- 面包屑「任务管理 / 项目任务 / 标注任务详情（或审核任务详情）」：前两级分别链接 `/task-management` 与 `/task-management/{projectCode}`，末级标题由详情加载完成后按任务类型刷新，加载前展示「任务详情」。
- 页面本身无业务逻辑，仅透传路由中的 `taskId` 并监听组件 `loaded` 事件刷新面包屑。

## 接口依赖

- 详情数据由公共组件调用 `getTaskDetailApi(taskId, query)` 获取（真实接口），详见 `src/components/TaskDetailView/requirements.md`。

## 验收标准

- 项目任务列表点击「标注/审核」进入本页，刷新直达地址可访问，面包屑三级正确且按任务类型显示末级标题。
- 标注任务的当前标签或搜索结果为空时，「进入工作台」仍可定位到该任务无筛选列表的首个样本。
