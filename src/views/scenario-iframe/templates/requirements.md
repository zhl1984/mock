# 场景公共表单模板需求

## 质检批注分组展示（2026-11-12）

深色文字层级：“正在审核...”使用 `#dce6f5`，审核人和批注正文使用 `#b7c4d7`；当前及历史卡片共用规则，已删除正文继续继承弱化色，浅色使用原主题文字色。

外观更新（2026-11-17）：复用公共 `QcHistory` 卡片的所有接入方统一采用 5px 圆角与主题边框；卡片头内边距 12px、行间距 2px，记录内边距 14px 12px、标题正文间距 8px，目标标题 14px、正文行高 22px。等级标签使用 24px 高的透明描边胶囊，必改/建议沿用危险/警告语义色。已删除记录使用弱化文字和独立底色，标签同步灰化，保留完整可读的边框。数据字段、分组、空态及选择/删除事件不变；验收长名称、长批注、已删除目标、浅深主题和当前批注点击行为。

`QcHistory` 在收到审核分组数据时，先画正在审核卡片，再按接口分组画历史卡片。模板不查询接口，也不判断对象是否还在。调用方传入已计算的展示文案、删除状态和能否删除。未传入分组数据时，原来的逐条列表和按审核人合并保持不变，供尚未切换的 2D、道路使用。

## 搜索分组展开（2026-10-30）

LabelForm 增加可选 `expandedKeys` 展示覆盖参数，供调用方在搜索时展开命中分组。传入时只改变展示，不改写原折叠状态或发送标签激活事件；移除后恢复用户原有展开状态。未传入的调用方维持现有单开、多开及画布激活展开行为。搜索匹配仍属于业务 layout，公共模板不读取关键词或过滤对象。

## 目标与职责

第一阶段在本目录完善 LabelForm、ObjectForm、PropertyForm。模板只接收视图模型、展示和编辑数据、执行表单校验并发出事件；路由、请求、对象状态、iframe 通信与收集由 layout 负责。详细实施顺序见 [第一阶段计划](../../../../docs/requirements/scenario-iframe/phase-one-development-plan.md)。

- LabelForm 与 ObjectForm 使用模板目录内定义的最小展示模型；调用方不需要为了渲染模板提供标注关系、属性表单、标签归属或 schema 等 layout 业务字段。
- LabelForm 的展示模型只包含标识、名称、对象数量和可见状态；ObjectForm 的展示模型只包含标识、名称和可见状态。layout 负责把完整业务对象映射为这些结构，并依据事件中的标识读取自己的业务状态。
- 质检目标的数据类型、表单校验和展示格式可留在模板层；URL 参数解析、宿主消息校验和样本目标初始化属于 layout，上述逻辑统一放在 `layouts/common`。

## LabelForm 与 ObjectForm 首轮交互

- `LabelForm` 只负责标签列表、标签激活和展开状态，通过作用域插槽提供当前标签；不直接导入或嵌入 `ObjectForm`。layout 可按工作台需要组合默认对象模板或工作台自定义组件。
- `LabelForm` 的 `prefix` 插槽位于默认标签名称前，参数为当前 `item`；公共 LabelPanel 通过 `label-prefix` 透传。标签色块等工作台专属展示由各 layout 插入，公共模板不决定颜色、形状或缺省色。
- Demo 在平台 iframe 标题处分别切换标签和对象组件：`demo` 使用保留的 `layouts/demo/templates` 组件，`templates` 使用本目录公共组件。两个选择相互独立，切换时不重建 iframe，当前标签、对象、属性和标注选择由 layout 保持。
- `ObjectForm` 只负责对象选择/取消和各工作台显式开启的行内能力，不持有业务对象集合，也不调用 API；模板能力取各工作台的并集，不按某一个工作台的 UI 稿裁剪。
- 对象行公共展示字段只有标识、名称和可见状态；序号、来源标记和标注明细属于平台差异，通过 `prefix`、`suffix` 作用域插槽由各工作台自行渲染，插槽参数使用调用方自己的对象类型，不把平台字段塞进公共模型。
- 标签层对象数量统一显示为 `(x)`，不附加“个对象”等文字；数量仍由 layout 聚合传入。
- Demo 使用公共 ObjectForm 时，由 `layouts/demo/LabelPanel.vue` 的 `suffix` 插槽渲染对象关联的标注名称，关联键直接读取同一份 `state.objects[].annotations`，名称从 `state.annotations` 读取并随场景编辑同步更新；名称缺失时显示真实 ID，悬停提示始终保留 ID。场景 `ANNOTATIONS_SYNC` 新增后按布局的 `allowMultipleAnnotationsPerObject` 策略立即出现在当前对象或当前标签的新对象下；场景删除后移除明细；切换原 Demo / templates 不重建对象关系。明细选择和删除复用布局已有处理函数及通信出口，点击明细不触发对象行的取消选择；quality/view 允许选择但不提供删除，隐藏标注不能激活。此展示属于 Demo 布局，不强制其他工作台显示标注明细，也不为此新增模板监听或通信。
- 行内能力中，显隐、删除、重命名和质检入口默认关闭，由各工作台按自身 UI 稿开启：`visibilityEnabled`、`deleteEnabled`、`renameEnabled`、`qualityCommentEnabled`。2D 开启删除与显隐；road 开启删除、重命名与显隐；health 仅开启显隐。属性编辑图标始终显示在显隐图标之前，不另设开关；点击发出 `property-edit`，由 layout 决定是否打开属性面板。road 受控入口将其转为独立的 `open-object-properties` 意图，普通对象选择仍只发送 `select-object`；旧 2D 入口维持原行为。查看和质检模式仍可点击，以便查看属性。重命名铅笔与属性编辑铅笔是两个入口。
- 重命名草稿（编辑态、Enter 保存、Esc 取消、trim 后空名报错并保留输入）属于纯界面状态，由模板持有；切换选中对象或取消选择时丢弃尚未确认的草稿，不发送 rename，包括对象列表选择和画布回传选择；保存时只发出 `rename: { objectId, label }` 单对象补丁，由 layout 决定是否落库或调接口，模板不回传整张对象列表。
- 删除入口点击后直接发出 `delete: object`，模板不做二次确认，是否确认由各工作台自行编排；删除对象不删除标签配置。
- `ObjectForm` 根节点显式使用平台基础字号工具类，保证组件脱离 Ant Design 容器独立渲染时，原生名称按钮不会继承 `html` 的 rem 基准字号。
- 每个对象有可选 `visible` 展示状态，未提供时按可见处理。模板显隐事件为 `{ objectId, visible }`，由 layout 查找关联标注、更新状态并向场景发送 `{ annotationIds, visible }`；隐藏当前选中标注时同步取消场景激活。单个对象包含多条标注时，只清除已隐藏标注的激活，其他可见标注仍可选择。
- 对象模板的显隐按单个对象工作；标签模板可用 `objectActions` 启用该标签下全部对象的显隐，并由已接通删除链路的工作台使用默认关闭的 `deleteEnabled` 显式开启批量删除。批量删除入口在标签标题操作区展示，空分组禁用、只读状态隐藏，确认后发出 `objects-delete: label`，layout 负责删除对象及其关联标注并保留标签配置。跨帧分组、追踪 ID、批量属性编辑和工作台绘制器命令仍由具体工作台 layout 处理。
- 公共 layout 必须监听标签级和对象级 `visibility-change`，整体替换本地对象集合，并发送关联标注的显隐消息；隐藏当前对象或标注时同步清空选择与属性快照。
- 标签模板默认单开（手风琴），展开项与 `active` 严格一致，并把用户展开的标签同步为 `active-change`；开启 `multiple` 后允许多个标签同时展开，展开/收起只改变本地折叠状态，不再发出 `active-change`，`active` 仅用于补充激活标签的展开项。layout 通过作用域插槽的 `label` 参数各取所需，为每个展开分组渲染自己的对象集合。
- `disabled` 保留给业务只读上下文，仍允许查看、选择和临时显隐；Demo 在 quality/view 向公共模板传入只读标志。显隐能力使用 `visibilityEnabled` 显式启用，尚未接通消息的工作台默认不显示按钮。

验收覆盖两个切换器独立选择与状态保持、对象显隐事件、隐藏选中标注后取消激活、单开与多开两种展开行为，以及公共模板不依赖 Demo 或具体工作台。

## 本次 PropertyForm 调试基座

- BOOLEAN 在 schema 与 attributes 两种模式下统一使用“是 / 否”单选，标题在上、控件换行显示；未填值不默认选择“否”，回传值保持布尔类型，遵循整体 disabled 与字段 readOnly。
- 增加可选 `schema: DynamicFormField[]`，类型直接复用 `src/dynamic-form/types.ts`。
- schema 存在时复用 `DynamicFormPanel`，支持 RADIO、MULTI_SELECTION、DROPDOWN、TEXT、NUMBER、DATE、BOOLEAN、JSON；空 schema 展示空表单，不回退到 attributes。
- schema 和 attributes 的 JSON 字段暂时只读多行展示，不发送编辑补丁；对象和数组格式化展示，字符串原样展示，原始业务值保持不变。
- 未传 schema 时保留现有 attributes 简化渲染和 `validateValues(attributes, values, showErrors?)` 契约。attributes 定义为公共展示模型，不依赖已移除的 API 类型或 demo 类型。
- `values=null` 表示未选择对象；`{}` 表示已选择但尚未填值，仍需显示字段。组件不加载 mock、不应用 schema.value 默认值、不注册通信。
- `change` 仍返回单字段补丁 `{ [fieldId]: value }`，清空值、0、false、数组均保留原类型，不等待失焦或校验通过。
- schema 模式的 `validateValues` 使用当前 schema 与传入值，返回 `{field,message}[]`；showErrors=true 时调用旧渲染器公开的 `validate(): void` 展示错误，不把其返回值当校验结果。
- `disabled` 表示整体只读，优先于字段 readOnly；`theme` 显式传入 light/dark。模板自身不读路由或主题 store。
- 旧渲染器仍按直接父值判断显示、校验全部 schema，且空日期的控件显示不代表已填业务值。本次保持这些旧行为，最终联动和校验规则在后续子阶段确认。

## PC 质检入口补充（2026-10-27，Mock 已实现）

PC 按 [质检接入计划](../../../../docs/requirements/scenario-iframe/pc-tool-quality-integration-plan.md)及 2026-10-28 修订，将对象质检按钮放在 road PropertyPanel，由 road PropertyEntry 校验上下文并发送宿主意图；10-27 将该按钮放入 common PropertyPanel 的方案已替代，原 2D 内联质检不变。PropertyForm 保持纯字段职责，不添加任务、权限、API 或消息。下节 ObjectForm 可选质检入口继续供 Demo/其他调用方使用，不删除或改变默认开关。QcForm/QcHistory 仍为纯模板，公共 Panel 负责业务方法与编排，road 负责独立布局。

本批先以场景已有模型/Mock 验证数据交互，缺口暂借旧质检结构并标注“仅用于现阶段 Mock 调试，非已确认的当前版本接口”；数据源选择和临时字段适配留在 API/Mock 层，不进入模板，不改变 2D 当前调用契约。

本批仅调整公共 Panel、road 入口和 PC 宿主，templates 源码无需修改。common QualityPanel 使用现有 QcForm 校验与只读能力，common QcHistory 使用现有历史卡片模板；保存、分页、详情及定位状态均在 Panel 中管理。开发开关、共享 Mock 存储寿命和实际验证记录见上述专项计划。

2026-10-28 补充：质检 footer 不作为公共模板或 common 固定排版；业务 layout 使用 common QualityPanel 的 `actions` 作用域插槽（`saving/canSave/save`）绘制操作栏，保存仍执行公共方法。此次恢复暂存应保留上游新增的样本批注、刷新与历史按审核人分组，不回退其模板功能。相应兼容和 PC 交互需重新回归，不能沿用上一批通过记录代替本轮验收。

## 第二阶段公共质检

详细方案见[第二阶段开发计划](../../../../docs/requirements/scenario-iframe/phase-two-development-plan.md)。公共模板接入当前 Demo 质检弹窗，正式后端保存仍不在本次范围内。

- 公共 QcForm 参考旧 quality-comment 的内容：质检意见标题及说明、正文、必须修改/建议修改、字数和错误反馈。正文 trim 后必填，最长 1000 字符，默认必须修改。样本级与对象级共用表单，目标由父级提供并只读展示，不手工输入 annotationId。操作使用现有宿主收集按钮，不重复增加保存流程。
- 对象级入口位于公共 ObjectForm 的操作区，发出被点击对象的身份；Demo layout 读取对象信息，通过现有消息链通知宿主打开公共质检弹窗。按钮不影响对象选择，开关独立于编辑 disabled，quality 模式允许评论，view 模式不允许新增。
- 公共 layout 在 quality 模式且启用质检能力时传入 `qualityCommentEnabled`，监听 `quality-comment` 后用完整业务对象和标签生成目标快照，并通过既有 `OPEN_QUALITY_CREATE` 消息交给宿主。
- QcHistory 只负责历史列表的排版与选择：接收调用方预生成的展示模型 `QualityHistoryItem`（原始记录 `record` 加 `createdAtDisplay`、`targetDisplay`、`severityDisplay`、`severityColor`、`objectDeleted`，可选 `targetScopeDisplay`、`groupKey`）。模板不再推导目标名称、时间格式或等级文案，展示内容由各工作台按自身 UI 稿生成，原始字段继续用于定位、筛选和接口交互。
- 分组是可选能力：`groupByReview` 默认关闭，每条记录独立成卡；开启后按 `groupKey` 合并，未提供分组键时退回“时间展示值 + 审核人”。2D 审核批注以审核人为 `groupKey` 开启分组，同一审核人的全部记录合并到一张卡片；health/road 在接入时按自身 UI 稿决定。
- 卡片头未分组时展示时间与“审核人”；开启分组后卡片头只展示“审核人”，时间改由每条记录行单独展示，避免同一卡片内多条记录共用首次审核时间。记录行展示可选范围文案与目标展示值、等级标签、正文、审核时间（分组时）及对象已删除提示；记录之间使用浅色分隔线，hover 或键盘聚焦时使用浅灰底色，支持空列表。`select` 回传完整原始记录，模板不调用接口、不读路由、不自行构造业务数据。
- 草稿和目标由 QcPanel 持有，沿用 quality-submit 与 status/message/data 回执；公共分支补充正文、性质、目标级别和对象信息，校验失败保留输入。查看模式不参与收集，切换选中对象不改变已打开的评论目标。模板不调 API、不读路由、不发送 iframe 消息。
- 保留 `layouts/demo/templates` 原组件和旧 quality-comment；允许修改 Demo 宿主、面板编排及 mock，在当前弹窗与历史中切换公共/原 Demo 效果。Demo 仍只收集打印，不接真实保存、不另建验收宿主。
- 验收覆盖正文边界、性质、对象入口到收集目标一致、多标注对象只形成一条对象意见、样本入口无对象残留、只读不收集、历史展示与现有定位/查看、主题和原对象操作回归。

组件契约：QcForm 接收 `form: { content, severity }`、只读 `target`、`viewOnly`、`validationRequested`，发出 `update:form`；缺少目标显示未就绪空态。QcHistory 接收 `items`，发出 `select` 完整记录。ObjectForm 使用默认关闭的 `qualityCommentEnabled`、`deleteEnabled`、`renameEnabled`，分别发出 `quality-comment: { objectId }`、`delete: object` 与 `rename: { objectId, label }`；删除入口点击后直接发出事件且受 disabled 控制，父级传入 disabled 不会屏蔽独立启用的质检按钮，也不会屏蔽始终显示的 `property-edit`。

## 属性表单状态、接口与验收

父级持有唯一业务 values；模板本地快照只用于连续输入。切换对象/取消选择后清理旧校验状态。无网络请求、无后端持久化，不将 demo schema 当作后端 config 的正式解析规则。

验收覆盖七种真实控件、字段与整体只读、主题透传、0/false/数组/日期时间回显与补丁、空对象、提交错误提示、父级回填不触发编辑事件。原属性调用方式继续可用，原 demo 模板不修改。

## QcForm 2D 接入说明

- 2D 质检批注当前直接复用 dynamicform 表单版的 `QcForm`，保持 `form`、`target`、`viewOnly`、`validationRequested` 契约，不再使用 `items`/`active` 批注列表接口。
- `QcForm` 增加默认关闭的 `compact` 变体，供属性面板内联区使用：只展示“对象批注”标题、批注内容、批注类型和校验错误，类型改为普通单选按钮，正文使用一行起始高度、最多自动扩展至三行；紧凑区域顶部留白 16px、底部及区块间距 12px，字段内部间距 8px；默认模式保持标题、说明、目标摘要、性质标签和字数统计不变。模板仍只负责展示与校验，保存按钮由属性面板外壳持有。
- quality 模式下，属性面板将 `QcForm` 内联在属性内容下方；属性内容独立滚动，批注区和保存按钮固定在底部。目标、草稿、校验、`quality-submit` 收集及保存接口编排由 `layouts/common/PropertyPanel.vue` 负责；模板继续不读取路由、mock、接口或 iframe 通信。
- 批注列表形态暂时冻结，后续如恢复需重新定义列表契约与交互，不在当前表单版中保留兼容分支。
- 质检表单、历史和详情中的操作反馈统一使用 Ant Design `message`：保存、查询、定位和提交校验失败分别使用错误/警告消息，不在面板内容区追加固定 `Alert`；输入框仍保留错误态，空状态和字段说明继续按结构展示。

正在审核卡片存在但批注数组为空时，保留标题和审核人，正文区域左对齐显示弱化文字“暂无”，沿用卡片背景和分隔线，不显示空状态插图。

正在审核的批注整行（含内边距）可点击；标题与正文点击只触发一次选择。删除按钮独立处理并阻止冒泡，不触发批注选择。
