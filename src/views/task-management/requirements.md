# 任务管理需求

## 功能目标

提供任务管理菜单主页面，通过任务状态统计与任务管理专用的参与项目列表接口展示项目状态统计（四张统计卡片）和项目列表，支持搜索、类型筛选、状态筛选、截止时间排序与服务端分页；行操作「进入项目」进入对应项目任务页，查看任务数据可视化统计与任务列表。

## 使用场景

- 已登录用户从开发环境的“在建功能”菜单进入任务管理。
- 用户查看项目总量与各状态项目分布，搜索项目并按类型/状态筛选、按截止时间排序、切换分页。
- 用户对可进入的项目点击「进入项目」，查看该项目的任务统计与任务列表。

## 字段与展示内容

页面上下两区：上区为四张统计卡片，下区为项目列表表格（白色卡片容器）。

### 统计卡片区

- 四张卡片按设计稿固定：全部、进行中、已完成、异常，图标置于 44×44px 的浅蓝色圆形底中，标题使用 `font-xs`（12px）。
- 数据来自任务管理专用统计接口（`GET /task/participating-projects/statistics`），四个口径与卡片一一对应：全部=`totalCount`、进行中=`runningCount`、已完成=`completedCount`、异常=`abnormalCount`，由后端直接计算，前端不再从项目管理统计换算。
- 数值千分位展示，字体与项目管理统计卡片一致：默认界面字体、使用 `font-xxl`（24px）、字重 400、行高 1。

### 项目列表

- 列：项目名称（加粗、固定左侧）、类型（`projectTypeCategory` 分类名称，服务端多选筛选，候选为图像/点云/文本/大模型/音视频/数据采集六个一级分类；联调期行数据缺失展示 `--`）、状态（标签 + 服务端多选筛选）、样本总数（`dataCount`，右对齐千分位；项目未统计时为空展示 `--`）、描述（`projectDesc`，超长省略）、截止时间（服务端排序；未配置时为空展示 `--`）、操作（固定右侧「进入项目」）。
- 项目名称列使用 `ellipsis: true`，在单元格内保持单行，超出可用宽度时显示省略号；悬浮时使用表格默认标题提示显示完整名称。
- 状态枚举与标签配色沿用项目管理列表：`PENDING` 待开始（灰，本页文案统一为「待开始」，与项目任务页任务状态口径一致）、`PROCESSING` 系统处理中（蓝）、`RUNNING` 进行中（蓝）、`COMPLETED` 已完成（绿）、`FAILED` 异常（红）；状态筛选不提供「系统处理中」。

## 交互规则

- 列表查询、筛选、排序、分页均由服务端作用于完整结果集：`keyword`、`status`、`projectTypeCategory`（值为一级分类中文名：图像/点云/文本/大模型/音视频/数据采集）、`sortField` + `ascSort`、`pageNo`/`pageSize`；条件变化回到第一页，翻页保留条件。
- 搜索框按回车或清除后触发服务端查询。
- 类型与状态筛选均使用表格枚举筛选器（`dmFilter`，单选，列上显式 `multiple: false`）：类型候选为六个一级分类，选项值直接作为 `projectTypeCategory` 查询参数值；状态选项与状态标签共用同一套文案，不含「系统处理中」。表格枚举默认多选，确认值是选中值数组；这两列对应的查询参数仍是单个 `status` / `projectTypeCategory`，必须保持单选，否则筛选条件无法写入请求。
- 行操作「进入项目」：`COMPLETED`（无需继续处理）与 `PENDING`（尚不可进入）状态置灰禁用，其余状态按项目业务编码进入 `/task-management/:id`（`id` 为 `projectCode`）。
- 项目任务页由公共组件 `ProjectTaskView`（`src/components/ProjectTaskView/`）承载：页面按路由中的项目业务编码调用真实接口（统计 `GET /task/statistics`、列表 `GET /task` 服务端分页，支持 `keyword`/`status`/`taskType` 服务端搜索与单选筛选），并开启 `checkPermissions`（组件 `check-permissions`），任务列表按当前用户返回操作权限；统计面板与任务列表的展示和交互详见 `src/components/ProjectTaskView/requirements.md`。
- 项目任务页统计区域固定纵向布局：任务统计环形图、数据总量（含整体生产进度与已完成/未完成比例）、日生产量三块面板，任务列表卡片自动铺满页面剩余空白；列表内容超过可用高度时仅表体滚动，分页保持在卡片底部。
- 任务列表操作栏规则：先按任务状态决定按钮，再由权限决定可用性——未开始（`PENDING`）展示「待领取」，`canClaim` 为 `false` 时置灰不可点击；进行中（`IN_PROGRESS`）按任务类型展示「标注」（`ANNOTATION`）或「审核」（`QUALITY`），`canOperate` 为 `false` 时置灰不可点击；已完成（`COMPLETED`）按任务类型展示「标注/审核」且一律置灰不可点击。本入口列表请求携带 `checkPermissions=true`，权限为后端按当前用户计算的真实结果；后端未返回 `permissions` 时前端按状态兜底（待领取视为可领取、进行中视为可操作）。
- 「待领取」点击后弹出二次确认弹窗：标题「领取任务」，警示图标取主题警告色，正文「是否确认领取该任务，领取任务后，该任务无法被其他人领取？」，按钮「取消 / 确认领取」（确认领取为主按钮）；确认后调用领取接口，成功提示「任务领取成功」并刷新统计数据与任务列表（该行转进行中、按最新状态与权限回显操作按钮），失败提示后端业务错误消息（无业务消息时提示「任务领取失败」）。
- 「标注/审核」点击进入任务详情页 `/task-management/{projectCode}/task/{taskId}`（路由名 `task-management-task-detail`），页面由公共组件 `TaskDetailView` 承载；面包屑「任务管理 / 项目任务 / 标注任务详情（或审核任务详情）」，末级标题由详情加载后按任务类型刷新。
- 项目任务页面包屑为「任务管理 / 项目任务」，刷新直达保持一致。

## 状态处理

- 统计卡片区：加载失败仅提示错误，保留上次数值或初始 0，不阻断列表。
- 项目列表：表格 loading；失败清空旧数据并提示错误，由统一空态承接；空数据显示表格空态。
- 主页面数据全部来自真实接口，页面不再维护本地 mock。

## 接口依赖

- `getParticipatingProjectStatisticsApi()`（`src/api/task.ts`）：`GET /task/participating-projects/statistics`，任务管理专用的参与项目状态统计，驱动四张统计卡片；接口处于联调期，已显式配置 `redirectOnNotFound: false`，联调稳定后移除。
- `getParticipatingProjectsApi(query)`（`src/api/task.ts`）：`GET /task/participating-projects`，任务管理专用的参与项目列表，服务端分页查询当前用户参与的项目；查询参数：`keyword`、`status`、`projectTypeCategory`（一级分类中文名）、`sortField` + `ascSort`、`pageNo`/`pageSize`，行结构含分类名称 `projectTypeCategory`（后端稍后随行返回，联调期缺失由 API 层兜底为 null）、可空的 `dataCount` 与 `deadline`。接口处于联调期，已显式配置 `redirectOnNotFound: false`，联调稳定后移除。
- 项目任务页：`getTaskStatisticsApi(projectCode)`（`GET /task/statistics`）与 `getTaskListApi({ projectCode, pageNo, pageSize, keyword?, status?, taskType?, checkPermissions: true })`（`GET /task`，服务端分页与搜索筛选；本入口携带 `checkPermissions` 获取按用户计算的行级权限），均在 `src/api/task.ts`，联调期已配置 `redirectOnNotFound: false`；后端协议字段由 API 层转换为 `TaskWorkItem` 业务模型。领取接口 `claimTaskApi(taskId)`（`POST /task/{taskId}/claim`，路径参数任务 ID）同在 `src/api/task.ts`，联调期同样配置 `redirectOnNotFound: false`。
- 任务详情页 `getTaskDetailApi(taskId, query)`（`src/api/task.ts`）：`GET /task/{taskId}` 真实接口，任务基础信息与样本分页由服务端返回，样本状态/AI来源/关键词筛选均在服务端执行；详见 `src/components/TaskDetailView/requirements.md`。

## 验收标准

- 登录后可通过在建功能菜单进入 `/task-management`，刷新直达地址也可访问。
- 四张统计卡片数值与参与项目统计接口一致：全部/进行中/已完成/异常分别对应 `totalCount/runningCount/completedCount/abnormalCount`。
- 项目列表为真实数据：搜索、类型筛选、状态筛选、截止时间排序、分页均可触发服务端请求并正确回显；类型筛选候选为图像/点云/文本/大模型/音视频/数据采集，状态筛选不含「系统处理中」且「待启动」展示为「待开始」；样本总数千分位右对齐，类型列展示 `projectTypeCategory` 分类名称，类型/样本总数/截止时间为空时展示 `--`。
- 长项目名称在窄表格中单行省略，悬浮可查看完整名称；短名称正常显示，名称不会撑高表格行。
- `COMPLETED`、`PENDING` 项目「进入项目」置灰；其余状态点击后进入 `/task-management/{projectCode}`，统计面板与任务列表展示该项目真实数据，面包屑为「任务管理 / 项目任务」。
- 任务列表为真实数据：翻页与页大小变化触发服务端请求并正确回显总数；操作栏按 `canClaim` 展示「待领取」或「标注/审核」，已完成任务操作置灰。
- 「待领取」点击弹出二次确认弹窗；确认领取成功提示「任务领取成功」且统计与列表刷新（该行转进行中）；失败提示明确错误消息。
- 「标注/审核」点击进入任务详情页，任务信息卡与样本列表正常展示，刷新直达地址可访问，面包屑按任务类型显示「标注任务详情/审核任务详情」。
- 列表加载失败与统计加载失败有明确错误提示，列表失败后可重新搜索触发恢复。
- 空结果、开发/生产环境路由边界和未登录访问鉴权正常；深色主题与内容溢出展示正常。

## 空值展示统一规则

- 字段空值占位统一引用 `src/constants/format.ts` 的 `DEFAULT_EMPTY_TEXT`，不硬编码占位文本。
- 保留原有空值判断和有效值格式化规则；表单回填不将占位文本作为提交值。
- 无新增接口依赖；验收时确认空值展示一致，非空内容与原有交互保持不变。

## 列表多选筛选修正

- 枚举候选默认多选，完整解析 dmFilter 的嵌套选中数组，去重后以候选顺序比较；选择顺序不影响查询条件。
- 项目状态、自迭代和任务列表类型筛选均使用数组参数，同一字段为任选匹配，字段间组合筛选；API 将数组转换为英文逗号分隔的单个参数值，例如 status=RUNNING,FAILED；单值保持兼容。
- 清空时不传对应参数，条件变化回到第一页，翻页与排序保留全部选择。自迭代 false 不得丢失。
- 验收单项、多项、取消一项、重置确定和翻页保留条件。

## Sorting extensibility

- Forward the active sorter field and direction without a deadline-only restriction.
- Compare both field and direction; reset to page one when either changes.
- Preserve sorting on pagination and omit both sorting parameters when cleared.
- Verify deadline and dataCount sorting, switching fields with the same direction, and clearing sorting.
