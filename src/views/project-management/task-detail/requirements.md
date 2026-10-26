# 项目管理-任务详情页

> UI 设计分支说明：本页为项目管理模块的 v0.8 任务详情页入口，由项目任务列表行「详情」操作进入（替代原跳转旧版标注任务详情页的行为，旧页面与路由保留供工作台等既有入口使用），页面内容由公共组件 `TaskDetailView`（`src/components/TaskDetailView/`）承载，详情数据当前为设计稿 mock（组件文档中说明）。

## 功能目标

展示所选任务的任务信息卡与样本列表，供项目成员查看任务生产情况与样本明细。

## 使用场景

- 用户在项目管理-项目任务列表点击任务行「详情」进入本页。

## 交互规则

- 路由 `/project-management/task/:id/detail/:taskId`，路由名 `project-task-detail-v2`；主布局、无菜单项、沿用项目管理权限键；路由标题「任务详情」。
- 面包屑「项目管理 / 项目任务 / 标注任务详情（或审核任务详情）」：前两级分别链接 `/project-management` 与 `/project-management/task/{projectCode}`，末级标题由详情加载完成后按任务类型刷新，加载前展示「任务详情」。
- 页面本身无业务逻辑，仅透传路由中的 `taskId` 并监听组件 `loaded` 事件刷新面包屑；「重新指派」仍留在项目任务列表页。

## 接口依赖

- 详情数据由公共组件调用 `getTaskDetailApi(taskId)` 获取，当前为设计稿 mock，详见 `src/components/TaskDetailView/requirements.md`。

## 验收标准

- 项目任务列表点击「详情」进入本页（不再跳转旧版页面），刷新直达地址可访问，面包屑三级正确且按任务类型显示末级标题。
