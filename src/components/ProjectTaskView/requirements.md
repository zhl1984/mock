# ProjectTaskView 项目任务公共组件

> UI 设计分支说明：本组件为 v0.8 项目任务页的公共实现，供任务管理模块（`src/views/task-management/components/project-task.vue`）与项目管理模块（`src/views/project-management/task/index.vue`）两个入口复用；两个入口仅任务列表操作栏不同，其余展示与交互完全一致。统计数据与任务列表均已接入真实接口，操作栏的点击行为由各使用方自行接入。

## 功能目标

按项目展示任务数据可视化统计与任务列表：任务统计环形图、数据总量（含整体生产进度）、日生产量趋势三块统计面板，以及服务端分页的任务列表；操作栏内容由使用方通过插槽定制。

## 使用场景

- 任务管理模块：操作栏展示「待领取/标注/审核」，供任务处理入口接入。
- 项目管理模块：操作栏展示「详情/重新指派」，进入标注任务详情或重新指派负责人。

## Props 与插槽

- `projectCode?: string`：项目业务编码，任务统计与任务列表均按该编码查询真实接口；挂载及编码变化时自动加载。未传入时组件展示空态。
- `checkPermissions?: boolean`：任务列表请求是否携带 `checkPermissions=true`（由后端按当前用户计算并返回行内 `permissions`）。任务管理入口传 true；项目管理入口不传，后端不返回权限字段。
- `#actions="{ record }"`：操作列插槽，`record` 为 `TaskWorkItem`；两个入口各自渲染操作按钮与禁用逻辑。
- `refresh()`（defineExpose）：刷新统计数据与任务列表，供使用方在行操作成功后调用（如领取、重新指派完成）。

## 字段与展示内容

三块统计面板数据模型 `TaskStatistics` 与 `/task/statistics` 响应业务模型一致：

- 任务统计：`sampleStatistics` 的待开始/进行中/已完成环形图（固定顺序与配色：待开始灰、进行中蓝、已完成绿），右侧图例展示数量与占比（占任务总数百分比，保留 1 位小数），中心显示三种状态数量之和（任务总数）。
- 数据总量：`dataStatistics` 的数据总量（大数字单独一行）与已完成、待开始、标注中、质检中、未完成五项指标（一行五列）；整体生产进度（已完成/数据总量）标题行右侧展示「已完成/总量」千分位数值，进度条下方左右分别为已完成比例、未完成比例（百分数保留 1 位小数，总量为 0 时展示 0%）。
- 日生产量：`dailyProduction` 的按日完成量平滑折线图（浅色面积填充，图例固定卡片右上角，横向网格线为虚线），图例尾部帮助图标悬浮展示统计口径「按日期统计当日完成的样本数量」；后端缺省时兜底为空数组展示空图。X 轴仍显示完整 `YYYY-MM-DD`，折线贴左右边；全部日期左对齐，从刻度向右展开。最右侧日期会超出画布，轴上不显示该标签，悬浮提示仍展示完整日期。

任务列表（`GET /task`，业务模型 `TaskWorkItem`：id、name、type、status、sampleCount、processedCount、assigneeId、startAt、endAt、permissions）：

- 列：任务名称（加粗）、类型（标注/审核，服务端单选筛选）、状态（待开始/进行中/已完成，纯文本展示，服务端单选筛选）、样本总数（`sampleCount`，右对齐千分位）、已提交（`processedCount` 当前已处理样本数，右对齐千分位）、操作（固定右侧，插槽内容）。
- 分页由后端执行（`pageNo`/`pageSize`，默认每页 10 条），表格使用服务端分页模式。
- 搜索与筛选均为服务端查询：任务名称关键词 `keyword`、状态 `status`、类型 `taskType`（后端单值参数，表头筛选为单选 `dmFilter`）；搜索与筛选条件变化均回到第一页重新查询，翻页保留条件。
- 行内 `permissions`（`canClaim`/`canOperate`/原因文案）按入口控制：携带 `checkPermissions=true` 时由后端按当前用户计算返回，原样透出给使用方插槽消费；未携带时响应不含该字段，API 层按状态兜底（待领取可领取、进行中可操作）。

## 交互规则

- 统计与列表独立加载互不阻断：统计加载中展示 spin，失败仅弹出错误提示并保留上次成功数据（首次为 0 值兜底），不使用占位组件填充统计区；列表加载中展示表格 loading，失败清空当前页并提示错误。
- 项目编码变化时复位搜索、筛选与分页并重新加载统计与列表，过期响应直接丢弃。
- 组件纵向布局：统计区固定内容高度，任务列表卡片铺满剩余高度，表体内部滚动、分页固定底部；窄屏（≤1100px）统计面板降为两列、日生产量跨两列，≤700px 降为单列且页面整体滚动。
- 浅色、深色主题均通过主题令牌取色；文案全部走 `taskManagement.projectTask.*` 国际化键。

## 状态处理

- 统计数据：加载、成功两态；失败仅提示错误，不改变页面结构，保留上次成功数据或 0 值兜底。
- 任务列表：表格 loading；失败清空当前页并提示；空数据显示统一空态。

## 接口依赖

- `getTaskStatisticsApi(projectCode)`（`src/api/task.ts`）：`GET /task/statistics`，业务码非 `0` 或统计数值缺失/非数字时抛错，由组件弹出错误提示。
- `getTaskListApi({ projectCode, pageNo, pageSize, keyword?, status?, taskType?, checkPermissions? })`（`src/api/task.ts`）：`GET /task`，服务端分页；可选搜索与筛选（业务枚举入参，API 层转换为后端编码 `PENDING`/`IN_PROGRESS`/`COMPLETED`/`ANNOTATION`/`QUALITY`）；`checkPermissions: true` 时后端计算并返回行级操作权限，不传则不返回；后端协议字段（`taskId`/`taskType`/`taskName`/`sampleTotal` 等）在 API 层转换为 `TaskWorkItem` 业务模型并逐字段校验。
- 两个接口均处于前后端联调期，已显式配置 `redirectOnNotFound: false`，联调稳定后移除。

## 验收标准

- 挂载即按 `projectCode` 请求统计与列表，编码变化时复位并重新请求；未传编码展示空态。
- 数据总量面板展示五项指标、整体生产进度（已完成/总量）与两个比例百分数，1 位小数、总量为 0 时为 0%。
- 任务列表翻页、修改页大小、搜索与类型/状态筛选均触发服务端请求并正确回显；携带 `checkPermissions` 时行内包含真实 `permissions`，未携带时不包含。
- 操作栏内容由使用方插槽渲染；调用 `refresh()` 可重新加载统计数据与列表。
- 接口失败时统计与列表均弹出明确错误提示（统计保留原数据、列表清空当前页），页面不出现占位错误组件；深色主题与内容溢出展示正常。
