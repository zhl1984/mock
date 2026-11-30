# 工作台需求

## 功能目标

提供 `/workbench` 页面，展示当前用户的公告、工作概览、待办和可领取任务。页面边距与项目总览一致。公告继续使用设计静态数据；概览、待办和可领取项目请求真实后端接口。

## 使用场景

已登录且菜单权限包含 `workbench` 的用户，从侧栏「工作台」进入本页，查看自己可参与、可领取和今日已处理的数量。

## 字段与展示内容

- 页头：标题「工作台」、主按钮「刷新」。不展示面包屑，避免与页内标题重复。
- 区块标题「我的工作概览」，标题旁不附说明。
- 同一张白色卡片内横向排列 6 项指标，项与项之间用浅色分隔线。每项左侧为浅色圆形图标，右侧为名称和数量。图标依次为：可参与项目 `FundFilled`、可领取任务 `CarryOutFilled`、可领取标注样本 `FileTextFilled`、可领取审核样本 `CheckSquareFilled`、今日已标注样本 `FileTextFilled`、今日已审核样本 `CheckSquareFilled`。
- 六项指标绑定概览接口字段：`projectCount`、`taskCount`、`annotationCount`、`qualityCount`、`todayAnnotationCount`、`todayQualityCount`。缺字段不能显示成 0。数量使用 `font-xxl`（0.24rem，即 24px），字重 400、行高 28px。首次加载结束前不展示指标卡片。加载结束但概览尚未成功时，六项仍展示名称和图标，数字用「--」占位，不显示空状态。已有上一次成功数据时刷新失败仍保留上次数字。
- 页面左右留白、页头与区块间距对齐项目总览：主布局不再额外加 `pd-24`，页头上边距 40px、左右 24px，区块内边距 22px 24px 24px。
- 页面在布局内容区内纵向滚动。内容列仍为最大 1520px 并水平居中，纵向滚动条贴在布局视口右缘，不贴在 1520px 内容列右缘。
- 文案使用 `workbench` 国际化键。窄屏时指标改为 3 列、再改为 2 列。
- 页头下方、我的工作概览上方为公告条，左右留白与概览区块一致。从左到右为当前公告标签、正文、发布时间，最右侧为「全部公告」。标签按类型显示「置顶公告」「系统通知」或「任务公告」。发布时间使用 `YYYY-MM-DD`，颜色为辅助说明色，字号与正文相同，靠右排在正文和按钮之间。标签、正文和发布时间一起向上滚出，按钮保持不动。
- 公告使用 3 条设计静态数据，顺序固定：
  1. 置顶公告，2026-09-24：医学影像项目标注规范已更新，请开始任务前及时查看
  2. 系统通知，2026-09-23：标注工具将于本周六 02:00—04:00 进行例行维护
  3. 任务公告，2026-09-22：城市点云项目新增审核批次，符合权限的操作员可领取

## 公告交互

- 公告不少于 2 条时，每 8 秒切换下一条，最后一条之后回到第一条。切换使用向上滚动，过渡约 0.4 秒。
- 点击「全部公告」不展开列表。暂时与顶栏「消息中心」相同，提示「功能正在建设中，即将开放」，轮播继续。
- 只有 1 条时不轮播。没有公告时不展示公告条。
- 系统开启减少动态效果时，到点直接更换文案，不做滚动动画。

## 我的待办

- 工作概览下方为「我的待办」，只展示标题，不附带说明。白卡片内页签为「全部」「待标注」「待审核」，默认「全部」。不提供「待返修」页签，列表也不展示返修标签、退回信息或「查看并返修」。
- 「全部」按接口顺序展示。其余页签按 `taskType` 只保留 `ANNOTATION` 或 `QUALITY`。当前类型没有数据时，卡片内水平、垂直居中显示与项目管理列表相同的 `a-empty`，文案为「暂无待办」。
- 进入和刷新时仍按 `pageSize=100` 顺序取完接口 `total` 覆盖的各页，再在已取回的全量上切换页签。不把某一页的局部结果当成全部待办，分页也不再请求接口。
- 当前页签筛选后的条数大于 5 时，在列表底部右侧显示分页器，每页 5 条，文案为「第 {start}-{end} 条，共 {total} 条」。不超过 5 条时不显示分页器。切换页签回到第 1 页。数据变少导致当前页超出范围时，回到最后一页。
- 每一行使用后端字段：`taskName`、`projectName` 和 `endAt`、`processedCount` / `sampleTotal`（百分比为 `processedCount / sampleTotal × 100`，向下取整，避免未全部完成时提前显示 100%；总数为 0 时显示 0%）和进度条、线框按钮。`ANNOTATION` 按钮为「继续标注」，`QUALITY` 按钮为「继续审核」。`endAt` 为空时截止日期显示占位符。
- 「继续标注」和「继续审核」都跳转任务管理任务详情 `/task-management/{projectCode}/task/{taskId}`，路由名 `task-management-task-detail`。路径第一段使用当前行的 `projectCode`，任务参数使用当前行的 `taskId`，不额外请求。当前角色没有任务管理菜单、路由未注册并出现 `No match for {"name":"task-management-task-detail", ...}` 时，不离开工作台，用警告提示「当前角色未开启任务管理菜单权限，请联系管理员开启」。连续点击只保留这一条提示。
- 待办内容来自 `GET /workbench/tasks`，不再使用设计静态任务。接口按 `created_at`、`id` 倒序返回，页面保持该顺序。

## 可领取任务

- 待办下方为「可领取任务」，标题旁不附说明。
- 页签为「全部项目」「有标注任务」「有审核任务」，括号内是当前搜索结果中的项目数。默认「全部项目」。右侧搜索框高度为 40px，输入文字为 16px，按项目名称或项目 ID 过滤，清空后恢复。
- 项目以三列卡片展示。卡片使用 `projectName`、`projectTypeCategory`、`projectCode`、`deadline`、`taskCount`、`sampleCount`、`progressPercent` 和「进入项目」。窄屏改为两列、再改为一列。同一项目只有一种 `taskType`。
- `taskType` 为 `ANNOTATION` 时数量文案为「可领取标注任务」「可领取标注样本」；为 `QUALITY` 时为「可领取审核任务」「可领取审核样本」。
- 「进入项目」跳转到任务管理项目任务页 `/task-management/{projectCode}`，路由名 `task-management-project-task`，路径参数使用当前卡片的 `projectCode`。不额外请求。当前角色没有任务管理菜单、路由未注册并出现 `No match for {"name":"task-management-project-task", ...}` 时，不离开工作台，提示与「继续标注」相同。没有匹配项目时，水平、垂直居中显示与项目管理列表相同的 `a-empty`，文案为「暂无可领取任务」。
- 项目内容来自 `GET /workbench/projects`，不再使用设计静态项目。页面没有项目分页器，进入和刷新时按 `pageSize=100` 取完各页后再做搜索和页签筛选。页签数量按当前搜索词在已取回数据中计算，同一项目仍只有一种 `taskType`。

## 交互规则

- 路由地址为 `/workbench`，名称为 `workbench`，使用主布局。
- 按路由 `permissionKeys: ["workbench"]` 与 `/users/me` 的 `menuTree.permissionKey` 匹配。
- 进入页面即请求概览、待办和可领取项目，并读取公告静态数据。点击刷新重新请求这三个接口并再次读取公告。
- 首次加载显示整页 loading，内容区留出高度，不先展示「--」、空待办或空项目。四路数据都结束后再展示当前结果。
- 已有结果时刷新保留当前公告、指标、待办和项目，内容区和刷新按钮同时进入 loading。加载未结束时不再叠一次新请求。
- 指标只展示，不跳转。公告正文只展示，不跳转。「继续标注」和「继续审核」进入任务管理任务详情，「进入项目」进入任务管理项目任务页。

## 状态处理

- 首次加载显示 loading，不先用「--」或空列表冒充结果。加载结束但概览仍无成功数据时不补 0，六项数字显示「--」。
- 刷新时保留当前内容，内容区和按钮同时进入 loading。
- 概览读取失败时在页头下方提示错误，并保留上一次成功的指标。待办或项目读取失败时清空对应列表，并在页头提示错误，不影响公告和另外一块已成功的数据。空列表且没有错误提示才表示当前确实没有数据。
- 未登录访问仍由现有路由守卫处理。

## 接口依赖

- 页面调用 `src/api/workbench.ts` 的 `getWorkbenchOverviewApi`、`getWorkbenchAnnouncementsApi`、`getWorkbenchTasksApi` 与 `getWorkbenchProjectsApi`。
- `getWorkbenchOverviewApi` 请求 `GET /workbench/overview`。`getWorkbenchTasksApi` 请求 `GET /workbench/tasks`。`getWorkbenchProjectsApi` 请求 `GET /workbench/projects`。三个接口处于联调期，请求配置 `redirectOnNotFound: false`。业务包装 `code` 不是 `"0"` 或数值 `0` 时失败，不把 HTTP 200 直接当成成功。概览六项和项目 `counts` 缺字段时失败，不补 0。
- 分页默认 `pageNo=1`、`pageSize=10`，合法范围 1～100。调用方传入非法分页时在发请求前拒绝。`taskType` 只传 `ANNOTATION` 或 `QUALITY`，省略表示全部。项目 `keyword` 去掉首尾空白后为空则不传。
- 公告仍返回同一文件中的设计 mock，不请求 `GET /workbench/announcements`。公告字段为 `id`、`tag`、`content`、`publishedAt`。`tag` 只取 `pinned`、`system`、`task`，分别对应置顶公告、系统通知、任务公告。
- 待办分页项为 `taskId`、`taskType`、`taskName`、`status`、`assigneeId`、`sampleTotal`、`processedCount`、`startAt`、`endAt`、`projectCode`、`projectName`。`projectCode` 为非空项目业务编码，缺失或为空时整行失败。项目分页项为 `projectCode`、`projectName`、`projectDesc`、`projectTypeCategory`、`projectStatus`、`taskType`、`deadline`、`taskCount`、`sampleCount`、`progressPercent`，并带 `counts`。
- 页面直接绑定这些字段。展示文案仍由页面按字段翻译。页面用 `collectWorkbenchPages` 按最大页大小把各页拼成完整列表，搜索和页签仍在这份列表上完成。待办在这份全量上再按每页 5 条做前端分页；可领取项目仍不显示分页器。

## 验收标准

- 拥有 `workbench` 权限的用户打开 `/workbench` 能看到页头和工作概览标题。概览 6 项数字来自 `GET /workbench/overview`，不是写死的 6、22、486、124、48、20。
- 页面留白与项目总览一致，内容列最大 1520px 并水平居中，纵向滚动条贴在布局视口右缘。卡片样式为白底、圆形图标、名称在上、数量在下。
- 首次进入时内容区显示 loading，四路数据结束前不出现「--」或空列表。刷新会再次请求概览、待办和可领取项目，并让内容区和按钮一起进入 loading，同时保留上一次已展示的内容。公告仍是上述 3 条设计数据，刷新不向公告接口发请求。
- 公告每 8 秒向上滚到下一条，正文右侧展示对应发布日期。点击「全部公告」不展开，只提示功能正在建设中，轮播不停止。
- 公告在工作概览上方；概览下方能看到待办。页签只有全部、待标注、待审核。列表顺序和内容与 `GET /workbench/tasks` 一致，不含接口未返回的返修行。当前页签超过 5 条时只显示 5 条，并可翻到后续前端页；不超过 5 条时没有分页器。切换页签只改变列表并回到第 1 页。点击「继续标注」或「继续审核」进入 `/task-management/{projectCode}/task/{taskId}`，翻页不再请求接口。
- 待办下方能看到可领取任务。项目、页签数量来自 `GET /workbench/projects` 取回的全量；搜索和页签只过滤这份数据。点击「进入项目」进入 `/task-management/{projectCode}`。任务管理路由未注册时，继续标注、继续审核和进入项目都留在工作台，并提示当前角色未开启任务管理菜单权限。
