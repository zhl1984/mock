# TaskDetailView 任务详情公共组件

> UI 设计分支说明：本组件为 v0.8 设计稿的「标注/审核任务详情」公共实现，供任务管理模块（`src/views/task-management/task-detail/`）与项目管理模块（`src/views/project-management/task-detail/`）两个入口复用，页面展示与交互完全一致。详情与样本列表均已接入真实接口（`GET /task/{taskId}`），样本分页与筛选由服务端执行。

## 功能目标

按任务展示任务信息卡（任务名称、状态标签、按任务类型区分的操作按钮、项目编号/批次/负责人/样本数量/开始时间/截止时间字段）与样本列表卡（状态标签页 + 名称搜索 + 样本卡片网格 + 服务端分页）。标注任务操作为「进入工作台/提交」，审核任务操作为「审核驳回/审核通过」。

## 使用场景

- 任务管理模块：项目任务列表行点击「标注/审核」进入本页。
- 项目管理模块：项目任务列表行点击「详情」进入本页。

## Props 与插槽

- `taskId?: string`：任务 ID；未传入时组件展示空态。
- `loaded` 事件：详情加载成功后携带 `TaskDetailInfo` 抛出，供入口页按任务类型刷新面包屑标题。
- `refresh()`（defineExpose）：按当前筛选与页码重新加载详情。

## 字段与展示内容

数据模型 `TaskDetailInfo`（`src/api/task.ts`）：id、name、type（annotation/review）、designerCode（3D_DY/CT_DESIGNER，接口未返回时为 null）、status（pending/inProgress/completed）、projectCode、batchNo、assigneeName、sampleCount、startedAt、deadlineAt、samples（当前页样本）、sampleTotal（当前筛选下分页总数）。

- 任务信息卡：任务名称（大字号加粗）+ 状态标签（待开始灰/进行中蓝/已完成绿，与 `ProjectTaskView` 一致；审核任务进行中展示「审核中」，其余状态与任务列表文案一致）；右侧「审核记录」（链接按钮，两种类型均展示）；审核任务另展示「审核驳回」（红色 danger 主色按钮 + 关闭圈图标）与「审核通过」（绿色实心按钮 + 对勾圈图标）；标注任务另展示「进入工作台」（蓝色主色按钮 + 链接图标）与「提交」（绿色实心按钮 + 发送图标）；下方两列字段：项目编号、批次（第 {n} 批，审核任务无批次时整项隐藏）、负责人（待领取时展示「未领取」）、样本数量（千分位 + 个）、开始时间、截止时间（空值展示 `--`）。
- 样本列表卡：标题「样本列表」居左，标签页与名称搜索框成组靠右；样本卡片底部标签按任务类型区分——标注任务为数量标签：人工 n 绿/AI n 蓝/问题 n 红；审核任务为审核状态标签：已审核绿/未审核灰/返修审核蓝（文案与标签页一致）+ 问题 n 红；数量为 0 的标签不展示；缩略图地址未就绪或加载失败时回退占位图标；底部分页「第 {start}-{end} 条，共 {total} 条」，每页 10 条。
- 标签页按任务类型区分（服务端 `status` 参数过滤）：
  - 标注任务（按设计稿顺序）：全部、已提交（`SUBMITTED`）、未提交/待返修、AI标注（`source=AI`，按后端约定清空 `status`）。
  - 审核任务（按设计稿顺序）：全部、已审核（`REVIEWED`）、未审核/复审。
- 样本状态使用后端大写枚举（`TaskDetailSampleStatus`）；`issueCount` 后端当前固定返回 0，「问题」标签暂不展示。
- 组合页签使用 `['UNSUBMITTED', 'REWORKING']` 和 `['UNREVIEWED', 'REWORK_REVIEW']`，API 将其映射为状态数组，以重复的 `status` 查询参数发送，例如 `status=UNREVIEWED&status=REWORK_REVIEW`。
- 面包屑末级标题按任务类型展示「标注任务详情/审核任务详情」，加载前为「任务详情」（入口页负责）。

## 交互规则

- 样本分页与筛选均由服务端执行（`pageNo`/`pageSize`/`keyword`/`status`/`source`）：标签页切换、关键词搜索、翻页都触发重新查询；标签页与搜索变化后回到第一页，翻页保留标签页与关键词条件。
- 搜索框按回车或清除后触发服务端查询（与 `ProjectTaskView` 搜索一致）。
- 首次加载整页 spin；翻页与筛选仅对样本列表区域展示 loading，失败保留当前数据并提示错误（优先后端业务消息）。
- 「进入工作台」使用当前页第一个样本调用 `goToScenarioWorkbench`：`taskId`、`designerCode` 与 `taskType` 取自详情，`itemId` 取该样本的 `itemId`。点击样本卡片时改为使用卡片对应样本。任务类型与状态直接传详情上的 `annotation`/`review` 和 `pending`/`inProgress`/`completed`。样本状态为 `REWORKING` 时转换为工作台的 `reworking` 状态，令 `mode` 为 `re`；其余样本状态不影响工作台模式。缺少 `designerCode`、样本或 `itemId` 时提示失败且不打开窗口。当前页样本为服务端分页结果，「进入工作台」定位的是当前页首个样本。
- 「审核记录」点击跳转审核记录页（列表已接真实接口 `GET /task/{taskId}/review-records`）：按当前入口推导目标路由（任务管理入口 `task-management-review-records`，项目管理入口 `project-task-review-records`），并以 `type` query 携带任务类型供记录页面包屑展示；详见 `src/components/TaskReviewRecords/requirements.md`。
- 「审核驳回」「审核通过」已接真实接口（`POST /task/{taskId}/reject`、`POST /task/{taskId}/approve`）：点击后对应按钮 loading，另一按钮同步禁用防止重复提交；成功提示「任务审核驳回成功/任务审核通过成功」并返回来源项目任务列表（返回逻辑与「提交」一致）；失败提示后端业务消息（无业务消息时提示「任务审核驳回失败/任务审核通过失败」）并停留当前详情页，保留浏览状态便于重试。标注任务不展示这两个按钮，「进入工作台」「提交」同理不在审核任务展示。
- 「提交」已接真实接口：点击后按钮 loading 并阻止重复提交；已完成（`completed`）任务置灰不可提交。成功提示「任务提交成功」并返回来源项目任务列表（按当前入口推导：任务管理详情返回 `task-management-project-task`，项目管理详情返回 `project-task-v2`，直达地址同样正确返回）；失败提示后端业务消息（无业务消息时提示「任务提交失败」）并停留当前详情页，保留浏览状态便于重试。
- 浅色、深色主题均通过主题令牌取色；文案走 `taskManagement.taskDetail.*` 国际化键（状态文案复用 `taskManagement.projectTask.status.*`）。

## 状态处理

- 详情首次加载中展示整页 spin；失败仅弹出错误提示、详情区保持空白；`taskId` 缺失展示空态。
- 样本翻页/筛选加载中仅样本区域 spin；失败保留当前页数据并 message 提示；筛选结果为空时展示统一空态。

## 接口依赖

- `getTaskDetailApi(taskId, query)`（`src/api/task.ts`）：`GET /task/{taskId}`，返回任务基础信息及固定任务样本分页；`query` 含 `pageNo`/`pageSize`（服务端分页）、`keyword`（样本名称模糊查询）、`status`（样本状态过滤，标注与审核任务状态集不同）、`source`（AI 标注来源过滤，须清空 `status`）。后端协议字段（`taskId`/`taskName`/`taskType`/`designerCode`/`itemStatus`/`thumbnailUrl`/`manualAnnotationCount` 等）在 API 层逐字段校验并转换为 `TaskDetailInfo` 业务模型，样本状态保留后端大写枚举。`designerCode` 缺失时转为 `null`；返回了非 `3D_DY`/`CT_DESIGNER` 的编码时按详情加载失败处理。接口处于联调期，已配置 `redirectOnNotFound: false`，联调稳定后移除。
- `submitTaskApi(taskId)`（`src/api/task.ts`）：`POST /task/{taskId}/submit`（方法按领取接口惯例取 POST），提交后任务转为已完成并返回任务状态快照（与领取接口共用的 `TaskActionState` 结构）；联调期已配置 `redirectOnNotFound: false`，联调稳定后移除。
- `rejectTaskApi(taskId)` / `approveTaskApi(taskId)`（`src/api/task.ts`）：`POST /task/{taskId}/reject` 与 `POST /task/{taskId}/approve`，审核动作完成后返回任务状态快照（与领取/提交共用的 `TaskActionState` 结构）；两接口处于联调期，已配置 `redirectOnNotFound: false`，联调稳定后移除。
- 工作台跳转复用 `goToScenarioWorkbench`（`src/utils/common.ts`）：按 `designerCode` 生成地址，标注与审核都写 `taskId`；点云场景用 `clipId`，CT 场景先查询 `studyInstanceUID`。

## 验收标准

- 挂载即按 `taskId` 加载详情；缺失时展示空态；失败仅弹出错误提示。
- 任务信息卡展示名称、状态标签与六个字段；操作按钮按任务类型正确切换（审核任务：审核记录/审核驳回/审核通过，标注任务：审核记录/进入工作台/提交）；样本列表卡的标签页、搜索、样本卡片网格与分页可用。
- 标签页集合随任务类型正确切换；各状态标签页与 AI标注 标签页触发对应 `status`/`source` 参数的服务端查询并正确回显；搜索与翻页参数正确。
- 「进入工作台」定位当前页首个样本；点击样本卡片定位该卡片样本。缺少设计器编码或样本时提示失败且不打开窗口。「审核记录」跳转审核记录页。「审核驳回」「审核通过」为真实接口：进行中任务点击后对应按钮 loading、另一按钮禁用；成功提示并返回来源项目任务列表；失败提示错误并停留详情页。
- 「提交」为真实接口：进行中任务点击后按钮 loading；成功提示「任务提交成功」并返回来源项目任务列表；失败提示错误并停留详情页；已完成任务的「提交」置灰。
- 缩略图正常展示，地址为空或加载失败回退占位图标；数量为 0 的样本标签不展示。
- 深色主题与内容溢出展示正常。

## 空值展示统一规则

- 字段空值占位统一引用 `src/constants/format.ts` 的 `DEFAULT_EMPTY_TEXT`，不硬编码占位文本。
- 保留原有空值判断和有效值格式化规则；表单回填不将占位文本作为提交值。
- 无新增接口依赖；验收时确认空值展示一致，非空内容与原有交互保持不变。
