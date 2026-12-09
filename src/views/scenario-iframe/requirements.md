# 场景标注 iframe 需求

## 通用内间距规范

面板、卡片和内容区的内间距应尽量保持视觉统一，默认使用 `12px`。场景根作用域 `html.scenario-embedded-page` 提供 CSS 变量 `--sip-padding: 12px`，深浅主题和挂到 body 的浮层均可继承。新增或调整布局时统一遵循此规则，优先复用已有间距工具类，需要组件专属内间距样式时引用 `var(--sip-padding)`；确有业务或交互需要的例外应在对应需求中说明。既有模块随相关布局修改逐步统一，验收时检查相邻区域的视觉对齐和内容溢出情况。

## 质检批注正在审核与历史分组（2026-11-12）

具身场景的审核列表在 embodied 目录独立维护，复用公共列表模板和样本批注弹窗；具体需求见 [具身审核面板](./layouts/embodied/requirements.md#质检与样本批注面板)。

深色文字颜色：“正在审核...”沿用正文色 `#dce6f5`；审核人和批注正文使用 `#b7c4d7`（五位无效色值 `#b7cd7` 按上一轮有效配色补全）。已删除记录继续灰化，浅色保留原文字色。

深色图标颜色：批注搜索放大镜与筛选图标统一为 `rgb(135, 152, 177)`；样本批注按钮图标为 `rgb(183, 196, 215)`。浅色继续使用原主题文字色，输入文字、占位符及其他按钮不变。

外观更新（2026-11-17）：审核批注 panel 按参考图使用 1px 外边框、8px 圆角，标题栏高度随内容自适应。样本批注入口改为标题旁 30px 描边对话图标按钮，保留提示、可访问名称及原事件；关闭图标为 18px，点击区仍为 32px。搜索框与筛选按钮高 36px，工具区上下留白 14px/8px、左右 12px。列表左右留白和卡片间距均为 12px；卡片边框使用主题控件边框，圆角 5px，卡片头使用浮层底色，正文使用面板底色；目标标题 14px，正文行高 22px，等级标签高 24px、透明底色与同色描边。已删除对象使用独立弱化文字、背景及灰色等级标签，不再降低整行透明度。浅色同步沿用主题变量；右侧宿主工具栏不在 iframe 内重复实现。无新增接口或消息字段，验收覆盖样本入口、关闭、查询、整行选择、删除阻止冒泡、长批注换行及窄面板滚动。

功能目标：质检布局 `qc` 在历史上方展示当前未归档批注，历史按一次审核分成一组。同一条样本、同一个 `trackId` 或同一个 `annotationObjectId` 在正在审核里只有一条。再次保存走编辑接口，删除只移除正在审核的问题，并清掉属性表单里对应的回填。

使用场景：本轮由健康场景接入。2D 和道路仍查询扁平 `data.list`，沿用原来的 `items` 展示。它们改为同一套审批方式时，只替换各自的数据接入，继续使用公共 `QcHistory`、属性面板和样本弹窗。

字段与展示：正在审核展示审核人和问题，不受搜索词影响。审批历史不分页，一次展示全部审核分组；搜索框输入结束后按批注内容查询历史。旁边的筛选按钮可点击，当前不执行筛选。分组内包含样本批注和对象批注。有 `annotationObjectId` 的是框，只有 `trackId` 的是对象。宿主尚未同步标注索引时不把目标判成已删除；索引确认缺失后该行置灰。

正在审核中的删除按钮默认使用次要文字色，鼠标悬停或键盘聚焦时图标变为主题危险色，并显示圆角背景；悬停提示“删除批注”，点击不触发整行选择。

交互：正在审核里点击样本批注或标题栏「样本批注」打开样本弹窗，消息携带已有问题的 `{ id, description, issueLevel, editable }`，弹窗直接回填正文和级别，不再次查询审批历史接口。正在审核的样本批注允许修改正文和级别，保存按已有问题 ID 调用 `updateQualityIssue`；仅无样本批注时调用 `saveQualityIssue`。点击对象批注定位并打开属性面板；历史对象只定位，已删除目标提示不可定位。`qc-history` 布局不显示正在审核。

接口：分组查询、新增、编辑和删除均调用后端接口。新增批注统一复用 `saveQualityIssue`（`saveScenarioIframeQualityIssueApi`），不保留独立的审核新增封装。进入样本、保存、编辑、删除和审核成功后刷新正在审核和历史。

回填时序：弹窗仅由 `SAMPLE_COMMENT_REFRESH` 载荷初始化，不区分场景类型；挂载时不发起查询，重复打开时使用最新载荷。有效载荷回填问题 ID、正文和级别，保存时按该 ID 调用 `updateQualityIssue`。没有现有批注时清空旧草稿并走 `saveQualityIssue`。

验收：健康质检模式可以新增、回填编辑和删除当前批注；历史在输入搜索内容后按描述查询；筛选按钮可以点击，当前不触发查询，搜索不改变正在审核；已删除对象置灰且不能定位。2D 旧历史列表、样本批注入口和按审核人分组保持原样。

## 具身智能动作属性面板

新增 `embodied/action-property-panel`，身份为 `property`。初始空表单，标签暂展示 getLabelConfig 全部返回结果，片段数据由 object 的 ACTION_PROPERTY_FORM_SYNC 初始化。支持时间校验及 CURRENT_TIME 请求、ACTION_CHANGE 双向同步、属性同步、确认完成和删除重置，遵循四种模式权限。完整字段、通信契约、状态边界及验收规则见 [具身智能面板需求](./layouts/embodied/requirements.md#动作属性面板)，Demo 同步入口为 `demo/docs/scenario/index.md` 及已支持面板目录。

## 强制开发约定：Demo 同步与四种模式

- **每次改动必须同步 Demo**：修改 `src/views/scenario-iframe` 时，必须同步更新 `demo/docs/scenario` 中对应的文档、示例和验证入口，覆盖技术改造、通信及数据收集协议调整、已有面板变更和新面板开发；不得只修改平台实现。同步内容按实际影响范围更新，确保开发者可以在 Demo 环境理解并验证本次变化。
- **每次开发新面板必须考虑标注、返修、质检、只读四种模式**，明确业务表单和质检区域的显示与编辑权限，不能只实现标注模式。存在质检区域时，统一遵循下表；没有质检区域时无需新增该区域。

## 当前模式规则

统一使用以下四种模式，未传 mode 时默认 annotation。本规则替代旧的 quality / view 模式约定；旧名称不作为新协议可选值。本文历史记录中与本规则冲突的模式描述以本节为准；本次为需求与文档调整，不代表运行时代码已经完成迁移。

| mode               | 模式 | 业务属性表单                   | 质检表单（如有）                 |
| ------------------ | ---- | ------------------------------ | -------------------------------- |
| annotation（默认） | 标注 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| re                 | 返修 | 可填写、选择，遵循字段自身约束 | 不展示                           |
| qc                 | 质检 | 全部禁用                       | 可填写、选择，不加载历史质检信息 |
| readonly           | 只读 | 全部不可操作                   | 不展示                           |

首次加载、模式切换均应用对应权限；模式切换不得将历史质检信息带入 qc 表单。禁用状态须同时阻止变更回调写入；隐藏区域不保留占位。没有质检区域的面板无需额外新增。验收覆盖默认模式、四种显式模式、切换后的权限与质检显隐，以及 qc 不加载历史质检信息。

- 状态与交互：首次加载及模式切换时均按当前模式更新权限；禁用业务表单时不得通过交互继续修改标注内容，隐藏质检区域时不保留其占位。
- 接口依赖：模式取值按本节新约定迁移，数据传递继续使用现有 URL 与通信通道；如本次开发涉及契约变化，必须同步更新 Demo 中对应说明和示例。
- 验收标准：每次改动检查 `demo/docs/scenario` 同步情况；新面板分别验证四种模式下的表单权限和质检区域显隐，并在对应面板需求及 Demo 说明中记录。

## 2D 对象名称同步（2026-11-06）

- 功能目标与场景：对象改名后，标注对象列表与属性面板展示同一对象名称；完整快照同步、撤销恢复和标签切换均沿用宿主确认的名称。
- 字段与展示：普通单标注对象优先使用业务 `name`，缺省时使用宿主 `annotationName`；仅两者均缺失（非字符串）时按现有标签名加序号生成兜底名称。显式空字符串表示用户已清空，不能用宿主旧名称或默认名称覆盖；多标注对象的业务 `name` 同样保留显式空值。列表 `label` 与属性字段 `objectName` 使用相同解析结果。
- 交互与状态：改名只更新名称，不改变对象 ID、标注归属、选择、来源和保存协议；多标注对象继续使用业务对象名称，标注明细保留各自名称。
- 名称编辑允许删除最后一个字符或全选清空；输入期间仅更新属性面板本地草稿，失去焦点后去除首尾空格并通过既有身份变更消息一次性回传，画布和对象列表此时才同步。空字符串不强制恢复原名称，未修改的名称不重复发送。清空后可继续输入新名称，质检和查看模式仍不可编辑。
- 草稿状态：编辑期间同一对象、同一标签的宿主快照不能覆盖当前输入；切换对象、标签或清空选择时重置草稿，旧输入失焦不得修改新对象。标签选择仍沿用原即时同步规则。
- 接口依赖：复用现有 `ANNOTATIONS_SYNC`，不新增请求或修改宿主协议。
- 验收标准：改名、撤销、切标签后的列表名称与属性面板一致；缺名对象正常展示；多标注分组及全局标签不受影响。
- 编辑验收：单字符名称删除后输入框为空，输入期间不发出身份变更；失焦后携带 `objectName: ""`；宿主完整快照重复同步后，列表与属性快照仍保持空名称；继续输入并失焦后回传新名称且对象 ID、标签 ID 不变。缺失名称仍生成默认名称。覆盖重复失焦、输入期间收到旧快照、切对象及只读场景。

## 2D 对象属性面板外观（2026-11-13）

- 功能目标与场景：对象属性浮层与右侧标注对象面板的标题栏样式保持一致，压缩表单留白。
- 字段与展示：保留现有标题、身份字段、动态属性及质检区；面板满高、圆角 8px，标题栏高度随内容自适应，上下及左侧内边距为 12px，右侧为 4px，关闭按钮使用与标注对象相同的圆圈关闭图标及 32px 点击区域。
- 交互与状态：关闭行为和属性滚动不变；身份字段顶部及左右内边距改为 16px，动态属性使用 16px 内边距并与身份字段对齐。标签、对象名称及所有动态属性的表单项间距统一为 16px，最后一项不重复叠加底部间距。浅色、深色和短视口均保持可读、可滚动。
- 接口依赖：无新增接口；仅 2D 身份面板应用外观调整，其他公共面板调用方保留现有布局。
- 验收标准：两个面板标题栏分隔线对齐、圆角和关闭图标一致；标签、对象名称及动态属性控件左右对齐且均距容器 16px，底部批注和保存操作仍可访问。

## 2D 枚举属性多选（2026-11-04）

- 功能目标与场景：标签模板配置为多选的枚举属性，进入 2D 工作台后仍允许同时选择多个选项；普通对象和全局标签采用相同规则。
- 字段与接口：读取既有 label-config 的 `config.valueType=ENUM` 和 `config.multiple`。仅 `multiple=true` 映射为 `MULTI_SELECTION`；false 或缺省继续映射为 `DROPDOWN`，不改变接口和属性存储结构。
- 交互与状态：多选展示复选框组，保留数组回显与数组变更补丁；取消选项只移除对应值。字段 readOnly 和整体 disabled 继续阻止编辑，加载、空态和失败沿用现有链路。
- 验收：覆盖普通标签及全局标签多选、单选及缺省配置；通过真实表单连续勾选两个选项、取消一个选项并验证数组补丁。验证已保存数组回显与只读状态。

## 2D 属性面板底部批注布局（2026-11-03）

- 功能目标与场景：质检模式按设计稿将对象批注及保存操作固定在满高属性面板底部，少量属性时不得在按钮下保留大片空白。
- 布局：上方属性区占据剩余空间并独立滚动；下方批注区按内容高度布局，输入框初始一行、最多自动扩展至三行。保存区使用顶部主题分隔线、16px 左右及 12px 上下留白；在 328px 宽属性面板中保存按钮为 296 × 34px，宽度随面板可用空间自适应。Footer 使用 flex 排列，避免继承 html 基准字号产生额外行盒空白；批注区顶部 16px、底部及区块间距 12px，字段内部间距 8px。
- 状态与边界：短视口或长正文时仅批注表单内部滚动，保存按钮保持可见；普通标注模式不预留批注空间。深浅主题沿用主题变量。
- 接口与验收：不修改质检目标、草稿、校验、接口或保存流程。验收覆盖少量/大量属性、正文扩展、短视口、空目标及模式切换。

## 2D 对象属性身份字段（2026-11-02）

- 功能目标与场景：选中 2D 普通对象时，在对象属性面板的动态属性之前固定展示“标签”“对象名称”，不依赖标签是否配置属性。
- 预标注名称为空时，由宿主按标签名与递增序号生成无冲突对象名称（如车1、车2），通过正常暂存/提交的 name 字段回传后端；接口已有名称继续保留。
- 字段来源：标签按对象结果 `labelId` 匹配宿主已加载的 `label-config` 标签名称；对象名称使用结果接口 `name`（宿主映射为 `annotationName`），不得使用对象列表生成的“标签名+序号”替代。
- 数据与状态：身份字段与属性值分离，通过既有 `PROPERTY_OBJECT_SYNC` 增量携带；不写入 `labelAttributes`，不新增接口、请求或 mock。切换对象整体更新，取消选中清空；底部全局标签及其他工作台保持原布局。
- 标注模式下标签使用下拉框展示 label-config 的全部普通标签，对象名称使用可编辑输入框；质检和查看模式禁用两项。属性面板编辑只作用于该对象，左上角工具标签仍仅配置后续绘制。
- 身份编辑通过 ANNOTATION_IDENTITY_CHANGE 通知宿主，携带对象 ID、标签 ID 和对象名称；宿主复用撤销、脏状态、MODEL 转人工与保存链路，更新标签颜色并保留几何及已有属性值。标签变化后按新标签展示属性 schema；全量同步和撤销后刷新当前身份信息。无效标签或旧对象请求不得写入当前对象。
- 布局验收：标签、对象名称按截图顺序纵向排列，与下方动态字段对齐；长名称不撑宽面板；无属性 schema 时仍能看到身份字段与既有空属性提示。深浅主题均可读，质检/查看模式不得修改对象。

## 2D 空对象分组（2026-11-02）

- 功能目标与场景：2D 工作台只展示已有画布对象的普通标签分组，避免空组占据对象列表。
- 展示与交互：普通分组没有对象时不渲染标题、数量和组内空提示；新建首个对象后出现，删除最后一个对象后消失。隐藏对象仍计入分组，不因显隐操作移除组。
- 空状态：加载完成且没有普通对象时，在对象列表区展示 Ant Design Empty 图示与“暂无数据”；全局标签入口继续保留。新增对象后空状态消失，删除最后一个对象后恢复；搜索无命中继续展示“未找到匹配结果”，加载期间不显示空状态。
- 状态与接口：仅过滤展示集合，保留完整标签配置供画布快照解析；全局标签、其他工作台和既有消息/API 不变，不新增 mock。
- 验收：覆盖初始零对象、首次新增、最后删除、对象隐藏、搜索清空和全局标签保留。左上角标签选择由宿主绑定后续绘制工具，不改变已选对象的标签、属性或保存状态。

## iframe 视口适配（2026-10-30）

场景 iframe 的文档宽度跟随宿主分配的实际视口，不继承管理页面 `body` 的 320px 最小宽度。标签面板使用 308px、属性面板使用 328px 时，文档不得因管理页面的最小宽度产生横向滚动条，进而挤占高度触发纵向滚动条。内容超长时仍由面板内部容器滚动，保留满高布局和底部固定区域。本规则不涉及接口、鉴权或业务数据；离开场景页面时恢复普通页面样式。验收覆盖 Windows 常驻滚动条、Mac 自动隐藏滚动条、面板加载态、标签列表及属性表单，普通管理页面继续保持原最小宽度。

## PC 接口契约修订（2026-10-29）

以[本次接口核对记录](../../../docs/requirements/scenario-iframe/pc-tool-api-contract-audit.md)为准：质检历史保留后端扁平分页；驳回类型为 `MUST_FIX/SUGGESTION`，任务设计器字段为 `designerId`。heartbeat、OHIF 不属于当前 PC 接入范围；非场景旧入口已确定后续删除。全局属性已按用户确认支持 `GLOBAL: []` 独立保存，并纳入公共会话的失败重试、回读和切样本保护。标签工具字段保留 `toolBindings` 数组待确认；其他工作台无帧查询另行核实。

## 通信日志开关

ScenarioDemo.html 使用 import.meta.env.DEV 判断开发模式，同步用于宿主 SDK 日志及所有由 buildPlatformUrl 创建的平台 iframe 的 log 参数。开发启动开启，生产构建关闭；平台仍只读取 route.query.log。页面内接入示例推荐宿主使用对应构建工具的开发环境判断，同时配置 SDK 开关和 iframe query。

ScenarioMessageManager 初始化时从当前 route.query.log 读取日志开关，仅字符串 `true` 开启；缺省、false、其他字符串和重复参数数组均关闭。不再以 import.meta.env.DEV 自动开启，不监听运行期间的 query 变化；宿主通过 iframe 路由 query 显式传入。此开关只控制客户端日志，不改变消息处理和构建时 console 裁剪规则。

pc-tool 专属接入需求见 [road 需求文档](./layouts/road/requirements.md)。

## pc-tool 质检批次（2026-10-27，Mock 已实现）

详见 [质检与历史接入计划](../../../docs/requirements/scenario-iframe/pc-tool-quality-integration-plan.md)。按 2026-10-28 修订，PC 对象质检按钮由 `road/PropertyPanel.vue` 绘制，`road/PropertyEntry.vue` 校验上下文后发送 `open-quality-comment`；common PropertyPanel 复用字段能力，PropertyForm 仅处理动态字段。公共 QualityPanel 管理目标、权限、草稿和唯一保存，通过 `actions` 作用域插槽向业务 layout 提供 `saving/canSave/save`，不内置 footer 按钮或其样式；road 自行绘制操作区。公共 QcHistory 保留历史查询与分页，road 负责道路定位适配，宿主执行专业运行时动作。已有 2D 默认接口、内联质检及 collector 保留，新 PC 模式显式启用且不双写。下方第二阶段 ObjectForm 入口描述仍适用于 Demo/已有调用方，不作为 PC 的入口要求。

本次恢复暂存以最新上游功能优先：保留 `9160be85` 带入的样本批注入口、历史刷新事件及按审核人分组能力，不以 PC 接入覆盖其他工作台功能。10-27 将 PC 按钮放入 common 的方案由上述要求替代；本轮验收需覆盖上游旧模式入口/刷新/分组、PC 新模式保存与历史，以及业务 layout 控制 footer 和属性按钮时的权限、过期上下文保护。既有测试记录仅证明对应历史版本，不自动作为本轮通过结论。

当前版本 API 定义尚未提供，本批优先复用场景约定/Mock，缺口暂借旧质检接口结构，明确标注“仅用于现阶段 Mock 调试，非已确认的当前版本接口”。通过可替换数据源验证 PC 与公共场景的新增、历史回读、详情和定位交互；不得将 Mock 字段固化到公共 Panel 或冒充后端能力，正式接口联调另行验收。

实现使用可选 `session/dataSource` 公共 Panel 模式，未传时沿用已有 collector/items 行为；一个 road QualityEntry 提供 `pc-qc` / `pc-qc-history` 通信与排版。PC 显式开发开关为 `roadPanel=1&roadQualityMock=1`。新增和历史共享同标签页 sessionStorage（key `scenario-quality-mock-v1`），刷新保留、关页清理；数据源有故障/延迟注入，保存前向宿主复核权限与目标。同样本按明确帧/对象映射定位，跨样本不可定位；已通过浏览器新增/回读/详情/同帧定位验证，完整证据和未覆盖范围见专项计划。2D 调用与 templates 源码本批未修改。

## common 增量接入 pc-tool（2026-10-27，当前批次）

第二版修正：road 必须直接消费原 `common/LabelPanel.vue` 与 `common/PropertyPanel.vue`，公共组件负责 templates 编排，road 只保留专属布局、工具区和通信适配。新增受控接口显式启用；未传新参数的 2D 保持旧协议、事件、质检和保存时机。受控与旧状态监听不得同时生效。组件通过插槽开放专属内容，禁止把完整公共模板编排重新放回 road。验收包括两种接入模式的真实组件交互及状态隔离。

功能目标与范围以 [pc-tool common 接入计划](../../../docs/requirements/scenario-iframe/pc-tool-public-road-integration-plan.md#当前执行批次common-增量接入2026-10-27已确认计划)为准。common 新增标准快照、受控操作和对象关系能力，由 road 显式接入；不删除公共现有功能或判断，不修改 2D 当前入口、旧消息处理、默认行为及保存请求规则。2D 后续由其负责人适配新结构，再清理重复逻辑。

统一配置 `allowMultipleAnnotationsPerObject` 同时控制新增归属与标注子层级：允许多标注时显示子层级并可向当前同标签可见选中对象追加；不允许时隐藏子层级，每条新标注新建独立对象。pc-tool 显式关闭，不再设计独立的层级开关。无有效对象时新建，无有效标签不分配，重复新增去重；切换配置不重建历史关系。update、active、全量同步和撤销恢复不得按当前选择重新归属。下文 Demo 早期“只影响新增”记录按此补充展示要求，不表示 2D 自动迁移。

road 继续承载布局、道路字段与薄通信适配；公共操作由宿主执行原命令并以快照确认，保留上下文/revision、权限、只读及忙碌判断。属性 iframe 使用 property 身份接收属性快照、发出字段补丁，不维护虚构标签对象树，保留快速输入回声处理和跨帧/对象防串写。数据仍来自原 pc-tool 查询及命令链路，本批不接管正式保存、SDK 全流程或公共质检。

验收包括旧 2D 同步、选择、显隐、删除、保存请求、属性和质检的兼容行为，以及新入口的单/多标注、去重、层级显隐、改名批删、命令确认、旧上下文拒绝、快速输入、撤销与筛选恢复。未接入新入口的工作台不得因新增配置改变原有表现；测试和浏览器证据单独记录。

## 第二阶段公共质检（2026-10-22）

详细设计与验收见[第二阶段开发计划](../../../docs/requirements/scenario-iframe/phase-two-development-plan.md)及[公共模板需求](./templates/requirements.md)。旧 quality-comment 仅参考正文、意见性质和历史卡片内容；公共 QcForm/QcHistory 接入当前 Demo 质检弹窗与历史。公共 ObjectForm 对象行新增质检按钮，布局读取被点击对象的信息，通过现有通信方式通知宿主打开弹窗，并在 quality-submit 回执中携带目标。

保留 `layouts/demo/templates` 原组件与旧 quality-comment；ScenarioDemo.html、Demo 面板编排及 mock 接入公共模板。数据托管、收集回执、弹窗销毁和历史查看沿用现有逻辑，Demo 仍只收集输出，不接真实保存接口。对象质检入口独立于改名/删除的 disabled 控制；Demo 单标注/多标注策略见下节，生产工作台仍独立适配。

### Demo 对象标注数量策略（2026-10-27）

`layouts/demo/LabelPanel.vue` 提供 `allowMultipleAnnotationsPerObject`，默认 true。开启时新增标注追加至当前标签下可见的选中对象，无有效对象则新建；关闭时每条新增标注都在当前标签下新建独立对象，属性为 `{}`。两种方式均选中新标注，入站同步不反向发送激活事件。无有效标签不分配对象，重复 add 不重复创建；update、active、sync 不重新分配。

ScenarioDemo 平台工具栏提供“对象支持多标注”选择，初始值通过同名 URL 参数传入；`OBJECT_ANNOTATION_POLICY_CHANGE` 消息携带布尔字段 `allowMultipleAnnotationsPerObject` 原地切换，面板就绪后补发。有效 URL/消息配置优先于 prop，其他值不覆盖配置。按本轮澄清，切换影响后续新增和标注子层级展示，不重建 iframe、不拆分历史对象、不影响 demo/templates 模板选择。此前该策略仅在 Demo 布局实现；本批将关系策略提供为 common 可选能力，pc-tool 显式使用单标注策略，医疗与旧 2D 当前接入不自动迁移。此配置不新增真实 API，也不改变 pc-tool 本批沿用原宿主命令确认快照的边界。

验收覆盖追加保留属性、新建对象 ID 独立及空属性、数量随对象新增更新、选中与入站无回环、重复 add 去重、无选中或隐藏对象处理、组件/策略切换保持历史关系，以及编辑/激活/全量同步不改变归属。删除最后标注仍保留空对象，跨帧生命周期不在本次范围内。

弹窗标题旁选择原 Demo / 公共 templates；`QC_FORM_SWITCH` 只切换展示，不重建 iframe。对象入口经 `quality-create → OPEN_QUALITY_CREATE` 打开公共表单，目标快照通过 `qualityTarget` 初始化参数传入；校验无效目标时拒绝收集，不能降级为样本意见。公共分支 `quality-submit` 返回 `{ content, severity, target }`；对象目标包含 objectId、objectName、labelId、labelName、annotationIds，任务/样本仍由宿主上下文提供。`qcForm` 控制模板版本，历史查看继续使用 mode=view 和 qcId。

质检布局完成注册后发出 `QUALITY_PANEL_READY`，宿主补发最新模板选择，覆盖 iframe 冷加载期间发生的切换。该事件仅同步展示选择，目标仍由 URL 初始化；不改 SDK 握手协议。根容器使用父级可用宽度，避免纵向滚动产生额外横向溢出。

### API 分层与全量入口

`http.ts`、`sdk.ts` 均通过 `export * from "./config"` 自动导出共用定义与类型，默认导出绑定对应传输层的完整请求对象；不逐项具名导出请求方法。新增接口只维护共用工厂，入口自动获得新方法。`index.ts` 转导出应用版本的默认对象和公共定义。

场景 API 组织在 `src/api/scenario-iframe/`：`config.ts` 维护共用类型、接口工厂和业务响应校验，`http.ts` 绑定应用 Axios 请求层，`sdk.ts` 绑定 Fetch 请求层。`index.ts` 默认导出应用版本以保持原导入路径；场景 SDK 的页面 API 聚合入口显式导入 `/sdk`，避免将应用依赖打入 SDK。两版本具有相同的参数、返回值和业务处理规则。

`http-sdk.ts` 独立使用原生 Fetch，复现应用请求拦截规则而不依赖 Axios 或共用 core：携带 Cookie、序列化查询参数与 JSON、转换响应、按 URL/字符串/函数 key 取消重复请求并清理监听。HTTP 400 返回响应交由业务 API 校验；其他非 2xx 和网络错误抛出 SdkHttpError，取消错误 code 为 ERR_CANCELED。不提供 Axios 动态拦截器注册 API，不弹窗或导航；应用 http.ts 保持不变。

场景 API 直接导入 `src/api/http-sdk.ts`，不通过构建别名替换请求层；SDK 与应用内调用该场景 API 时均使用独立 Axios 实例、构建环境 API baseURL 与 Cookie。HTTP 400 交由业务层检查，其他 HTTP/网络异常抛出并保留状态、后端数据及原始错误。不弹窗、不跳转登录或 404，不加载应用 Router、Store、Ant Design Vue 或全量国际化；错误展示由调用方负责。其他业务模块的 HTTP 封装保持不变。SDK 构建只清理 dist/sdk 子目录，防止旧产物残留。

所有请求定义在 `src/api/scenario-iframe/config.ts`，包含明确的参数、响应类型和业务码处理；页面 `api.ts` 只聚合并导出 `scenarioIframeApi` 及协议类型，不恢复旧接口。HTTP 请求由 API 层统一处理鉴权、Cookie 和异常；业务码成功后才读取业务数据，必需数据和列表结构按接口契约校验。

每个 `ScenarioMessageClient` 实例复制完整 API 集合到 `client.api`，查询、写入、审核和医疗方法全部可访问，覆写某一实例不影响其他实例。纯 API 不收集、不读取实例上下文、不组合业务流程，参数与返回值沿用底层接口。

| 纯 API 方法       | 参数                                                         | 成功返回                          |
| ----------------- | ------------------------------------------------------------ | --------------------------------- |
| getTaskInfo       | taskId                                                       | 任务详情及样本数组                |
| getLabelConfig    | taskId                                                       | 标签、全局标签及属性/工具数组     |
| getFrames         | itemId                                                       | 分页帧列表                        |
| queryResources    | itemId, { frameIds }                                         | 指定帧资源                        |
| queryAnnotations  | taskId, itemId, { scope, clearDeletes? }                     | 标注结果                          |
| saveAnnotations   | taskId, itemId, { GLOBAL?, SEGMENT?, FRAME?, clearDeletes? } | boolean                           |
| getQualityRecords | qualityTaskId, query?                                        | 分页质检历史                      |
| saveQualityIssue  | qualityTaskId, issue                                         | 新问题 ID（number）               |
| submitSample      | taskId, itemId                                               | void                              |
| reviewSample      | taskId, itemId, input                                        | 当前未定义的业务数据（unknown）   |
| getOhifMetadata   | itemId                                                       | 当前未定义的医疗元数据（unknown） |
| getOhifStudy      | itemId                                                       | { studyInstanceUID }              |

列表、属性、工具等集合以接口设计中的数组结构为准，不转换为按 ID 索引的对象。医疗接口纳入维护；计时心跳由其他模块负责，不加入此 API 集合。纯样本提交保留 `api.submitSample`，SDK 的业务流程名称为 `submitAnnotations`，两者不等价。

### SDK 持久化流程

| 便捷方法                        | 收集与处理                                                                                                         | 请求顺序                                                                   | 成功返回                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------- |
| saveAnnotations(overrides?)     | 收集一次 annotation-draft，不拦截 status=false；按顺序合并各项 data.GLOBAL / data.SEGMENT / data.FRAME             | api.saveAnnotations(taskId, itemId, { GLOBAL?, SEGMENT?, FRAME? })，仅一次 | 原始 boolean（含 false）     |
| submitAnnotations(overrides?)   | 收集一次 annotation-submit；任一 status===false 抛出其 message；通过后合并 data.GLOBAL / data.SEGMENT / data.FRAME | 先 api.saveAnnotations；仅返回 true 才 api.submitSample                    | void；两步均成功才 resolve   |
| saveQualityIssue(overrides?)    | 收集一次 quality-submit，先检查全部 status；每项 data 为一条问题                                                   | 依次 await api.saveQualityIssue(qualityTaskId, data)                       | true，不汇总问题 ID          |
| reviewSample(input, overrides?) | 不收集、不自动保存质检问题                                                                                         | api.reviewSample(taskId, itemId, input)                                    | true，不依赖未定义的业务响应 |

标注接口接收 `{ GLOBAL?, SEGMENT?, FRAME? }`，不能直接传回执数组或 `{ taskId, itemId, taskMode, itemMode, data }`。合并只展开各项 `data.GLOBAL / data.SEGMENT / data.FRAME`，不去重、不改写帧和对象内容；布局负责提供符合请求契约的业务数据。质检保存接口每次只接收一条问题，不将整份收集数组作为单条问题提交。

四个便捷方法均使用 `try/catch` 包裹完整流程，包含收集结果结构异常、校验和请求失败；按 log 开关记录错误后原样抛出，不吞错或伪造成功。提交标注时保存返回 false 也会抛错，不执行样本提交。质检逐条保存失败即停止，之前已保存的问题不会回滚，调用方应考虑部分成功后重试的业务策略。

无参与者时 collectData 返回空数组：暂存/提交按当前实现保存 `{}`，提交仍须保存成功；质检无须发请求并返回 true。SDK 不额外推断空数据是否允许，调用方与布局按业务控制。

### 审核参数与任务上下文

审核通过传 `{ reviewResult: "APPROVED" }`；驳回传 `{ reviewResult: "REJECTED" }`。审核参数不再携带驳回原因或意见类型，不自动收集意见，不将意见保存等同于最终审核。

便捷方法默认读取 `client.params.taskId`、`itemId`，单次 overrides 只覆盖对应任务/样本 ID，不修改默认上下文，不透传 taskMode、itemMode、data 或自定义字段。质检场景的 params.taskId 表示质检任务 ID，`saveQualityIssue` 将其作为 qualityTaskId。审核 input 与 overrides 分开传入。

`parseScenarioParams(url, overrides)` 只解析 taskId、itemId、taskMode、itemMode：平台固定路由可读路径参数，query 优先，构造 options.params 最后覆盖；不猜测任意外部路径，忽略其他 query。场景与平台客户端共用此逻辑。切换任务时由调用方更新 params，不自动监听路由或加载数据。

`taskMode` 取 `ANNOTATION`、`QUALITY`、`REWORK` 或 `READONLY`。`itemMode` 在任务上下文中为字符串，`"0"` 表示样本不可编辑，`"1"` 表示可编辑。创建面板和弹窗时，显式 iframe query 优先，缺失项从场景 params 补齐。公共面板缺少有效权限参数时只读。

## 按需收集协议

收集使用 COLLECT_DATA，payload 为 `{ purpose }`。purpose 是开放字符串，annotation-draft、annotation-submit、quality-submit 为现有便捷流程约定，不是消息 type 或白名单。平台用 collectHandlers 或布局的 registerCollector 登记对应处理器，未登记即不参与。

每个目标独立握手：存在处理器先回复 accepted=true，再异步返回结果；拒绝或握手超时（默认 200ms）正常跳过，未参与者 resolve undefined，collectData 将其过滤。已接受者业务回执默认等待 5 分钟，超时、移除、销毁会拒绝；失败时取消本批剩余等待，不影响其他并发批次。迟到/重复回执忽略。此跳过行为属于 collectData/requestPeer，不能套用到通用 request 的拒绝规则。

参与者回复结构：

```ts
{ status: boolean; message: string; data?: unknown }
```

BaseMessageClient.consumePeerResponse 在握手成功且来源与标识匹配后，仅提取 status、message、data，不保留任意扩展字段、不判断业务成功。处理器异常转换成 status=false 的失败回执。数据必须支持结构化克隆，不能包含函数、DOM 或 Vue 响应式代理。

collectData 返回数组，每项为 `{ iframeId, platformType, status, message, data? }`；iframeId 为本批目标原序号，过滤后可能不连续，同类型 iframe 不互相覆盖，日志也使用过滤后的结果。status=false 不导致 collectData 自身抛错：提交标注、保存质检问题负责拦截，暂存不拦截，自定义用途由调用方决定。缺少 status 不被当前便捷方法自动判定失败，但接入方必须遵循明确的回执契约。

## 本地 ScenarioDemo

- 通过 Vite 的 `/src/views/scenario-iframe/ScenarioDemo.html` 访问，不增加生产业务路由；原生 HTML 控件作为调试入口，平台 iframe 保留应用鉴权，不绕过登录。
- 页面占满视口，主体分栏；左侧场景操作、标注表格及代码区，右侧属性 iframe、标签 iframe 和开发说明区。各区域内容独立滚动，窄屏不遮挡操作。
- 顶部提供全局 scenarioType、taskId、itemId、taskMode、itemMode，任务/样本默认 1；输入防抖 300ms 自动刷新、下拉立即刷新。无效参数清理旧面板和弹框，不继续使用过期任务上下文。标签主面板固定 label-panel，属性使用 property-panel。
- sessionStorage 仅缓存主题和连接参数，不缓存标注、对象属性或业务快照。刷新后恢复有效连接参数，初始化四条稳定 mock 标注；缓存损坏时回退默认值，存储不可用时仍支持内存调试。
- 标注列表显示 ID、类型、名称，支持创建、编辑、删除和单选；ID 必填且唯一，编辑时 ID 不变。点击当前项可取消选择；活动变化广播 active，删除同步 delete，避免回发平台造成循环。
- 标签配置为两个标签、每标签两个独立对象，属性默认值在时间/尺寸和备注间区分。标签持有属性状态，属性 iframe 编辑即时回传；提交校验定位首个错误对象。
- 暂存、提交及收集意见按钮仅 collectData 后打印任务/样本、用途和回执；通过/驳回按钮只打印审核参数。按钮不调用真实写入 API，不把输出完成提示作为保存或审核成功。异步期间禁用相关按钮，异常提示后恢复。
- 质检与历史通过独立 qc/qc-history 弹框创建，关闭时调用 qualityDialog.close()、removeIframe 并清空引用；切换全局参数会清理旧弹框。查看详情使用 qc、mode=view、qcId，未知记录展示空状态，查看模式不参与收集。
- 代码区展示正常业务调用与 SDK 的实时 toString() 源码；右下角开发约定按 2.1 出站、2.2 入站、2.3 收集排列，并提供独立通讯类型清单。代码仅显示、不执行；动态示例不能因 SDK 改动保留旧手写流程。
- 主题按钮同步宿主浅/深色背景并调用 setTheme 广播；创建 iframe 通过 URL 初始化主题/语言。Demo LabelPanel 完成配置初始化和消息订阅后发送 LABEL_PANEL_READY，场景 onMessage 收到后同步最新标注；iframe load 不代表异步布局就绪，不在 load 时补发快照。上下文后续变更由 setContext 广播。
- 验收：增删改选、标签切换、属性编辑、收集校验、历史查看与销毁均正常；可信消息可处理及中继，不可信消息丢弃；本地 Demo 无真实业务写入请求。

## 功能目标

标注对象面板收起至工具栏宽度后，对象入口清除 active 状态。收起态点击质检入口先发送展开事件再发送质检打开事件，保证宿主恢复面板宽度。

公共 modal iframe 的 html、body 与应用根节点背景必须透明，只由弹窗组件绘制半透明遮罩，以保持宿主画布和面板可见。此规则仅对 platformType 为 modal 的布局生效，切换布局或卸载时清理。

SDK 在 iframe 插入 DOM 前将 modal 设为透明且不接收指针，加载过程中宿主保持可见。公共弹窗禁用首屏动画，等待 Teleport 与表单挂载并跨过绘制帧后发送可信 `MODAL_READY` 消息，SDK 才显示 iframe；iframe 的 load 事件不触发显示，防止加载文档或应用初始化阶段白屏。

场景通信 SDK 提供固定文件名的 IIFE 和 ES 模块产物，不依赖应用 hash chunk。外部通过普通 `<script src="/sdk/scenario-client.js">` 与 `window.ScenarioSDK.ScenarioMessageClient`，或 ES 命名导出接入；本仓库 Demo 通过 Vite 加载源码 ES 模块，三种方式择一。当前 SDK 入口及其依赖不引用 `process.env.NODE_ENV`、`__ASSET_VERSION__` 等 Node.js 或构建期全局，IIFE 可直接在普通浏览器执行并完成全局入口注册；若后续引入依赖这些全局的模块，需在 SDK 构建配置中补齐对应替换，避免产物在浏览器中报未定义变量。

场景标注 iframe 为外部标注场景提供标签、对象、属性和质检等通用业务面板。通用平台负责业务数据和持久化；场景工作台负责查看器、绘制器、平台 iframe 容器以及跨 iframe 消息中继。

样本批注使用通用平台提供的 `sample-comment` 公共布局。场景工作台通过 SDK 的 `createModalIframe` 创建全屏 `modal` iframe，不再在宿主项目复制弹窗、校验和保存逻辑。公共布局根据路由任务与样本上下文查询样本名称，提交样本级质检意见；取消发送 `SAMPLE_COMMENT_CLOSE`，保存成功发送 `SAMPLE_COMMENT_SAVED`，宿主收到后移除 iframe 并刷新质检历史。提交期间禁止重复保存和关闭，失败时保留草稿并在弹窗内提示。

## 数据职责

2D 属性面板在 quality 模式将 `QcForm` 的紧凑变体作为对象属性面板的内联区域，当前对象完整质检目标随 `PROPERTY_OBJECT_SYNC` 一并同步；属性面板保持宿主可用高度的 100%，属性内容占据剩余高度并独立滚动，批注表单与保存区固定在面板底部，剩余空白由上方属性区吸收；批注表单超出可用高度时内部滚动，保存按钮保持可见。紧凑变体只用于属性面板内联区，独立质检弹窗继续使用默认完整表单。保存按钮先触发表单校验，再由布局直接调用 `scenarioIframeApi.saveQualityIssue`；质检任务 ID 取路由 `taskId`，样本 ID 取路由 `itemId`，样本名称通过 `getTaskInfo(taskId)` 返回的 `samples` 按样本 ID 查找并写入后端实际必填的 `itemName`，对象批注使用宿主在 `ANNOTATIONS_SYNC` 快照传入的已保存标注主键，标签面板通过 `PROPERTY_OBJECT_SYNC.qualityTarget.annotationObjectId` 转发。保存将该主键作为正整数写入 `annotationObjectId`，并携带 `annotationObjectName`。缺少有效主键时保留草稿并提示无法保存。找不到有效样本名称时不得发送缺少 `itemName` 的保存请求。提交期间按钮显示 loading 并阻止重复提交，成功后清空草稿并提示，失败保留草稿和接口错误。不再通过无宿主处理的 `QUALITY_ISSUE_SAVE` 消息，也不打开独立质检批注弹窗。对象模板的批注入口仍可通过 `OPEN_QUALITY_CREATE` 打开既有独立表单，不受属性面板入口调整影响。宿主工具栏的质检入口只切换右侧质检历史列表，右侧历史列表不得被质检表单替换。

属性模板使用 null/undefined 表示没有激活对象，隐藏表单并显示“请创建或者选择一个对象，这里会展示当前对象的属性信息。”。已选对象的空属性对象 `{}` 仍展示表单，允许首次填写；切换对象时清理旧校验错误。

标签面板的 `annotationId` 变化时发送 `annotation-activate`，布局映射为 `ANNOTATION_ACTIVATE`，载荷 `{ annotationId }`。`null` 表示取消激活，Demo 更新或清空行选中，不回发 active，避免循环。状态快照缓存不能代替激活通知。

对象激活变化时同步标注选择：切换到对象默认激活其第一个标注，空对象的 annotationId 为 null；取消对象激活或删除当前对象同时清空 objectId、annotationId，不自动选择其他对象。删除非激活对象保留当前选择，标签切换清空对象时也清空标注选择。

`ScenarioAnnotationsSyncPayload` 按动作约束字段：`sync` 必须提供 `annotations`，`annotation` 可省略；`add/update/delete/active` 必须提供单条 `annotation`，`annotations` 可省略。单条动作基于现有 state 增删改选；只有 `sync` 整体对账列表、清理过期关联和无效激活 ID，保留空对象与属性，不为未关联标注创建对象。

标注同步按 `action` 分发：`add` 去重并为未关联标注分配对象；`update` 只更新完整标注数据，保留对象关系和属性；`delete` 根据全量列表清理失效关联及失效选中标注，保留空对象且不重新分配；`active` 更新选中标注及所属对象、标签，不创建对象。激活未关联标注时清空对象选择，空或无效标注清空标注与对象选择。Demo 行选择发送 `active`。

对象允许不选中：再次点击当前对象发送 `active-change(null)` 取消激活。删除当前对象时清空激活 ID，不自动选择其他对象；删除非激活对象保持原选择，删除最后一个对象后同样保持空选择。对象或对象下的标注被删除时，标签面板通过 `annotation-remove` 通知场景删除对应标注；删除对象一次性发送其全部关联标注 ID。

`ScenarioMessageManager` 不维护或透传 `annotationInfo`、`taskId`。业务消息通过客户端的通用 `onMessage` 分发；需要标注同步的布局通过 `registerMessageHandler` 订阅 `ANNOTATIONS_SYNC`，自行维护状态。`registerCollector` 只负责响应 `COLLECT_DATA`，不用于接收标注同步。布局通过 `useRoute()` 获取任务、样本等业务上下文。

对象模板默认在每个对象的名称和操作按钮下方展开其 `annotations` 列表，逐条展示关联标注 ID；无关联标注时不渲染列表，但保留对象。长 ID 自动换行，列表随对象数据更新，不新增接口或标注操作事件。

LabelPanel 的标注同步业务直接集中在 `syncAnnotationState` 方法中，包含失效关联清理、新标注识别、归属和状态更新，不再拆成对象刷新与对账工具两层。

新对象使用 `src/views/scenario-iframe/utils.ts` 的 `createObjectUuid()` 生成 ID；名称由 `createObjectName(labelName, objects, labelId)` 生成，只统计当前标签下符合 `labelName + 数字` 的对象并取最大数字加一。

`PLATFORM_STATE_SYNC` 是可选业务消息，场景不解析或缓存；通过 onMessage 自定义处理或中继至其他平台。

通用平台是标注数据唯一持久化来源，负责任务相关数据查询、对象属性编辑、质检、保存和提交。场景工作台只维护绘制过程的临时状态，不独立保存业务标注结果。

场景新增、编辑、删除及初始化统一调用 `syncAnnotations` 发送 `ANNOTATIONS_SYNC`，载荷为完整场景标注快照，不再提供单条新增消息。LabelPanel 内部先建立当前标注 ID 集合，遍历展平的 objects 过滤失效标注关联，保留所有对象（包括空对象）和属性，并收集已有关联 ID。未关联的标注按 ID 去重；没有未关联标注则结束，没有激活标签也结束。有激活标签时，将全部未关联标注追加到激活对象；无有效激活对象时创建一个对象，关联这些标注并将 labelKey 设为当前标签 ID。标签切换不重建对象列表，重复全量同步不会重复创建或追加。

## 路由和权限

路由为：

```text
/scenario-iframe/:scenarioType/:taskId/:itemId?layoutId=<layoutId>&taskMode=ANNOTATION&itemMode=1
```

- `scenarioType`：大场景类型，例如 `road`、`health`。
- `taskId`、`itemId`：任务和样本上下文。
- `layoutId`：同一场景的具体布局，例如 2D、3D 或独立质检布局。
- `mode`：当前页面模式。

路由使用隐藏的 `fullscreen` 布局，必须设置 `meta.requiresAuth: true`，不进入菜单、Header、侧栏和面包屑。入口先校验 `scenarioType`、`taskId`、`itemId` 和 `layoutId`；缺少任一参数时不得请求接口或解析布局，整页展示“暂无数据，无法打开面板，缺少必须参数”。

当参数完整但找不到 `scenarioType + layoutId` 对应布局时，展示“未找到对应场景布局，无法打开面板”。

## 场景布局注册与模板编排

布局由前端 TypeScript 注册表维护，而不是后端 JSON。每一个 `scenarioType + layoutId` 对应一个场景布局组件；布局组件负责组合通用模板和处理页面级状态，通用消息管理器由入口统一包裹布局组件。目录结构：

```text
templates/            # 可复用业务模板组件及其懒加载注册表
layouts/
  api.ts                # 汇总现有 src/api，向所有布局提供统一业务调用入口
  health/
    LabelPanel.vue   # 医疗标签面板的模板组合和消息编排
    qc.vue
    QcHistory.vue
    index.ts           # health 下 layoutId 到布局组件的注册
  road/
    Road2D.vue
    index.ts           # road 下 layoutId 到布局组件的注册
  index.ts             # 导出 { [scenarioType]: scenarioLayoutCollection }
messages/
  ScenarioMessageManager.vue # 平台消息生命周期、事件映射与按需注册能力
  base.js              # 场景端和平台端共享的监听生命周期与异步回执基类
```

`templates/index.ts` 使用 `defineAsyncComponent` 显式注册受控模板组件。`layouts/index.ts` 和各场景注册文件同样通过受控的懒加载组件引用完成注册，不使用运行时字符串动态 import。

公共质检历史面板在查询或审核记录加载期间，加载图标应在工具栏下方的可用列表区域水平、垂直居中；普通与 compact 模式、面板高度变化时均保持居中。首次整面板加载沿用统一加载组件，不新增接口或消息。验收覆盖首次加载、搜索刷新和分页等待。

全部布局注册表结构：

```ts
{
  [scenarioType]: {
    [layoutId]: {
      scenarioType,
      layoutId,
      platformType,
      component,
    }
  }
}
```

`index.vue` 根据 `scenarioType + layoutId` 查找并渲染布局组件。布局的分栏、比例、局部样式和模板嵌套由对应 `.vue` 文件表达，未知布局不得渲染。

当前布局的模板组合为：`health/label-panel` 使用标签模板包裹对象模板，并与属性模板并列；`health/qc` 使用质检模板；`health/qc-history` 使用质检历史模板；`road/road-2d` 使用标签、对象和属性模板。布局只能通过 `templates/index.ts` 的受控注册表引入模板。

所有布局调用后端能力统一使用 api.ts 聚合入口，底层请求维护在 src/api/scenario-iframe/config.ts；全量 API 与四种便捷流程见本文 API 分层章节。不恢复旧请求或直接在布局中使用 http。

医疗标签布局通过 `scenarioIframeApi.getLabelConfig(taskId)` 获取配置，读取返回对象的 `labels` 数组，不再调用已移除的 `getScenarioLabelListApi`。

医疗标签面板向 fe-health 发送 `LABEL_CATALOG` 时，仅将 `labelType === "NORMAL"` 的配置映射为 `{ id: labelId, name: labelName }`，保持原顺序；GLOBAL、ACTION_SEGMENT 及缺失或未知类型均不作为画布类型选项。消息结构仍为 `{ labels: [...] }`，无普通标签时发送空数组。完整配置继续供面板标签、属性 schema 和全局属性使用。验收覆盖混合类型、无普通标签和空配置，宿主仅收到普通标签选项。

通用模板只暴露明确的 props 与业务事件，不依赖场景、iframe 或 `postMessage`。Vue 自定义事件不会自动冒泡：嵌套模板必须在其父模板中显式监听后再 `emit` 给上层。例如 `object-form` 发出 `select-object`，嵌套它的 `label-form` 监听并继续发出同名事件，最终由场景布局组件接收。

`platformType` 标识当前 iframe 在场景中的业务身份，例如 `label`、`qc` 或 `qc-history`；它用于创建 `PlatformMessageClient`，不得从模板组件或 URL 临时推断。

`index.vue` 使用 `ScenarioMessageManager` 包裹动态布局组件。管理器封装 `PlatformMessageClient`，通过 scoped slot 提供出站事件监听器和通用通信注册能力，入口用 `v-on`、`v-bind` 绑定到具体布局。`messageProps` 仅提供 `registerMessageHandler`、`registerCollector`，不包含业务状态或路由参数。具体布局和模板按自身业务 `emit` 事件，嵌套模板仍由父组件显式转发。`ScenarioMessageClient` 只属于顶级场景工作台侧；布局和模板不得直接调用任一消息客户端或访问其他 iframe。

插槽参数不自动绑定到布局，必须由上述 `v-bind` 和 `v-on` 显式消费。`messageListeners` 使用原始事件名（如 `state-change`）作为键，不能预先转换为 `onStateChange`，避免 `v-on` 重复添加监听器前缀。

布局注册项维护该布局允许的 `messageEvents` 映射，将布局事件名映射到场景消息 `type`、`target` 与可选回执策略。管理器只为该映射生成监听器，避免把任意事件透传为跨 iframe 通信。入站业务消息由布局按需订阅，收集用途由布局按需注册，主题与语言仍由管理器统一应用。

## iframe 注册与通信身份

场景通过 `ScenarioMessageClient.createIframe(src, options)` 创建平台 iframe。`createModalIframe(src, options)` 复用相同登记与通信流程，并添加覆盖宿主视口的通用弹窗样式。每个 iframe 必须登记业务 `type`，目前支持：

```text
label | object | property | qc | qc-history | modal
```

内置值提供常用身份提示，同时允许自定义非空且无首尾空白的字符串；`scenario`、`platform` 为保留路由目标，不可作为 iframe 身份。自定义身份必须在创建登记和布局的 `platformType` 中保持一致；同名身份仍为组播，不保证实例唯一。来源窗口、origin 和登记身份校验保持不变。验收覆盖自定义定向、平台中继、广播及非法身份拒绝，不新增接口。

创建后写入：

```html
data-scenario-platform="true" data-scenario-platform-type="<type>"</type>
```

场景内部维护已登记 iframe、其窗口和允许的 `targetOrigin`。普通场景消息默认广播给所有已登记平台 iframe；需要定向时以具体 `type` 作为目标。

## 主题和国际化上下文

### 深色面板配色（2026-11-17）

- 功能目标与使用场景：`views/scenario-iframe` 的 dark 主题采用参考图中的深蓝灰背景，统一标注对象、属性、质检及浮层的视觉层级。
- 字段与展示：页面及面板底色为 `#0B1220`，输入控件为 `#0F1726`，普通对象卡片及浮层为 `#111C2D`，选中背景为 `#102340`；控件边框为 `#2A405D`，分隔线为 `#20314A`，正文为 `#DCE6F5`，次要文字和图标为 `#8798B1`。
- 交互与状态：CSS 变量和 Ant Design Vue 令牌同步切换；沿用现有选中、悬浮、禁用和危险操作语义。浅色主题与管理页面不受影响，modal iframe 文档仍保持透明。
- 接口依赖：无新增接口或消息字段，继续通过 URL 初始主题及 `SCENARIO_CONTEXT` 消息切换，不修改持久偏好。
- 验收标准：深色面板、搜索框、普通/选中对象和 body 浮层使用上述颜色；切换浅色及离开场景页恢复既有配色，窄视口布局和业务交互保持不变。Demo 联调按[主题上下文说明](../../../demo/docs/scenario/context.md)验证。

### 上下文初始化与同步

初始上下文通过 URL 的 `theme`、`locale` query 参数传递。`createIframe` 仅为缺失参数补入当前 context，保留显式参数及其他 URL 内容，不在创建或 load 时发送上下文消息。主题由 App 和主题 Store 统一初始化，优先 URL，其次本地偏好，最后默认跟随系统；显式非法或重复主题回退浅色，不写入用户持久偏好。入口 `index.vue` 仅初始化语言，缺失、非法或重复语言回退项目默认值。后续变化通过 `setContext` 消息处理，入口不重复用 URL 覆盖消息更新。

场景维护统一的 `{ theme, locale }` 上下文，其中 `theme` 为 `light` 或 `dark`，`locale` 为语言标识。场景使用 `setContext()`、`setTheme()` 或 `setLocale()` 更新上下文，并通过 `SCENARIO_CONTEXT` 广播给全部已登记平台 iframe；新 iframe 通过 URL 获得初始上下文。

平台 iframe 不读取场景的 DOM、Pinia 或本地主题状态。`PlatformMessageClient` 收到 `SCENARIO_CONTEXT` 后调用 `onContextChange(context)`，由 `ScenarioMessageManager` 统一应用主题 class、组件主题令牌和 i18n locale。

### ScenarioMessageManager 当前实现约束

`ScenarioMessageManager` 收到 `SCENARIO_CONTEXT` 后直接处理运行时全局环境，不再通过 `messageProps.context` 向 layout 透传。管理器会移除根节点已有的 `theme-light`、`theme-dark` class 后应用当前主题，并将 locale 写入全局 `i18n.global.locale`。

主题或语言缺失、非法时分别回退为 `light` 和 `zh-CN`。这次处理只改变当前 iframe 运行时状态，不调用主题 Store 的持久化 action，也不写入 localStorage、Cookie 或其他持久化介质；场景与平台的完整主题/i18n 联动待后续协议完善。

主题 Store 保留 `setThemeMode(mode)` 的用户偏好持久化行为，并额外提供 `setRuntimeThemeMode(mode)` 供 iframe 上下文临时切换。国际化模块提供 `setLocale(locale)` 统一处理运行时语言和非法语言回退。

## 消息协议与安全

布局事件在 `ScenarioMessageManager` 发送前使用已有深拷贝工具生成独立业务数据快照，去除嵌套普通对象、数组中的 Vue 响应式代理，避免 `postMessage` 结构化克隆失败。普通发送和回执请求使用同一处理；消息仍须为可结构化克隆的数据，不允许函数或 DOM 节点。回执请求采用握手确认和业务回执两阶段处理。

开发环境通信日志分两行：第一行显示 `[scenario-iframe] ${sender} postMessage`，消息 type 使用加粗、背景色及圆角标签，targetOrigin 使用同色边框标签；scenario 使用 Ant Design 默认品牌蓝 `#1677ff`，平台身份（包括 label、qc 等）使用默认成功绿 `#52c41a`。第二行输出原始 message 对象。日志样式仅用于控制台，不依赖页面主题或 DOM；生产环境不输出。

所有消息使用：

```ts
{
  channel: "scenario-annotation",
  protocolVersion: "1.0",
  source: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  target: "scenario" | "platform" | "label" | "object" | "property" | "qc" | "qc-history",
  type: string,
  receiptId?: string,
  handshakeId?: string,
  payload?: unknown
}
```

`source` 和 `target` 是业务消息路由字段，不用 origin 表示业务身份：

- `source: "scenario"`：顶级场景工作台发出的消息。
- `target: "platform"`：广播给所有已登记平台 iframe。
- `source/target: "label" | "object" | ...`：具体平台 iframe 的业务身份和定向目标。
- `target: "scenario"`：交由顶级场景处理。

`event.source` 和 `event.origin` 仍必须校验，用于确认消息来自已登记 iframe 或顶级场景窗口；即使所有应用部署在同域，也不能把 origin 当作业务角色标识。浏览器 `postMessage` 必须使用明确 `targetOrigin`，不得使用 `*`。Token、Cookie 和密码不得写入 URL 或消息 payload。

## 场景中继与平台间通信

平台 iframe 不直接访问其他 iframe 的 `contentWindow`。平台 A 向平台 B 发送消息时：

1. A 通过 `PlatformMessageClient.postToPlatform(target, type, payload)` 发给顶级场景。
2. 消息携带 `source: "<A-type>"` 与 `target: "<B-type>"`。
3. 场景验证 `event.source`、`event.origin` 及消息 `source` 是否等于已登记 iframe 的 type。
4. 场景只向目标 type 的已登记 iframe 转发，并排除发送者避免回环。

平台发往 `target: "scenario"` 的 `ANNOTATION_REMOVE` 和 `ANNOTATION_ACTIVATE` 由场景调用对应绘制器回调处理。

## 异步回执

`ScenarioMessageClient` 初始化支持 `options.onMessage(message)`：可信且目标为场景的业务消息在内置处理后交给该回调，包括自定义消息类型。握手、已消费回执和转发至其他平台的中继消息不进入回调；不可信来源消息不得触发回调。

客户端在构造函数中注册消息监听，不再提供 `init()`；创建实例即可通信。`destroy()` 移除监听并清理等待任务，销毁后需要重新创建实例。

`post(type, payload, options)` 是底层统一发送方法：

- 未提供 `receiptId` 时为单向消息，返回 `undefined`。
- 提供 `receiptId` 时通过 `MessageReceiptManager` 创建 Promise。

`request(type, payload, options)` 自动生成 `<type>-<random>` 格式的 `receiptId` 和握手标识。接收方必须立即返回 `RECEIPT_HANDSHAKE`，载荷包含 `handshakeId`、`receiptId`、`accepted` 和可选 `reason`；只有 `accepted: true` 才进入业务回执等待。握手默认超时 200ms（不建议低于 100ms），业务回执默认超时 5 分钟，均可由请求选项覆盖。需要回执的请求应在 iframe `load` 且接收方完成 `PlatformMessageClient` 构造 后发送。

回执管理器按 `receiptId` 累计响应，收齐握手成功目标的业务回执后才 resolve。广播请求中拒绝或握手超时的目标不阻塞其他目标；没有任何目标握手成功时 reject。广播请求 resolve 为响应数组，单目标请求 resolve 为单个 payload。握手超时、业务回执超时、客户端销毁、目标移除或没有匹配目标时必须 reject，迟到和重复消息必须忽略。

`ScenarioMessageClient` 和 `PlatformMessageClient` 继承 `BaseMessageClient`。基类统一维护浏览器消息监听生命周期、握手、两阶段超时、回执等待、回执消费和销毁清理；子类只实现不同的消息发送目标、接收来源安全校验和业务消息分发。两端必须使用兼容的握手协议版本，避免旧客户端不回复握手导致新客户端超时。

## 数据收集与保存提交

回执与握手遵循上文按需收集协议，接口参数与执行顺序遵循 SDK 持久化流程。真实标注收集 data 为 `{ GLOBAL?, SEGMENT?, FRAME?, clearDeletes? }`，质检 data 为单条 issue；校验失败、数据结构异常、保存或提交错误均不能显示整体成功。SDK 合并各回执的 `FRAME`，并在存在全局标签时附上 `GLOBAL`。

## 状态、接口与验收

### 标签面板统一状态

- 医疗保存后为回填新增框 ID 重新查询时，全局标签属性及后端 ID 可以更新，但不得覆盖宿主已同步的普通对象。公共面板收到过全量标注后，外部对象更新须结合缓存快照和当前帧重建列表，再校验选择并同步属性面板；普通对象及当前选中框仍存在时保持选择。
- 尚未收到宿主快照时继续使用外部对象初始化。明确收到 `ANNOTATIONS_SYNC { action: "sync", annotations: [] }` 时清除普通对象；外部全局条目为空不等于清空画布快照。不新增接口或消息字段。
- 验收：新增框保存后的查询返回时，有/无全局标签均保持对象数量及框关联；全局属性和 ID 更新；当前帧过滤和属性面板选择不变；明确空快照可清空普通对象，后续外部刷新不恢复旧对象。

`LabelPanel` 维护本地状态，仅在收到相应用途的收集请求时返回快照，不深度监听并发送完整状态。

健康场景的 `label-panel` 在本地维护标注业务状态。按需收集 `annotation-draft` 与 `annotation-submit` 时返回同一份保存数据：

```ts
{
  FRAME?: Array<{ frameId: number; objects: unknown[] }>,
  GLOBAL?: Array<{
    id?: number,
    name: string,
    labelId: number,
    labelAttributes: Record<string, unknown>,
  }>,
}
```

`FRAME` 是宿主最近一次全量同步的帧快照。`GLOBAL` 来自底部全局标签的当前属性；已有查询结果保留 `id`，尚未保存的条目省略 `id`。没有全局标签时不带该字段。属性编辑只更新这份草稿，不替换面板对象，避免清掉画布同步进来的普通对象。

模板组件发出业务事件，label-panel 在本地处理；布局通过 registerCollector 注册按需收集及校验，不自动发送 PLATFORM_STATE_SYNC。

属性展示与布局状态通过明确 props 传递。Demo 使用本地标签配置及属性模板；其他业务布局的新 API 加载与适配由对应负责人完成，不继续依赖旧 getScenarioLabelListApi。

页面必须处理加载中、空数据、参数无效、布局不存在、配置加载失败、通信来源不可信、协议不兼容、收集超时、校验失败、保存失败、提交失败和权限失效。无有效上下文时不得保存或提交。

所有后端请求托管在 `src/api/`，页面、模板和消息客户端不得直接使用 Axios 或 `http`。至少验收：参数/布局空状态正确、布局可按需懒加载并渲染、消息可广播和定向中继、未登记窗口消息被丢弃、多 iframe 回执不会提前完成、保存不强制校验、提交会阻止校验失败数据。

暂存不拦截未完成标注；提交先校验再保存并提交。保存质检问题与最终审核为独立业务操作，执行顺序和返回值以上文 SDK 持久化流程为准。

### 质检最终审核

reviewSample 用 reviewResult 明确通过或驳回，成功返回 true，失败抛出。Demo 审核按钮仅在已加载的 quality 模式可用，共享忙状态防止重复点击，只打印参数，不改变真实任务状态。

### 接入示例完整性

Demo 和接入通讯文档必须完整展示 ScenarioMessageClient 的全部构造选项：log、context.theme、context.locale、onAnnotationsRemove、onAnnotationActive、onMessage。说明各字段默认值、回调参数、触发时机及业务适配职责，不把业务处理函数当作 SDK 内置方法。Demo 注释必须列出 Vite 源码导入、发布版 ES 模块导入和 IIFE script 引入方式，明确三者择一；普通浏览器示例不得直接执行 process.env 表达式，构建项目建议 log: process.env.NODE_ENV === "development"。示例应说明监听生命周期、同源部署、数据收集与纯 API 的区别、错误处理及 Demo 参数输出不代表持久化成功。静态说明修改通过格式化与 HTML 内脚本语法检查验收，不额外添加源码字符串单元测试。

### 场景任务上下文与参数覆盖

默认上下文、单次覆盖和纯 API 参数见上文审核参数与任务上下文。Demo 自动加载有效全局参数后同步 client.params，不使用尚未加载或无效的表单值；审核必须显式传 input。

```js
// 以下为不同业务操作示例，按需选择，不应连续执行相互冲突的审核决定。
try {
  await client.saveAnnotations({ itemId: "another-item" });
  // 提交时 SDK 会重新按 annotation-submit 收集一次，保存后再提交。
  await client.submitAnnotations();
} catch (error) {
  console.error(error);
}

// 质检上下文中的 taskId 必须是质检任务 ID。
try {
  const success = await client.saveQualityIssue({ taskId: "quality-task" });
  console.log(success);
  await client.reviewSample({ reviewResult: "APPROVED" });
  // 驳回示例（与通过二选一，不自动保存意见）：
  // await client.reviewSample({
  //   reviewResult: "REJECTED",
  // }, { itemId: "another-item" });
} catch (error) {
  console.error(error);
}
```

### Demo 与真实业务接入的边界

SDK 已接入真实请求；ScenarioDemo.html 的按钮仍只 collectData 和 console.log（审核只打印参数），不调用写入便捷方法或 client.api，不把参数输出提示当作持久化成功。

代码区方式一展示正常调用与异常处理；方式二分别使用 `ScenarioMessageClient.prototype.saveAnnotations.toString()`、`submitAnnotations.toString()`、`saveQualityIssue.toString()`、`reviewSample.toString()` 展示当前实现，不维护第二份流程。源码中的 this 指客户端实例；保留完整方法，不用 slice(1, -1) 截断。发布压缩构建展示的也是压缩后的源码。

Demo 默认标签、属性与质检模板位于 layouts/demo/templates，属性可显式切换到公共 templates；mock 来自 layouts/demo/mock.ts 与 formDebugMock.ts。DemoLabel、DemoLabelAttribute 维护在 layouts/demo/types.ts，不依赖已删除的旧 API 类型。原两个标签各有两个独立对象及属性，另增加一个全类型调试标签及对象，宿主共提供五条稳定标注。标签暂存/提交和质检收集已改用 status/message/data；提交仍定位首个错误对象，质检意见必填，查看模式不参与收集。

Demo 返回的标签状态和 `{ annotationId, opinion }` 仍是本地交互模型，不是可直接提交到新后端的对象结构；按钮不执行真实写入，也不伪造字段映射。实际业务布局需提供 { GLOBAL?, SEGMENT?, FRAME? } 或单条质检 issue。其他业务布局、公共模板的接口迁移由对应负责人处理。

验收覆盖标签与对象展示、属性即时同步、意见校验与历史回显、回执过滤、标注保存/提交顺序、质检失败中断、审核参数及失败透传、API 实例覆写隔离。静态说明与代码提示通过 Prettier 和 HTML 脚本语法检查，不新增源码字符串测试；类型检查应显式使用 `yarn vue-tsc --noEmit -p tsconfig.app.json`，不能仅以根引用配置的空检查作为应用通过依据。

### 质检历史接入

标注级历史先发送 ANNOTATION_ACTIVATE 定位，再发 OPEN_QUALITY_VIEW { qcId, annotationId? }；样本级仅发 OPEN_QUALITY_VIEW，宿主清空激活、不跳帧。onMessage 打开 layoutId=qc、mode=view、qcId 的弹框。onAnnotationActive 首参用于定位，第二参保留完整 payload；不将其兼作打开弹框的事件。

## Demo 独立模板与稳定模拟数据

回执按 status/message/data 契约消费，未握手者不进入汇总；collectData 不自行拒绝 status=false，业务便捷流程依各自规则处理，详见上文按需收集协议。

收集用途 purpose 为调用方与平台自行约定的字符串，不设业务用途白名单。annotation-draft、annotation-submit、quality-submit 仅是 SDK 便捷业务方法使用的预定义约定；collectData 与 registerCollector 均支持自定义用途，未注册的平台仍按不参与处理。

### templates 与 layouts 的职责边界

Demo QcPanel 显式声明 ScenarioLayoutMessageProps 通信属性契约，接收 registerCollector、registerMessageHandler，避免通信能力被当作普通 DOM 属性继承。管理器不下发 annotationInfo、taskId；模板不接收这些通信能力。

templates 是可复用展示层，只负责功能展示、表单校验和数据收集，通过表单模型与业务事件交互；不得读取路由、加载业务初始数据、调用业务接口或注册 iframe 通信收集器。layouts 是具体业务层，负责解析上下文、加载初始数据（Demo 使用稳定 mock）、调用业务 API，以及通过通信管理器提供的能力注册和注销 iframe 消息与收集请求。

### 2D iframe 布局外壳

- 新工作台默认复用 `layouts/common` 的卡片式面板外壳（标题栏、内容区）。右侧 48px 工具栏由宿主渲染。2D 与医疗工作台已按此接入；`road`、`demo` 保持原展示，不强制迁移。
- `2d/property-panel` 直接组合 `layouts/common/PropertyPanel.vue`、`PropertyForm` 与 quality 模式下的 `QcForm`；`2d/label-panel` 直接渲染 `layouts/common/LabelPanel.vue`，适配组件分别放在 `layouts/2d/LabelPanel.ts` 与 `layouts/2d/PropertyPanel.ts`。标签面板通过真实标签配置和标注查询接口注入标签、对象、属性 schema、质检目标和固定标签标记；属性面板等待标签面板通过消息同步当前对象，不再提供静态初始值。`layouts/2d/index.ts` 只保留布局注册。公共面板负责标题栏、搜索/筛选工具区、底部固定分组、选择状态和模板编排；搜索通过 LabelForm 可选的 `expandedKeys` 覆盖展示分组，未传入时保留公共 templates 的默认行为。
- `layouts/common/LabelPanel.vue` 使用 `ScenarioLabelPanelLabel` 与 `ScenarioLabelPanelObject` 作为 layout 数据契约：对象通过 `schema` 携带属性字段，标签通过 `pinned` 标记底部固定分组；传入公共模板前依靠 TypeScript 结构兼容收窄为模板目录定义的最小展示模型。公共面板自行聚合对象数量、维护选择、处理标签/对象显隐与对象质检目标，并负责 iframe 通信，不感知 2D 接口协议。新工作台直接传入业务数据和 `registerMessageHandler`，外部对象更新按新数组传入，公共面板维护本地副本，避免直接修改调用方数据。选择状态、属性快照、显隐和质检消息编排集中在 `layouts/common/composables/useLabelPanelState.ts`，外壳只保留宽度收起、搜索、路由模式判断和工具栏事件。
- `qc`、`qc-history` 放在 `layouts/common`，分别组合 `QcForm`、`QcHistory`。质检面板默认使用卡片外壳；既有 `health`、`road` 场景继续使用无外壳模板展示，避免改变存量工作台。
- 标题栏关闭按钮发出 `close` 布局事件；搜索输入即时过滤当前加载的数据，忽略首尾空格及英文大小写，清空恢复完整列表。标注面板按对象名称匹配普通对象及全局标签条目，只展示命中分组并临时展开，保留原始序号、分组总数、折叠状态、当前选择和属性上下文，不修改画布显隐或保存数据。质检历史按批注内容、对象/样本名称及审核人匹配，先过滤再按原规则分组，点击仍传递原始记录；普通 items 模式搜索当前已加载列表，受控分页模式仅搜索当前页，不新增服务端搜索请求或改变分页总数。无命中显示国际化空状态，数据刷新后按当前关键词重新过滤。筛选按钮继续发出 `filter`，不在本轮新增高级筛选规则。右侧场景工具栏由宿主渲染，公共面板不再发出 `expand`、`quality-open`、`label-open` 等面板切换事件。未被场景注册表映射的事件不得自动跨 iframe 发送。
- 2D 标签面板复用宿主已加载数据；质检布局使用现有 `scenarioIframeApi` 加载质检记录并保存质检问题，不新增重复 HTTP 封装。帧、资源、画布几何、标注保存、样本提交、心跳及最终审核仍由宿主工作台负责。
- 2D 宿主使用场景编码 `2d` 创建 iframe；SDK 在构造时已注册消息监听，宿主不得再调用旧版 `init()`。
- 验收：`2d/property-panel`、`2d/label-panel`、`2d/qc`、`2d/qc-history` 均能从受控注册表解析，既有工作台注册保持不变；浅色/深色主题下容器、边框和文字可读；各区域独立滚动且布局占满各自 iframe 视口。

2D 标签面板统一复用宿主已加载的标签配置与样本级全局属性，不再自行调用 `getLabelConfig`、`queryAnnotations`，不保留旧宿主兼容开关。普通画布对象仍由宿主通过 `ANNOTATIONS_SYNC` 下发；公共面板读取其中的 `labelId`、`labelName`、`labelAttributes`，保留原有 `attributes` 载荷处理。标签属性在 2D 适配层转换为动态表单 schema，公共面板保持原实现。

面板注册监听后发送 `LABEL_PANEL_INITIALIZE`，载荷为 `{ taskId, itemId, userId }`。账号 ID 读取路由已初始化的用户 store，仅供宿主隔离本地偏好；身份不可用时传 `null`。宿主定向向 `label` 发送 `LABEL_PANEL_DATA`，载荷为 `{ taskId, itemId, labelConfig, GLOBAL }`。配置与全局属性复用宿主本轮真实查询结果，空数组有效；缺失或格式错误时展示初始化失败，不回退查询。等待超过 10 秒时显示失败，迟到的有效数据仍可恢复。只接受与当前任务、样本匹配的消息，同一上下文仅初始化一次，避免覆盖未保存全局属性。切换样本先清空面板再握手；初始化前忽略画布同步，完成后沿用 `LABEL_PANEL_READY` 通知宿主补发最新快照。road、health、demo、公共面板、SDK 和登录鉴权保持不变。

初始化失败必须区分“未收到工作台初始化数据”与“初始化数据格式不正确”，并提示刷新工作台；格式异常时仅在开发日志中记录具体不符的字段路径，不记录完整业务载荷。

标签属性的 `sortOrder` 允许为 `null`，表示未配置顺序；初始化校验不得因此拒绝接口成功数据。展示时空值按 0 排序，同序属性保留接口顺序。

验收：图像工作台首屏只由宿主请求一次标签配置和标注结果；全局标签为空、已有全局属性、快速切换样本、重载 iframe、属性编辑后连续画布同步均正确；独立打开 2D 标签面板无宿主时显示初始化失败，其他场景沿用原链路。

标签配置统一读取 `labels`：NORMAL 为普通标签，GLOBAL 为底部固定的全局标签，ACTION_SEGMENT 供操作片段使用，不混入 2D 普通分组。全局结果从查询返回的 GLOBAL 数组按 labelId 回显；新增省略结果 ID，已有结果保留 ID。公共标签面板只收集 `{ data: { GLOBAL } }`，不附带 FRAME；画布负责 FRAME 分区。场景直接按分区聚合后调用保存接口，不转换旧字段。画布对象的 ANNOTATIONS_SYNC 只更新普通对象，不删除全局属性草稿。

`scenario-iframe` 与其他业务路由一样需要平台登录态：无论直接访问还是由宿主通过 SDK 以 iframe 内嵌，未登录或会话失效时都跳转平台登录页，不提供同源内嵌等免登录放行；面板业务接口仍按凭证鉴权。

属性面板不再注入静态初始快照。宿主未创建标签 iframe、尚未收到 `PROPERTY_OBJECT_SYNC` 或 `objectId = null` 时，提示用户创建或选择对象，并清空属性表单、质检目标和草稿；已选择对象但其标签属性 schema 为空时，明确提示“当前标签未配置对象属性”，不得继续展示等待宿主发送 schema 的调试文案。收到非空 schema 后展示真实对象属性与当前对象质检目标。属性卡片始终占满宿主分配的可用高度，与标签面板等高；不再通过 `PROPERTY_PANEL_RESIZE` 按内容高度缩短 iframe。属性内容超出可用高度时仅属性内容区滚动；批注与保存同属一个内容区块，不利用剩余高度将按钮推到面板底部。

面板卡片及标题栏宽度为 308px（不含右侧 48px 工具栏，完整右栏为 356px），内容必须在可用宽度内完整布局，不通过横向滚动或裁切隐藏操作。标签 iframe 只渲染 308px 标注对象卡片，不再渲染右侧工具栏；宿主负责在卡片外提供 48px 场景工具栏，并为完整右栏分配 356px。属性面板不设置最小宽度，不得反向撑开或挤占宿主页面；宿主仅在激活对象时以固定 328px 宽的浮层展开，切换标签或取消激活后收起。

右栏收起、展开及标注对象/质检历史切换全部由宿主管理；iframe 不监听自身宽度，不渲染收起入口，也不发送 `LABEL_PANEL_EXPAND`、`LABEL_PANEL_OPEN` 或 `QUALITY_PANEL_OPEN`。

非 compact 标注对象面板的外层容器和内部内容面板均须占满宿主分配高度（`height: 100%`），不得随对象数量缩短。普通对象区域占据剩余高度并独立滚动，全局标签固定在面板底部；加载完成、空列表和少量对象时同样保持满高。compact 模式继续由业务布局控制高度，不受此规则影响。

2D 标签面板按 UI 稿使用紧凑对象列表：两个面板标题字号为 16px，标签分组标题字号为 14px；标签标题展示色点、名称和括号数量，右侧使用 Ant Design Vue 的显隐与折叠图标，眼睛与折叠箭头统一为 15px。对象行展示圆形序号、对象名、10px 字号和 16px 行高的来源标记，并在显隐图标前始终展示属性编辑图标，不展示质检批注、重命名及下级标注 ID；标注模式在显隐图标后展示删除图标，质检和查看模式不显示删除入口。全局标签条目不展示对象级质检批注及删除图标。来源标记依据宿主对象 `sourceType` 展示，`MODEL` 为蓝色“AI”，`HUMAN` 为绿色“人工”，字段缺失或值无效时不猜测来源。宿主同步的普通对象按各自标签独立生成“标签名+递增数字”的展示名称，同一标签从 1 开始且不直接展示标注 ID。对象行仍以其首个标注 ID 驱动画布定位，隐藏展示层级不改变对象与标注的既有关系。点击删除图标后不弹出二次确认，先通过 `ANNOTATION_REMOVE` 通知宿主移除对象关联的全部标注，再发送 `ANNOTATIONS_SAVE_REQUEST`；宿主必须使用删除后的完整画布快照调用 1.6 标注保存接口，不能只改运行时状态。删除当前对象同时清空属性面板，删除其他对象保留当前选择。标注对象搜索输入宽 242px、高 36px；筛选按钮为 36px 正方形，两者间距 8px。

公共标签、质检表单和质检历史面板均不渲染场景工具栏，各工作台宿主必须自行提供入口并控制 iframe 显隐；不再使用 `panelRail` 兼容参数。

标签分组允许多个同时展开（`LabelForm` 的 `multiple`），首次只展开当前标签，用户后续可同时展开多个分组；每个分组只渲染自己名下的对象，展开或收起只改变本地折叠状态，不改变业务选中的标签与对象。标签标题与对象列表之间不显示 Collapse 默认分隔线。普通标签的组显隐状态由其子对象实时汇总：存在可见对象时点击组眼睛隐藏全部对象，全部对象隐藏后图标切换为隐藏态，再次点击恢复全部对象。底部固定标签（2D 为“全局标签”）默认收起并固定在面板底部，公共面板支持多个 `pinned` 分组各自展开；标题只展示名称和折叠箭头，不展示普通标签使用的色点，字号必须显式使用字体工具类，不能继承 `html` 的 100px rem 基准。固定标签以相同行样式列出（序号 + 名称，不展示来源与显隐图标），列表左右内边距统一为 12px，与上方普通对象卡片边框、序号和名称对齐；行高、圆角、边框、字体与选中态共用普通对象样式；收起时若当前选中项属于该分组，同步清空对象选择、标注选择并向场景发送空 `annotation-activate`，避免属性面板残留不可见的选择。

2D 面板标题栏关闭按钮使用 32px 正方形点击区和 Ant Design Vue 关闭图标，图标在按钮内水平、垂直居中。属性区域保留滚动能力但隐藏原生滚动条。属性面板底部内联批注区、保存按钮及分隔线仅在 `mode=quality` 时显示并固定，普通标注模式不预留底部高度。内联批注区按 UI 稿使用紧凑样式：标题为“对象批注”，依次展示“批注内容”多行输入和“批注类型”单选，类型使用普通单选按钮且默认“必须修改”；不展示目标摘要、填写说明、性质标签和字数统计。批注区使用 24px 左右内边距，保存区使用 16px 左右内边距，保存按钮文案为“保存”，按钮上方使用主题分隔线，保存区贴近面板底部。

点击标签对象、对象下的框或固定标签条目只更新当前选择，并发送 `PROPERTY_OBJECT_SYNC` 让已经打开的属性面板换成该对象的属性，但不发送 `PROPERTY_PANEL_OPEN`。普通对象向宿主发送 `ANNOTATION_ACTIVATE` 定位其首个标注；再次点击当前条目取消激活。每个对象行（含底部固定标签）在显隐图标前始终展示编辑图标，未选中时也显示。点击编辑图标后选中该对象：当前高亮框属于该对象时保留，否则定位到该对象的第一个画布框；随后发送 `PROPERTY_OBJECT_SYNC`（`objectId` 为条目 ID，`schema` 直接取对象模型携带的属性字段），再发送 `PROPERTY_PANEL_OPEN`。一个对象有多个框时，编辑图标在对象行上，不在每个框上。全局标签没有画布标注 ID，编辑时不伪造标注关联。不保留“选中对象即打开属性面板”的兼容分支；2D 与医疗共用该公共状态。road 后续直接接编辑事件，不再从选中动作打开属性。

公共标签面板通过 `loading` prop 复用 `ScenarioPanelLoading`，各工作台只提供业务加载状态，不重复实现加载布局。公共标签面板在业务加载结束后发出 `label-ready`（入站处理器已在 setup 内注册完成），2D 布局把它映射为 `LABEL_PANEL_READY`（target 为 scenario），场景收到后重发 `ANNOTATIONS_SYNC({ action: "sync" })`。iframe 的 `load` 早于 Vue 挂载与消息监听，宿主不得把它当作首次快照的就绪时机，否则首帧标注会丢失；不得为提前结束加载态而改变原通信时序。

多帧工作台可额外发送 `ACTIVE_FRAMEID_SYNC`（target 为 label），载荷只有 `{ frameId }`。`frameId` 为安全整数或非空字符串。公共面板保留最近一次 `ANNOTATIONS_SYNC` 的全量 `annotations`，只展示 `annotation.frameId` 与当前帧相同的普通对象；底部全局标签不参与过滤。两条消息谁先到都保留，之后的全量同步沿用已收到的帧号。标注没有 `frameId` 时不猜测归属，不进入当前帧列表。当前选中框被帧过滤掉时只清除面板高亮，不发送 `annotation-activate`，避免把查看器拉回其他帧。从未收到 `ACTIVE_FRAMEID_SYNC` 时仍用全量标注建表，2D 等单帧场景不用发送该消息，也不改原有同步。无效帧号被忽略，不清除已经生效的帧。

场景向标签面板发送 `ANNOTATIONS_SYNC` 且 `action=active` 时，标签面板按 `annotation.annotationId` 反查关联对象，同步标签分组、对象高亮和当前框。不回传 `ANNOTATION_ACTIVATE`，避免宿主重复跳转或改写续写对象。发送 `PROPERTY_OBJECT_SYNC` 更新已打开的属性面板，不发送 `PROPERTY_PANEL_OPEN`。找不到关联对象时不猜测归属，也不展开属性浮层。2D 属性表单内 RADIO 与 MULTI_SELECTION 均使用三等分列布局，清除 Ant Design 默认相邻间距，保证同序号选项纵向对齐。

两个 2D iframe 通过消息管理器协作：标签面板在切换选中对象、点击编辑图标和收到 `PROPERTY_PANEL_READY` 时发送 `PROPERTY_OBJECT_SYNC`（含 `objectId`、`schema`、`values`、`qualityTarget`），属性面板据此渲染属性和内联质检表单；属性编辑后发送 `PROPERTY_VALUES_CHANGE`（含 `objectId` 与本次变化字段），标签面板按对象 ID 合并到本地可写副本。合并完成后标签面板必须向宿主发送 `ANNOTATION_ATTRIBUTES_CHANGE`，载荷包含 `objectId`、关联的 `annotationIds` 与完整 `labelAttributes`；宿主据此更新其几何对象保存快照，确保后续保存请求携带最新属性。对象激活同时向宿主发送 `ANNOTATION_ACTIVATE` 定位标注；对象删除后发送 `ANNOTATIONS_SAVE_REQUEST` 请求宿主持久化删除后的完整标注快照；属性面板的内联批注由布局直接调用质检问题保存接口，不经过宿主消息。

质检模式（`mode=quality`）和查看模式（`mode=view`）下，对象与全局标签的属性值只读：所有属性控件禁用，布局同时拒绝字段变更回调，不更新本地属性值或发送 `PROPERTY_VALUES_CHANGE`。只读限制仅作用于属性区，质检模式仍可填写批注、选择批注类型和保存。标注模式继续按原规则编辑属性；宿主同步快照和切换对象仍正常回显。验收时覆盖文本、数字、单选、多选、下拉等控件不可编辑，质检批注可保存，切换对象可查看对应属性，以及返回标注模式后恢复编辑。此变更复用既有消息和接口，不新增 API 或 mock。

两个 iframe 的标题栏关闭按钮通过 `messageEvents` 定向发送：属性面板 `close` → `PROPERTY_PANEL_CLOSE`（场景），标签面板 `close` → `LABEL_PANEL_CLOSE`（场景）。宿主收到后只调整自身布局（收起属性面板，或把标签整栏收到 48px 工具栏），不销毁 iframe；面板的显隐由宿主决定，布局不自行卸载。属性面板关闭前还发送 `property-clear` → `PROPERTY_PANEL_CLEAR`（标签），标签面板据此清空对象选择，避免列表残留高亮。再次展开属性需点击该对象的编辑图标。

2D 质检历史 iframe 由宿主在用户点击质检任务列表图标后创建；挂载后使用 `scenarioIframeApi.getQualityRecords(taskId, { pageNo: 1, pageSize: 100, itemId })` 读取真实提交记录。接口当前直接返回扁平问题列表，每项包含 `itemId`、`itemName`、`trackId`、`annotationObjectId`、`annotationObjectName`、`issueLevel`、`description`、`createdAt` 和创建人，不再按 `samples[].issues[]` 解析。展示层按审核人合并为审核卡片：同一审核人的全部记录放在同一张卡片中，卡片头只展示审核人；时间不再放在卡片头，而由每条记录使用统一日期工具格式化为 `YYYY-MM-DD HH:mm:ss` 单独展示，避免同一审核人的多条记录共用首次审核时间而失真。审核人缺失的记录按记录 ID 单独成卡，不并入同一张无审核人卡片。卡片内存在对象信息时展示对象名称，否则展示“样本”，并显示意见等级和描述，记录行 hover 时使用浅灰底色。初始化标注工作台时不得预创建该 iframe 或提前调用历史接口。接口失败时展示请求错误并保持空列表，不回退静态历史。

公共标注对象面板与审核批注（质检历史）面板的标题栏均按内容确定高度，上下及左侧内边距为 12px，右侧为 4px，底部保留 1px 分隔线。关闭按钮使用 Ant Design Vue `CloseCircleOutlined` 和 `font-lg` 字号，图标在 32px × 32px 点击区内居中。点击区在标题栏内垂直居中，距标题栏右边缘 4px。

2D 质检历史与标注对象共用右侧 308px iframe 区域，外侧 48px 工具栏由宿主渲染。宿主按工具栏操作创建并切换 `label`、`qc` iframe，不销毁隐藏 iframe；历史列表关闭时发送 `LABEL_PANEL_CLOSE`，宿主收起整个右栏。对象属性面板底部保存按钮只提交当前内联批注，不切换右栏、不打开独立弹窗。

2D 标注对象面板的右上、右下为直角，与宿主右侧工具栏贴合；左侧保持原圆角。浅色、深色主题一致。样式仅作用于 `2d/label-panel`，不增加接口或消息依赖。

质检历史 iframe 被复用时不会重新挂载，因此每次重新显示都必须重读记录，不能沿用首次加载结果：宿主工具栏切换到已创建的 `qc` iframe 时发送 `QUALITY_HISTORY_REFRESH`（目标 `qc`）要求重读记录。`/scenario-iframe/` 在 Vue 启动前先由入口 HTML 展示居中静态 Spinner，Vue 挂载后公共质检历史面板通过 `loading` prop 复用 `ScenarioPanelLoading`，各工作台只维护自身业务 loading，不重复实现加载布局、文案或 `Suspense` fallback。首次请求结束后再展示历史内容或空状态。刷新失败时清空列表并提示接口错误，不回退旧数据或静态数据。

2D 质检历史标题栏在质检模式（`mode=quality`）展示“样本批注”入口，入口按 UI 稿紧邻标题右侧，使用主题蓝实心主按钮和白色文字；关闭按钮保持在标题栏最右侧。入口只由 2D 适配层传入 `showSampleComment` 开启，`health`、`road` 等复用公共历史面板的工作台不展示。点击入口时面板发出 `sample-comment`，由 `layouts/2d/index.ts` 映射为 `SAMPLE_COMMENT_OPEN`（`target: scenario`）通知宿主。宿主通过 SDK 创建全屏 modal iframe 并加载 `sample-comment` 公共布局；公共布局完成表单校验和样本级问题保存，取消与保存结果通过场景消息回传。保存成功后宿主发送 `QUALITY_HISTORY_REFRESH`（`target: qc`）刷新列表；宿主未实现该消息时入口点击不影响已有质检历史展示。

2D 质检批注暂时改用 dynamicform 表单版 `templates/QcForm.vue`，外壳仍在 `layouts/common/QualityPanel.vue`，负责标题、工具栏切换、目标解析、草稿状态和 `quality-submit` 收集；URL 与宿主目标解析统一维护在 `layouts/common/qualityContext.ts`，模板目录只保留表单模型、校验和展示格式，不读取路由、mock 或通信。目标优先读取 `qualityTarget` 初始化参数，未传对象目标时使用样本目标；无有效目标时展示未就绪并拒绝收集。原批注列表、搜索筛选和 mock 数据暂不启用，列表形态后续单独评估。

Demo QcPanel 根据 mode、qcId 查找历史、处理记录不存在状态，并持有完整 form，负责初始化及覆写已有审核意见。QcForm 使用 `v-model:form` 接收和更新 `{ annotationId: string, opinion: string }`，组件内部同样以 form 模型绑定字段，不再通过 initialData 复制一份独立状态，也不使用 defineExpose 暴露 collectData。只读状态单独传入。

每次用户编辑字段，QcForm 先发出 `update:form` 更新完整模型，再发出 `change(form, changes)`：第一个参数为更新后的完整表单快照，第二个参数为本次变动字段对象，例如 `{ opinion: "新的审核意见" }`。无论父级是否监听，均须发出 change；清空值和校验未通过的输入同样通知。更新使用新对象，不直接修改 props 的嵌套字段；历史初始化、父级覆写和只读状态切换不重复发出编辑 change，避免反馈循环。

QcForm 仍负责必填意见等表单校验；layout 负责协调提交校验、格式化收集参数和通信，不把实时 change 自动上传。编辑模式注册 quality-submit，查看模式不参与收集，卸载时注销。切换历史由 layout 替换 form，并重置校验状态。数据获取以父级持有的 form ref 为准；`<script setup>` 在不使用 defineExpose 时不保证父级组件 ref 可以读取内部 form，不将这种访问作为组件契约。

验收：模板不依赖路由、mock 或通信类型；父级覆写正确回显；每次编辑的完整 form 与变化对象一致，父级数据不会被原地修改；只读及缺失记录状态正常，校验失败阻止提交。该模型契约替代此前 initialData 与公开 collectData 方法的设计。模板导出纯表单校验函数供布局收集时复用，布局通过 validationRequested 控制提交校验提示，不通过组件 ref 获取数据。质检历史模板通过 items 接收记录，仅发出 select，mock 数据由 QcHistoryPanel 提供。

Demo 的标签、对象、属性、质检、质检历史默认从 layouts/demo/templates 显式注册加载，作为稳定对照。属性面板可按下述调试开关显式切换至公共 PropertyForm，其他 Demo 模板保持独立。保留统一鉴权和通信管理器；Demo 业务不调用真实标签、标注或质检 API。标签配置由 demo/mock.ts 提供，每次加载可重现，非持久化 mock 不冒充后端保存。

宿主 Demo 初始化标注 demo-annotation-1，名称“示例标注”，支持原有增删改选与全量同步。质检表单包含可选标注 ID、必填审核意见；无标注 ID 代表样本级意见，注册 quality-submit 收集与校验，只输出数据不请求接口。mode=view 时只读，qcId 从两条固定历史数据中查找并回显；未知 qcId 展示空状态。

质检历史展示两条可选记录：一条关联 demo-annotation-1，一条无 annotationId 的样本记录。标注记录发送 ANNOTATION_ACTIVATE 定位，同时发送 OPEN_QUALITY_VIEW 打开带 qcId 的查看弹框；样本记录仅发送 OPEN_QUALITY_VIEW，由宿主清空激活、不跳帧并打开同一查看弹框。事件经管理器转发，不在模板直接构造客户端。关闭、切换时清理 iframe；样本记录也必须可打开查看。

验收：demo 独立模板自身无公共模板导入、无业务 API 请求；初始标注可见且自动同步；质检表单可输入与收集，查看模式只读；两条历史均可选中查看，样本记录不会触发跳帧；静态 mock 在刷新后稳定恢复。

Demo 原两个示例标签各有两个稳定对象，每个对象绑定独立标注 ID（demo-annotation-1 至 demo-annotation-4）。标签一表单为时间（HH:mm:ss）、备注，标签二为尺寸（非负数字）、备注。第一阶段调试入口另外增加第三标签与 demo-annotation-5，详见下节。对象默认属性可编辑，标签切换保持对象和属性数据；初次自动选中第一个对象。所有 mock 每次加载独立生成，不调用真实接口。

Demo 参数布局：scenarioType、taskId、itemId、mode 为整个场景的全局参数，常驻页面顶部；平台 iframe 区只保留 layoutId、生成 URL 和加载按钮。保持原字段 ID、缓存和点击加载才生效的规则；跨区 layoutId 仍通过 form=connection 关联全局表单，变更时更新预览与缓存。全局区允许窄屏换行且不遮挡主体。

Demo 右侧主 iframe 固定 layoutId=label-panel、通信身份 label，移除布局选择及其缓存、校验、事件处理。全局参数仍在顶部配置；质检／历史独立弹框分别使用 qc／qc-history，不影响右侧布局。旧缓存的 layout-id 字段忽略，生成 URL 始终覆盖为 label-panel。

Demo 自动刷新：删除平台 URL 预览和加载按钮。顶部全局参数变更后自动同步 params；输入防抖 300ms 刷新主 iframe，下拉框立即刷新。参数为空时立即清理旧主面板及弹框，提示填写任务、样本，禁止使用旧参数打开质检。有效刷新关闭旧质检／历史窗口；新弹框始终从当前全局参数构建地址，只追加自身 layoutId、查看 mode 与 qcId。缓存恢复后自动加载，无缓存也按当前有效参数初始化。

## Demo 独立属性面板

普通 PROPERTY_OBJECT_SYNC 仅在激活 objectId 变化时发送；属性值、字段配置或同对象标注激活变化不触发反向快照，避免用户输入回传后被重新回填。PROPERTY_PANEL_READY 的显式就绪补发及提交校验失败时的 showErrors 通知仍保留。

### 第一阶段属性调试入口

详细方案见 [第一阶段开发计划](../../../docs/requirements/scenario-iframe/phase-one-development-plan.md)，公共模板独立需求见 [templates/requirements.md](./templates/requirements.md)。本次只建设七类表单调试基座，其他第一阶段功能后续开发。

### 第一阶段标签与对象调试入口（2026-10-22）

平台 iframe 标题旁分别提供标签组件与对象组件选择器，默认原 demo，支持四种 demo/templates 组合。初始 URL 使用 labelForm/objectForm，运行中通过 LABEL_FORM_SWITCH/OBJECT_FORM_SWITCH（scenario → label，载荷 `{ form: "demo" | "templates" }`）切换；不重建 iframe、不重载对象集合，属性值和选择保留。布局就绪时补发两个选择器的最新值，处理加载期间切换。原 `layouts/demo/templates` 文件保持不变。

`LabelForm` 通过默认作用域插槽传递 label，由 layout 筛选对象并组合 `ObjectForm`。公共样式放在 templates；道路等工作台定制组件及编排放在 `layouts/road` 等对应目录。公共组件不依赖 Demo、路由、请求或工作台 store。

公共对象模板保留选择/取消、可选显隐与可选直接删除，按 UI 稿移除编辑及下级标注明细。标签层展示本标签对象数量并支持批量显隐，不提供标签级删除入口。隐藏当前对象清空对象和标注选择，显示不强制选中；隐藏对象不可激活标注。

新增 Demo 业务消息 ANNOTATION_VISIBILITY（label → scenario，`{ annotationIds, visible }`）；通过既有 messageEvents/onMessage 扩展处理，不改变 SDK 的内置消息。宿主更新对应标注的 visible 并回传 update，原始几何与属性保持。Demo 用标注表格的“可见性”展示显隐结果，隐藏项仍可管理但不可选中；未来 pc-tool 在 road 适配相应绘制器命令。此 visible 为演示运行态，不作为已确认的后端保存字段。

验收：四种组件组合可用，属性和对象选择不因切换丢失；对象及标签批量显隐覆盖所有关联标注；对象行无编辑、删除及标注明细入口。关联标签、合并对象在 Demo 中未接通，不复制无效按钮；跨帧分组、trackId 编辑/复制、标签批量属性编辑记录为后续 road/属性表单需求，本轮不宣称旧工作台全部能力已经迁移。

属性 iframe 标题旁增加原生选择器，默认“原 demo”，可切换“templates”。现有 demo PropertyForm 文件和默认渲染不改；初始 URL 追加 propertyForm 查询参数，后续通过 PROPERTY_FORM_SWITCH 消息在同一属性 iframe 内切换，保留在途字段消息和两个面板的业务状态。地址区展示可复现当前选择的入口 URL。属性窗口加载完成后补发当前选择，覆盖加载期间切换；无有效任务上下文时不创建 iframe。切换监听在页面离开时清理。

mock 新增第三个全类型调试标签、demo-object-5 与 demo-annotation-5，原两标签四对象保持原值。独立工厂同时提供 schema、初始 values 和宿主标注；涵盖旧 dynamic-form 的 RADIO、MULTI_SELECTION、DROPDOWN、TEXT、NUMBER、DATE、BOOLEAN，并含只读、可空及父值条件字段。所有主类型初始可见，必填初始值合法。数值 0、布尔 false、数组与日期时间不转成字符串。原 demo 的兼容展示将多选 JSON、日期时间设为只读，完整七控件编辑在 templates 模式完成。

PROPERTY_OBJECT_SYNC 可选增加 schema；模板只消费 schema 与值，不读取 mock。提交时标签面板对带 schema 的对象复用旧纯校验器，否则继续原 demo 校验；不增加属性收集器。新模板在 annotation 模式可编辑，quality/view 只读，主题由 layout 从场景主题显式传入。默认值直接写入 mock 对象 form，避免仅显示默认值但收集缺失。

验收：旧/新组件均能加载；新标签七类型可调试；切换组件不丢输入/选择；修改、清空、0/false 和数组按 objectId 回写；提交定位非法对象并显示错误；仅 label 参与标注收集；原 demo 文件无改动。mock 只用于 demo，不发送真实 API。session 仅保留连接与主题，刷新即可获得完整五条初始标注；整页刷新仍重置属性，组件切换保留当前属性。

Demo label-panel 拆为标签对象面板与 property-panel，后者作为 property 身份的独立 iframe 显示在标签面板左侧，使用同一全局任务参数。仅 Demo 布局拆分，其他业务布局不变。标签持有对象属性数据，切换对象或收到 PROPERTY_PANEL_READY 后发送 PROPERTY_OBJECT_SYNC（objectId、attributes、values）；属性面板根据配置绘制并回显，编辑发送 PROPERTY_VALUES_CHANGE（objectId、values），标签按对象 ID 合并，不能按当前选中对象盲写。无对象时发送空选择并清空表单。消息经场景中继，场景不缓存业务 state。

管理器提供 registerMessageHandler 注册业务监听、卸载注销，保持已有 layout 事件映射发送机制。属性面板就绪请求当前对象，标签挂载和选中变化均发送当前快照，覆盖双方加载顺序。标签提交校验保留全部对象，和属性表单共用字段校验函数；遇到错误切换到错误对象并通知属性面板显示错误。属性面板不独立收集，避免重复数据；label 收集结果包含所有已回传属性。Demo 同时创建两个主 iframe，刷新参数、销毁时统一清理。

### Demo iframe 地址展示

属性、标签、质检及质检历史面板的头部展示当前 iframe 的完整 URL（含查询参数）。地址只读、允许选择复制，长地址换行；重新加载及切换质检布局时同步更新，清理旧 iframe 后清空地址。不增加接口请求。验收时检查全局参数和 qcId、mode 等参数与 iframe.src 一致。

### Demo 质检弹窗关闭操作

质检与质检历史共用弹窗底部操作栏，关闭按钮固定在右下角，正文独立占据剩余空间；顶部继续展示 iframe URL。关闭行为及质检意见收集行为保持一致。

属性表单每次字段值变化立即发送 PROPERTY_VALUES_CHANGE，无防抖、不等待失焦或保存；清空值或校验未通过的编辑值也同步给标签面板，由提交收集统一校验。

Demo 任务 ID 和样本 ID 默认均为 1，便于直接体验 mock；恢复缓存时空 ID 回退为 1，用户仍可修改全局参数。

Demo 初始化代码示例的 onMessage 必须包含 OPEN_QUALITY_VIEW：读取 qcId，以 layoutId=qc、mode=view 打开质检查看弹窗；保留已有业务消息处理，复用同一客户端。

### Demo 质检操作与代码联动

场景激活广播按已登记 iframe 分别投递，属性和标签两个目标产生两条发送日志属于正常广播。标签布局必须消费挂载时已存在的标注快照，激活动作可使用载荷中的完整标注列表定位；场景下发导致的选中变化不得回发 ANNOTATION_ACTIVATE，用户在标签面板主动选择或取消时仍通知场景。

暂存、提交、保存质检问题和审核的代码区均展示 try/catch 调用方式，方法二直接展示对应 SDK 方法的完整 toString()；自定义流程使用 status/message 处理校验，不复制旧参数包装或回执数组作为请求入参。

打开质检、质检历史弹窗时展示创建 iframe 和显示弹窗的代码；弹窗内收集意见展示 saveQualityIssue 调用及对应 toString() 源码，按钮本身仍仅 collectData 加 console。关闭操作展示关闭弹窗和销毁 iframe；选择历史消息展示发送 OPEN_QUALITY_VIEW 及初始化 onMessage 处理代码。程序触发的业务操作也须更新示例，不仅依赖按钮点击。

### Demo 面板内部代码占位

所有现有代码示例区（场景代码、开发说明、质检内部代码）右上角提供全屏/还原按钮，使用 position: fixed 铺满视口，再次点击恢复原布局，保留原内容与滚动位置。全屏区域使用当前主题背景并可独立滚动，不调用浏览器原生全屏 API；同一时间只展开一个区域，Escape 优先退出代码全屏，关闭质检弹窗时清理其代码全屏状态。

右侧共用说明区头部使用原生 radio 组切换“开发约定”和“已注册通讯类型”，默认开发约定，每次只展示对应内容并独立滚动。此区域不提供复制按钮；场景及质检代码区的复制功能保持不变。

“开发约定”内追加“已注册通信 type”清单，覆盖 scenario、platform、base 已知内置消息及 Demo messageEvents 业务消息，标明方向、用途及关键 payload。区分 SDK 内置类型与业务约定，不把 API 方法名或 collectData 的 purpose 当作消息 type；post/postToPlatform 支持业务自定义 type。

属性和标签 iframe 共用右侧布局，两者下方提供开发说明区，内容可独立滚动，展示模板/UI 边界、layout 业务编排、messageEvents 与 emit、registerMessageHandler、registerCollector 的注册注销、表单模型及校验、回执业务判断等约定。该区不随场景业务操作切换，不恢复单独的属性、标签或历史代码区；常驻 iframe 保留可用高度。

属性、标签及质检历史 iframe 下方不再提供代码示例模块或复制按钮。仅保留场景主代码区和质检弹窗内部代码区；打开质检历史时隐藏质检内部代码区，打开质检及历史详情查看时恢复。场景主代码区仍保留这些功能的业务接入示例及联动。

### 质检弹窗代码展示位置调整

场景代码区打开质检时只展示创建 iframe 和打开弹窗代码；每次打开质检弹窗，其内部代码区默认重置为关闭弹窗示例。收集质检意见及关闭操作的示例仅更新弹窗内部代码区，不覆盖场景代码区；内部代码区启用复制。收集示例展示正常业务调用及方法源码，明确按钮实际仅收集和打印。

关闭质检弹窗时直接调用 `qualityDialog.close()`，随后移除对应 iframe 并清空引用；示例与 Demo 实现均不依赖 `close` 事件监听。Escape 关闭沿用同一清理流程。

打开质检及质检历史的代码示例使用完整 URL 模板字符串，以 `${scenarioType}`、`${taskId}`、`${itemId}` 标明业务参数替换位置，直接写出 layoutId、mode、theme、locale 查询参数，不使用 map、join 拆分路径。任务和样本来自 scenarioMessageClient.params，theme、locale 来自 scenarioMessageClient.context。示例不包含 Demo 表单 DOM 读取、mock 场景替换等演示专用逻辑。

## 开发说明与消息清单

右下角约定依次为 2.1 出站通信（messageEvents + emit）、2.2 入站注册、2.3 收集注册；与 SDK 业务流程保持一致。

### 2.2 入站通信：接收 panel 注册自定义消息

其他 frame 注册并发送自定义事件后，目标 panel 也必须通过 props.registerMessageHandler 注册处理 message 的事件；发送端的 messageEvents 配置不会自动建立接收逻辑。

```ts
import { onBeforeUnmount } from "vue";

/** 标签面板决定当前对象与字段；无对象时清空，避免沿用上个对象的输入。 */
const unregister = props.registerMessageHandler?.((message) => {
  // 按 message.source 和 message.type 筛选，再处理 message.payload。
});
onBeforeUnmount(() => unregister?.());
```

卸载时注销，切换订阅时先清理旧处理器。接收场景状态引起的选中变化不能重复回发激活消息。

通讯类型清单区分 SDK 内置 ANNOTATIONS_SYNC、SCENARIO_CONTEXT、COLLECT_DATA、ANNOTATION_ACTIVATE、ANNOTATION_REMOVE、RECEIPT_HANDSHAKE、RECEIPT_RESULT，与 Demo 注册的 PROPERTY_PANEL_READY、PROPERTY_OBJECT_SYNC、PROPERTY_VALUES_CHANGE、OPEN_QUALITY_VIEW。`ACTIVE_FRAMEID_SYNC` 是公共标签面板接受的可选自定义消息，只携带当前 `frameId`，不进入 SDK 内置方法。PLATFORM_STATE_SYNC 为可选自定义消息，SDK 不缓存；API 方法名和 purpose 不属于消息 type。

## 标注查询删除覆盖过滤（2026-11-03）

- 保存接口 `saveScenarioIframeAnnotationsApi` 的入参对象同样支持 `clearDeletes?: boolean`，默认 false；请求体始终携带解析后的布尔值，由后端处理。前端不据此修改 FRAME 或 GLOBAL，显式 false 原样发送。

- 查询接口 `queryScenarioIframeAnnotationsApi` 的第三个参数支持 `clearDeletes?: boolean`，默认 true；请求体始终携带解析后的布尔值，便于浏览器查看，过滤仍由前端执行，后端无需处理。
- 开启时逐帧移除 source 为 HUMAN 且 reviewAction 为 DELETE 的删除记录，并移除同帧内 id 被其 originObjectId 指向的 MODEL 记录。不存在目标或 originObjectId 为 null 时仍移除删除记录，不影响其他对象。
- HUMAN MODIFY 记录保留，同时隐藏同帧内 originObjectId 指向的 MODEL 记录；关联为空或找不到目标时不影响其他对象，关闭 clearDeletes 时人工与模型结果均原样保留。
- 关闭时保留原始结果；过滤不修改原响应对象，保留帧顺序、空帧、其他对象顺序及全局标签属性。不新增接口或 mock，沿用现有加载与异常处理。
- 医疗结果格式化保留查询里的数字 `frameId`、`id`、`labelId`。安全整数不转成字符串；纯数字字符串收回数字。超出安全整数时拒绝绘制。`itemId` 仍用字符串，以便和路由参数比较。
- 验收覆盖默认过滤、显式关闭、跨帧隔离、重复或缺失目标及请求携带 clearDeletes 的实际布尔值。

### 样本批注弹窗外观（2026-11-17）

`sample-comment` 公共布局按参考图使用 480px 宽弹窗、56px 标题栏、16px 正文左右间距及 64px 底部操作栏；外框与分隔线为 1px，圆角 6px。标题 16px/600，字段、正文与按钮 14px，正文输入框初始高 82px。暗色下标题与页脚背景 #0b1220、正文 #0f1726、输入框 #111c2d，边框沿用场景令牌，文字分别使用 #dce6f5 与 #b7c4d7，保存及选中单选为 #2f6ff6。取消/保存按钮 72×34px、间距 16px，关闭使用 18×18px 空心圆叉图标，点击区域保持 32×32px。保留红色星号必填标识、字段错误提示及提交中状态；沿用现有回填、接口和消息契约，不新增 mock。验收覆盖深浅主题、窄屏与错误提示。

## 2D 返修审核样本的批注权限

- 对象已有本轮可编辑批注时，按宿主提供的 `qualityTarget.annotationObjectId` 精确匹配问题并回填，保存更新原问题 ID。前端画布 ID 不作为已保存框的匹配依据；归档批注沿用只读规则。
- 2D 宿主在当前会话成功审核后点击「编辑」时，可为当前样本传 `reviewCommentEdit=1`。仅当任务为质检、`itemMode=1` 且当前样本查询成功时，此状态允许显示样本和对象批注入口，包括返修审核样本。已有审核结果、归档记录及后端保存校验保持原行为。

- 功能目标：质检模式下按 `/task-items/{taskId}` 的 `samples` 匹配当前 `itemId`；未进入批注编辑态时，`itemStatus=REWORK_REVIEW` 隐藏批注入口和对象批注区并阻止保存。`UNREVIEWED`、`REVIEWED` 沿用既有权限，不改审核业务状态。
- 使用与展示：首次进入及切样本均重算当前样本权限；任务数据在当前 iframe 内复用，切任务重新读取。状态加载中、请求失败或找不到样本时不允许新增批注；失败显示接口错误。其他场景与标注模式维持原行为。
- 交互：宿主驳回接口成功后发送 `SAMPLE_STATUS_CHANGE`，载荷 `{ taskId, itemId, itemStatus: "REWORK_REVIEW" }`；iframe 校验当前任务、样本身份后立即更新权限。已挂载表单不得绕过隐藏状态提交，质检历史仍可查看。
- 接口依赖：使用现有 task-items 查询及消息通道，不新增 API；状态字段为可选，兼容旧响应。
- 验收：未审核样本可批注，返修审核样本入口和表单隐藏；切换回未审核样本恢复入口，本次驳回立即隐藏，迟到的旧任务/样本消息不得影响当前界面。

## 2D 质检历史按当前样本查询

- 功能目标与使用场景：2D 标注、返修和质检工作台打开历史时，只读取当前样本的记录，避免混入同任务其他样本。
- 接口依赖：`getQualityRecords(taskId, { pageNo, pageSize, itemId })` 调用 GET `/quality-tasks/{taskId}/quality-records`，分页和当前样本 `itemId` 放在查询参数中；公共 API 的 `itemId` 可选，省略时保留任务范围查询。
- 交互与状态：从当前 iframe 路由读取 `taskId`、`itemId`；切换样本或收到历史刷新消息后重新查询，加载时清除旧列表；缺少样本 ID 不查询任务全部历史，旧请求不得覆盖新样本。
- 响应与展示：使用 `{ current, history }` 新结构，展示 current.issues 与 history.list 中各审核分组的 issues；current 为 null 和空历史均为合法空态。问题 ID 保留用于原有对象定位，历史按分组 ID 分卡，同名审核人的不同审核批次不得误合并，不再读取顶层 list。
- 卡片结构：正在审核与已归档共用卡头样式，首行展示时间，次行展示审核人。正在审核取 `current.issues` 中最新有效的创建时间，已归档取该批次的 `recordTime`。卡头背景使用 `--dm-card-bg-1`，浅色为浅蓝灰，深色为深灰蓝。卡身按接口顺序展示样本或对象批注，每条第一行左侧为目标名称、右侧为等级，第二行为正文，条目之间有分隔线。批注行不重复展示时间。
- 卡片验收：同一批次的多条批注共用一个卡头，搜索只剩一条时卡头的时间和审核人保持一致。无有效时间显示通用占位；不同批次分别成卡，长正文可换行，点击批注仍返回原问题。
- 验收：首次打开传当前样本 ID，切样本使用新 ID；其他调用方未传样本 ID 时保持原行为，失败沿用现有错误提示。

# 具身智能全局标签面板（2026-11-05）

整段语义面板注册 annotation-draft 和 annotation-submit，均只返回 `{ data: { GLOBAL } }`。未收到初始化时收集失败；面板不直接保存，场景负责合并与持久化，不附带空 FRAME。

新增 `embodied` 场景与 `global-label-panel` 布局，按 `getLabelConfig(taskId, "GLOBAL")` 展示全局标签分组及属性表单。可选 `labelType` 在 API 层本地过滤，缺省保持原有完整配置；不新增后端参数。面板只维护临时编辑值，不查询标注结果、不保存、不提交。详细需求见 [具身智能面板](./layouts/embodied/requirements.md)。

# Demo 与基座文档同步规则

- 本规则适用于每次改动，包括技术改造、新增面板、现有面板调整以及交互、数据收集协议变更。必须同步更新 `demo/docs/scenario` 中受影响的文档和示例；涉及入口或面板目录时同步更新 `demo/docs/scenario/index.md` 及其关联的面板目录、接入说明和 Demo 基座，不得只更新生产面板。这里的 Demo 指 `demo/` 文档站，不是旧 `ScenarioDemo.html`。
- Demo 应能选择并加载新增面板，展示其真实布局与已支持的交互。涉及真实配置接口时明确任务数据依赖，不绕过鉴权、不将打印结果描述为保存成功。
- 收集协议变化时同步暂存、提交示例及返回结构说明；设计验收同时检查 Demo 可访问性、主题切换与收集结果。
- HTML 静态说明和布局变更通过 Prettier 与内嵌脚本语法检查验收，不添加读取源码字符串的单元测试。

## 具身智能 Demo 入口

新增 `embodied/annotation-objects-panel`（label）负责 NORMAL 对象标签、当前片段范围内对象卡片与 FRAME 收集。完整设计、对象/绘图父子关系、时间元信息和消息协议见 [标注对象需求](./layouts/embodied/annotation-objects/requirements.md)，Demo 联调见 `demo/docs/scenario/platform/annotation-objects.md`。

文档入口为 `demo/docs/scenario/index.md`，通过“已支持的面板”选择“具身智能平台 / global-label-panel”查看正式契约。独立站保持隔离演练，不加载真实业务页面或请求；正式面板使用真实任务配置，不创建独立属性面板。

???? object ???? ACTION_SEGMENTS_SYNC ????ACTION_SEGMENT_ID_CHANGE ?????ACTION_SEGMENT_CHANGE ??????????????? object ? property ????????? layouts/embodied/requirements.md?

健康场景对象批注新增或修改成功后，刷新审核历史并发送 `PROPERTY_PANEL_CLOSE` 关闭属性面板；校验或保存失败时保留面板和草稿。

健康场景审核历史由 `layouts/health/QcHistory.vue` 使用 `<script setup lang="ts">` 和模板实现，继续复用公共历史组件，查询和消息契约不变。

审批历史查询统一使用 `getQualityRecords`，查询参数支持 `itemId`、`keyword`、`issueLevel` 和分页，返回 `{ current, history }`；移除独立的 `getQualityReviewRecords`。健康场景及其公共属性面板同步接入；2D 历史面板同步读取 current.issues 和 history.list[].issues，并按审核分组 ID 区分历史卡片；road 的旧扁平列表调用仍需后续适配。

公共属性面板在所有对象身份模式下均与标签面板、审核批注面板使用相同的关闭按钮样式。图标使用 `CloseCircleOutlined` 和 `font-lg` 字号，32×32px 点击区在标题栏内垂直居中，距标题栏右边缘 4px。

## 登录失效（TO_LOGIN）

平台 Axios（http.ts）或 SDK Fetch（http-sdk.ts）收到 HTTP 401 时，嵌入窗口直接向 window.top 发送 TO_LOGIN，顶层本地失效直接调用纯导航。请求始终 reject HTTP 401，包括导航失败或响应体不可读的情况。中间 iframe 不跳转，不通知 parent。

消息契约：{ channel: "scenario-annotation", protocolVersion: "1.0", type: "TO_LOGIN", target: "scenario", source: 平台身份或 "platform" }，无 payload，不传递登录地址或凭据。source 使用发送窗口 data-scenario-platform-type，未设置时使用 platform。

场景页面本身为顶层，TO_LOGIN 由 ScenarioMessageClient.onMessage 沿用现有同源、已登记窗口及 source 身份校验后调用 toLogin。跨源、非后代或身份不匹配的消息被忽略。通知不进入业务 onMessage，也不向其他平台中继，监听随场景实例创建和销毁，不额外注册全局监听器。

纯导航位于 src/router/toLogin.ts，不发送消息，不引入 Router、Vue 或 Pinia。读取顶层 sessionStorage 的 login-platform，2 跳 /admin/login，其他值跳 /login；保留构建 BASE_URL，默认无返回地址，仅显式传参时附加 redirect。已在登录页不重复跳转。IIFE 与 ESM 均支持。

验收：任一业务请求返回 401，确认只有 top 跳转且请求失败；使用场景客户端创建的平台 iframe 验证；未登记窗口应被忽略。验证错误 origin、身份和非后代窗口无效；分别验证管理员、部署 base、IIFE 和 ESM。

实现职责：http.ts 与 http-sdk.ts 统一调用 router/toLogin.ts 导出的 requestLogin，由该方法判断 window.top，嵌入窗口发送 TO_LOGIN，顶层直接调用 router/toLogin；不增加 SDK 登录封装。TO_LOGIN 接收保留在现有场景消息模块，顶层场景实例在 onMessage 内验证并直接调用同一纯导航方法。
