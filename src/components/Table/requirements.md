# Table 通用表格组件需求

## 全局单元格展示规则

- 列表首个业务主标识列（如场景名称）内容加粗，优先使用已有 `font-bold` 工具类；序号、选择框和展开列不作为业务首列。
- 行级文字操作使用 `a-button type="link"`，危险操作保留 `danger`，禁用操作保留 `disabled`。

- 普通字段的最终展示内容为 null、undefined、空字符串或纯空白字符串时，统一展示 `src/constants/format.ts` 的 `DEFAULT_EMPTY_TEXT`；0、false 及已有有效内容保持不变。
- 原生顺序为 customRender、bodyCell 插槽、transformCellText；传入自定义 transformCellText 时完全使用调用方返回值，不再执行默认兜底，不修改原始数据及查询、排序、筛选、Excel 导出数据。
- 默认兜底识别 undefined、null、空白字符串，以及 Antdv 插槽回退包装的纯空值数组；数组含有 VNode 或其他值时保持原样，不递归解析。数字、布尔值和对象保持原样。
- 默认空值处理不判断 dataIndex 或操作列 className；需要空白展示的功能列可返回 VNode 或提供自定义 transformCellText。
- 字段较多时，页面可将备注、描述等辅助列设置 `visible: false`，用户仍可在字段管理中开启；不根据列数、字段名或翻译标题自动隐藏列。默认显隐通过字段管理生效，关闭字段管理时由调用方提供所需列。
- 操作列表头、单元格和按钮组统一左对齐，使用 `table-actions-cell` 与 `table-actions`；固定宽度依据操作内容配置，具体计算遵循 `docs/requirements/styles/table-actions.md`，公共组件保留已有 width。
- 本规则不依赖业务 API，不增加请求或加载状态；覆盖基础空值、自定义转换优先、VNode 原样保留及列类型不影响空值处理的回归测试。

## 工具栏刷新

- 标题区显隐统一由 showHeaderToolbar 计算属性维护：标题未显式关闭、启用导出、提供刷新回调、提供 titleTool 插槽或开启字段管理时显示，保持模板仅绑定计算结果。
- 页面通过 `@filter="handleLoad"` 和 `:onRefresh="handleLoad"` 共用加载函数；组件不调用业务 API。
- 仅传入 onRefresh 回调时显示按钮，回调动态变化同步显隐；按钮位于导出 Excel 与字段管理之间，可独立显示工具栏。
- 使用 large 图标按钮、国际化 Tooltip 和 aria-label，复用 loading（布尔或 SpinProps.spinning）禁用入口。
- 刷新图标使用 Ant Design 图标原生 spin 属性，在 loading 期间旋转，加载结束停止；不替换刷新图标或增加自定义动画。
- 刷新图标外保留独立 span 承接 Ant Design 纯图标按钮的缩放样式，避免 scale 与内层 spin 共用 transform 而产生缩放动画。
- refresh 参数为当前 DmTableQuery 的深拷贝，保留 filters、sorter、pagination，不额外触发 filter；父级修改参数不得污染内部查询。
- 刷新行为不区分 client/service，不维护待刷新状态，也不干预数据更新后的分页规则；是否提供刷新入口及重新加载哪些数据均由调用方决定。
- 父级负责请求、错误处理及 loading；刷新只调用回调，数据更新继续沿用原有处理。
- onRefresh 为可选回调 Prop，接收 DmTableQuery，返回 void 或 Promise<void>；不声明 refresh 事件，不透传回调到 a-table，不读取组件实例。
- 验收覆盖动态显隐、独立工具栏、事件恰好一次、参数隔离、加载禁用及刷新不干预数据更新规则。

## Excel 导出

- 列级 excel.formatter 可返回基础值或 `{ value, style? }`，允许按记录自定义单元格样式，日期仍须提前格式化。

- `exportExcel` 默认为 false；true 使用通用导出，函数使用自定义导出。
- 按钮位于字段管理左侧，使用 large 尺寸及 FileExcelOutlined 图标，保留“导出 Excel”文字；无标题和字段管理时也可独立显示。
- 自定义函数接收三个位置参数：`currentColumns`、`currentTableData`、`query`，支持 Promise。
- 列和数据来源复用 mergedTableProps；自定义回调的 currentColumns 先调用 filterExcelColumns 应用 excel 显隐配置，currentTableData 直接复用 dataSource。默认导出由转换器过滤，避免重复遍历。
- currentTableData 是当前展示的数据（client 当前页，service 当前 dataSource），query 与 filter 事件一致。
- 默认文件名使用 tableTitle，空标题回退“列表导出”，下载后缀为 .xlsx；工作表名同样优先使用标题，移除不允许的字符并限制为 31 字符，空名称回退“列表导出”。
- 导出期间展示 loading 并阻止重复点击；失败提示错误并恢复按钮，不发起业务 API 请求。
- 验收覆盖默认关闭、默认导出、自定义参数、显隐、分页和重复点击。

## 功能目标

提供兼容 Ant Design Vue `a-table` 的平台级表格包装组件，统一查询状态、分页和可选字段管理能力。

平台标题使用 `tableTitle`，保留原生 `title` 属性用于透传 Ant Design Vue 的标题渲染能力。

## 使用场景

- `mode="client"`：前端数据集执行过滤、排序和分页。
- `mode="service"`：组件仅维护查询状态，页面通过 API 获取数据。
- `mode` 默认使用 `client`；client 模式由组件统一执行筛选、排序和分页，service 模式仅抛出查询状态。
- 两种模式统一通过 `filter` 事件对外通知查询变化，payload 使用`filters`、`sort` 和 `paginate`。
- `sorter: true` 按列 `dataIndex` 执行默认排序；传入排序函数时复用调用方比较函数。
- 不再支持 Ant Design Vue 原生查询事件；开发环境传入 `onChange`、`onFilter`、`onSort`、`onPageChange` 或 `onPaginationChange` 时抛出错误。

## 字段与展示

- 组件根容器默认使用完整宽度和高度，铺满调用方提供的可用空间。
- Pagination 和字段管理器默认开启，分别传入 `pagination: false` 或 `columnManager: false` 可关闭。
- 字段管理器使用拖拽调整列顺序；采用原生 HTML5 Drag and Drop，不新增第三方依赖。
- `fixed` 列不可取消展示；恢复默认同时恢复初始显隐和列顺序。
- 未显式关闭 `showHeader` 时，保持 Ant Design Vue 默认展示列标题行。
- 表格数据区默认在剩余高度内滚动，表头固定展示，分页固定在组件底部。
- 横向滚动条位于表体底部、分页上方，不得被分页遮挡或挤出组件容器。
- 表体内容未超过可用高度时不展示纵向滚动条，超出后再按需展示。
- 空数据且非加载状态使用 a-table 原生 `emptyText` 行展示空态，表头和空态保持在同一个表格内部；调用方可通过 `emptyText` Slot 自定义内容，原生 `locale` 不被改写，列头和分页继续展示且保持可交互。
- 显式 `scroll.y` 保持优先；`scroll.x` 默认透传，固定列定宽策略生效时按下文规则计算最小滚动宽度。
- `columns` 兼容 Ant Design Vue 原生列配置。
- 列支持可选导出元数据 `excel: false | { title?, visible?, formatter? }`，分组 children 递归支持相同类型；仅供导出转换读取，不改变 Table 展示行为。导出显隐优先使用 excel.visible，再回退列 visible，缺省为 true。
- 列可使用 `visible` 控制默认显隐，使用 `configurable` 控制字段管理器是否允许修改。
- 过滤类型支持 `text`、`enum`、`number`、`date` 和 `dateRange`。
- 表头过滤图标默认统一使用本地 IconFont 的 `dm-filter`，覆盖上述过滤类型及原生列过滤；继承原生筛选激活配色，清空后取消高亮，兼容深浅主题。显式自定义图标或插槽继续优先，不新增接口依赖。
- 枚举选项由调用方通过 `options` 提供，组件不负责异步加载。

## 交互规则

- 过滤、排序和页大小变化默认回到第一页。
- 非受控分页在 `dataSource` 引用变化时自动回到第一页；显式传入 `pagination.current` 时由调用方管理页码。
- 外部搜索、过滤、排序和分页使用 Ant Design Vue `a-table` 原生能力。
- `setPage` 只修改当前页。
- 所有原生 Table Props、事件和 Slot 必须继续透传。
- 组件新增 `query-change`、`filter-change`、`sort-change`、`page-change` 和 `column-change` 事件。

## 状态处理

- 支持加载、空数据和服务端 total 透传。
- 查询筛选值为 null、undefined 或空数组时表示未选中，不能转换为含空值的数组；对应筛选图标不高亮。清空后保持受控空态，避免恢复旧选项；0、false 等有效值必须保留。
- service 模式不执行前端过滤、排序和分页切片。
- client 模式按过滤、排序、分页切片顺序处理数据。
- 不在组件内调用 API 或 Axios。

## 验收标准

- 原生 `a-table` 调用方无需修改即可迁移到 `Table`。
- 查询状态具有明确 TypeScript 类型。
- 字段显隐规则和分页重置规则可通过单元测试验证。

## 列宽平分

- equalColumnWidth 默认开启，columnMinWidth 默认 120。关闭后保留列上的 width、scroll.x 和 tableLayout，交给 a-table。
- 开启时固定列保持正数或 px 像素宽度；非固定叶子列忽略 width，通过 CSS calc() 平分去掉固定列之后的剩余空间。没有固定列时全表平分，没有非固定列时只保留固定列像素宽。
- 最小宽度为固定列像素和加上非固定列数量乘以 columnMinWidth，再与数值 scroll.x 取较大者。容器较宽时非固定列一起变宽，较窄时横向滚动。平分生效时 tableLayout 为 fixed，并改写非数值 scroll.x。
- 固定叶子列缺少有效像素宽度、columnMinWidth 不是有限正数、显式设置 auto、存在选择列或展开列等辅助列、使用自定义组件时，保留原生行为。
- 分组叶子列继承父级固定设置。字段显隐后按当前可见叶子列重算。不修改导出、查询及原始列配置，不新增接口依赖或 DOM 尺寸监听。
- 验收覆盖原始配置不变、等分剩余宽度、最小宽度滚动、条件回退、字段显隐变化及固定列对齐；纵向滚动条与分组表头仍需在真实浏览器中验证。

## 枚举筛选（2026-11-18）

- enum 默认多选，仅 multiple: false 为单选；统一使用逐行 checkbox，单选选择新项替换旧项，再次点击取消。
- 浮层宽 240px，顶部关键词输入支持清空，按 label 忽略大小写、去除首尾空格后包含匹配；搜索不改变已选项，不提交查询。
- 选项区可滚动，无匹配展示空态，禁用项不可操作；底部左侧重置、右侧确定，操作区有分隔线。
- 重置只清空面板内的筛选草稿；枚举仅清空勾选项、保留搜索关键词，不关闭面板、不提交查询。点击确定后才关闭面板并更新表格；空选择提交空数组，取消筛选高亮。多选 selectedKeys 保持为 [选中值数组]，单选为 [选中值]。
- 验收覆盖默认多选、显式单选、搜索清空保留选择、禁用项、空态、回显、确定与重置；不新增接口依赖。

- 服务端查询参数仍是单个枚举值时，列必须显式设置 `multiple: false`。默认多选的确认值是 `[选中值数组]`，页面若只取外层第一项会得到数组而不是选项值，条件被丢弃，请求不带筛选参数。单选确认值为 `[选中值]`。读取时两种形态都要能取出单个选项值；不因此把单值查询参数改成数组。

## 首次加载筛选候选同步

- 异步角色与分组数据就绪后，字段管理器必须将最新列配置同步到表格；首次进入即可看到角色、所属分组的名称候选，无需重新进入页面或操作字段管理器。
- 不新增接口请求，沿用 Store 整体加载；验收初始空候选、异步加载完成及后续候选更新。
  client 模式枚举筛选：原始字段为数组时，任一元素匹配所选枚举即保留记录；标量字段保持原有严格匹配。数组候选仍由调用方显式提供。
