# 项目管理

Excel 导出中 SALT 已开启单元格使用深蓝色纯色填充（FF000047）和白色文字；填充按 ExcelJS 的 fill.pattern 配置输出。

## 功能目标

展示项目状态统计和项目列表，支持按名称搜索、后端分页，以及新建和查看项目。

## 字段与交互

列表展示项目名称、项目编码、项目状态、SALT 自主学习状态、类型、描述、截止时间和操作（编辑、详情、记录、删除）；描述列默认隐藏（列配置 `visible: false`），仅在表头「字段管理」中主动勾选「描述」后展示，恢复默认后重新隐藏，绑定列表接口的 `projectDesc` 原始字段，类型列绑定 `projectTypeCategory` 分类名称（与任务管理列表统一口径，缺失或为空展示 `--`）。项目名称与项目 ID 列文本后展示复制图标，点击复制对应原始值（项目名称原文、不含千分位的项目 ID 数值文本），悬浮与复制成功提示文案由语言包维护。项目人数和样本数量列的标题左对齐，数字内容右对齐。项目状态枚举为 `PENDING/PROCESSING/RUNNING/COMPLETED/FAILED`，其中 `PENDING`（待启动）为 v0.8 创建流程新增的初始状态（项目创建后未开始），展示为灰色中性标签，其余沿用原语义色；项目状态列支持按“待启动、系统处理中、进行中、已完成、异常”筛选；SALT 自主学习状态列支持按“已开启、未开启”筛选，筛选条件提交后由服务端查询并回到第一页。截止时间列支持表头排序，升序通过 `sortField=deadline&ascSort=true` 请求服务端，降序通过 `sortField=deadline&ascSort=false` 请求服务端，恢复默认顺序时不传排序参数；切换排序后回到第一页。新建按钮进入 `/project-management/create` 独立新建页面，查看操作跳转到对应项目详情页。

顶部状态统计卡片不显示边框；数字使用与列表样本数量一致的默认界面字体和数字样式，不单独引入展示字体。
统计卡片内的标签和数字整体垂直居中，四个页面保持一致。
统计卡片文字左侧展示与卡片含义匹配的蓝色图标，图标置于浅蓝色圆形底中。

列表的「编辑」操作进入 `/project-management/create?projectCode={项目编码}`（路由名 `project-create`，复用 v0.8 新建页六模块表单的编辑模式，仅起止时间、描述与团队成员可编辑，详见 `create/requirements.md`）；「详情」操作进入 v0.8 新版项目任务页 `/project-management/task/:id`（路由名 `project-task-v2`，原「任务」入口按 v0.8 设计更名为「详情」，页面内容不变，详见 `task/requirements.md`）；「记录」操作仅在项目开启 SALT 自主迭代（`iterationEnabled` 为 `true`）时展示，进入 v0.8 改造的 SALT 自主学习记录页 `/project-management/:id`（路由名 `project-detail`，仅保留模型自迭代面板，详见 `../project-details/requirements.md`）。进入记录页时，使用项目编码并通过主布局面包屑 setter 在“项目管理”后追加“SALT 自主学习记录”路径。v0.8 新版竖版详情页（`project-detail-v2`，六个配置总览卡片 mock，详见 `detail/requirements.md`）当前暂无列表入口，保留待后端总览接口就绪后再接入。

删除项目时先弹出确认框；确认后调用删除接口，成功则刷新列表和统计卡片并提示成功，失败则提示错误。

新建页面不在内容区重复展示页面标题，整体外边距为 24px。v0.8 正在将其改造为六个带序号模块的连续表单：基础配置、数据来源、标签模板、质检方案、团队成员、模型服务；灰色内容区上白色模块卡片纵向堆叠，底部固定左对齐的取消与确认按钮。六个模块及创建、编辑提交流程以新建页需求为准。旧场景和成员联动组件已清理，新版成员树转换继续保留。详细需求见 `create/requirements.md`。

页面标题、统计卡片、表格列名、状态标签、操作按钮、搜索占位文案和错误提示统一通过 `projectManagement` 国际化语言包维护，页面与 API 层不硬编码用户可见中文文案。

## 接口依赖

列表使用 `GET /projects`、`GET /projects/statistics`，通过 `pageNo/pageSize/keyword/status/iterationEnabled/sortField/ascSort` 查询；`sortField` 当前仅使用 `deadline`。

新建页 v0.8 改造期间不调用创建接口；提交流程待六模块完成后重新设计，接口依赖以 `create/requirements.md` 为准。项目详情使用 `GET /projects/{projectCode}`。

## 验收标准

页面路径为 `/project-management`，统计卡片与表格可加载，搜索、状态筛选、截止时间排序和分页可交互，搜索、状态筛选和分页触发后端请求，加载失败与空数据有明确状态。

- 状态筛选使用项目列表接口的 `status` 和 `iterationEnabled` 查询参数；清空筛选时不传对应参数。两列均为服务端单值查询，枚举筛选必须设置 `multiple: false`；默认多选会把选项包进数组，页面无法映射到这两个参数。
- 「记录」操作仅在 `iterationEnabled` 为 `true` 的项目行展示，点击进入 SALT 自主学习记录页；未开启项目不显示该操作。
- 截止时间排序由项目列表接口对完整结果集执行，不允许仅对当前页数据做前端排序。

新建页与编辑页的字段、校验和真实提交流程验收以 `create/requirements.md` 为准。

- 本次不改列表样式、字段、筛选、排序或公共 Table 组件，原有查询行为保持。

## 旧场景依赖清理

旧 ProjectSceneStep、ProjectMemberStep 和 useProjectMembers 已清理，新版成员树转换继续保留。新版六模块创建、编辑流程以新建页需求为准，不再依赖旧场景标签、规则及质量方案关联。

## 空值展示统一规则

- 字段空值占位统一引用 `src/constants/format.ts` 的 `DEFAULT_EMPTY_TEXT`，不硬编码占位文本。
- 保留原有空值判断和有效值格式化规则；表单回填不将占位文本作为提交值。
- 无新增接口依赖；验收时确认空值展示一致，非空内容与原有交互保持不变。
