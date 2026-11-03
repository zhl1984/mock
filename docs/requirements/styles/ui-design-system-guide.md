# 管理端 UI 设计与开发规范

> 适用于以表单、表格、统计卡片和图表为主的管理系统。本文是独立实施规范，不依赖其他仓库或配套文件。文中约定的工具类和公共组件需在使用项目中实现。

## 1. 技术与设计原则

- 推荐技术基线：Vue 3 Composition API、TypeScript、Ant Design Vue 4、Less、ECharts 5、vue-i18n。
- 优先复用组件库，公共组件负责行为一致性，主题变量负责视觉一致性，页面仅实现业务编排。
- 同时考虑浅色、深色、窄屏和长内容。颜色表达之外保留文字或图标，状态不能仅靠颜色区分。
- 常见页面结构：页面标题与主操作 → 搜索/筛选 → 统计或内容区 → 列表/图表 → 分页或操作栏。避免重复标题、无意义留白和多层卡片嵌套。
- 新增页面、独立组件先明确目标、展示字段、交互、加载/空态/失败态和验收条件。

## 2. 布局与尺寸

- 主布局统一管理导航、侧栏、面包屑与内容区，业务页不重复实现外壳。
- 主布局业务页面默认内容间距 24px；新建、编辑页沿用这一间距。
- 弹性内容容器使用 flex，滚动子区域设置 min-width: 0、min-height: 0；明确由哪一层滚动，避免页面和表格双重滚动。
- 尺寸、宽高、间距、断点使用 px；仅字号使用 rem。
- 表单和列表区域随父容器收缩，长文本根据职责采用换行、截断加 Tooltip 或内部滚动，不撑破页面。
- 普通内容圆角与组件库令牌一致；二级表单页固定 8px，表单控件固定 6px，标签使用 10px 胶囊圆角。

## 3. 主题与颜色

主题通过两个层面同步：根 html 的 theme-light/theme-dark 类切换 CSS 变量；Ant Design ConfigProvider 切换 defaultAlgorithm/darkAlgorithm。支持 light、dark、system，用户选择可持久化。

| 用途        | 变量              | 浅色基线 | 深色基线 |
| ----------- | ----------------- | -------- | -------- |
| 正文        | --dm-text         | 黑 88%   | 白 85%   |
| 次要正文    | --dm-text-2       | 黑 65%   | 白 65%   |
| 辅助说明    | --dm-text-3       | 黑 45%   | 白 45%   |
| 弱文字/占位 | --dm-text-4       | 黑 25%   | 白 25%   |
| 页面背景    | --dm-bg-layout    | #f5f7fb  | #000     |
| 内容容器    | --dm-bg-container | #fff     | #141414  |
| 浮层        | --dm-bg-elevated  | #fff     | #1f1f1f  |
| 控件边框    | --dm-border       | #d9d9d9  | #424242  |
| 内容分隔    | --dm-border-2     | #f0f0f0  | #303030  |
| 主色        | --dm-primary      | #1677ff  | #1668dc  |
| 成功        | --dm-success      | #52c41a  | #49aa19  |
| 警告        | --dm-warning      | #faad14  | #d89614  |
| 错误        | --dm-error        | #ff4d4f  | #dc4446  |

- 主色、链接分别提供 hover/active；语义色提供背景和边框配套变量。
- disabled、mask、fill、item-hover、item-active、outline 均使用对应语义变量，不临时拼接透明色。
- 卡片提供 5 组索引色，标签提供 6 组索引色；索引本身不代表业务状态，业务层统一建立状态映射。
- 卡片与标签的背景、边框、文字成组使用，保证深浅主题对比度。

## 4. 字体与工具类

字体栈：Inter、系统字体、Segoe UI、Microsoft YaHei、sans-serif；未随项目分发 Inter 字体文件时使用系统回退。

字号类按下表的实际尺寸实现；使用 rem 时根据所在项目根字号换算，例如根字号 16px 时，14px 为 0.875rem。不强制修改已有根字号。

| 类名      | 实际字号             | 常见用途         |
| --------- | -------------------- | ---------------- |
| font-xs   | 12px                 | 辅助说明         |
| font-sm   | 13px                 | 副标题           |
| font-base | 14px                 | 正文、字段 Label |
| font-md   | 16px                 | 区块标题         |
| font-lg   | 18px                 | 弹窗标题         |
| font-xl   | 20px                 | 表格/区域标题    |
| font-xxl  | 24px                 | 统计数字         |
| font-xxxl | 40px                 | 大号统计数字     |
| font-bold | 仅 font-weight: bold | 强调文字         |

间距值集合：0、4、6、8、10、12、16、20、24、32；后缀就是实际像素值。

- 外边距：m-24、m-t-16、m-r-8、m-b-24、m-l-12、m-x-24、m-y-16。
- 内边距：pd-24、pd-t-16、pd-r-8、pd-b-24、pd-l-12、pd-x-24、pd-y-16。
- 元素间距：gap-8、gap-12、gap-16 等。
- Flex：flex、inline-flex、flex-1、flex-column、flex-wrap。
- 组合：flex-center、flex-between、items-center、items-end、justify-center、justify-end、justify-between。
- 尺寸及其他：full、w-full、h-full、hidden、text-center、pointer。
- 注意 items-_、justify-_ 已带 display:flex；flex-1 还会设置 min-width/min-height:0。
- 优先组合现有类；仅为确有跨页面复用价值的需求增加通用类，页面专属样式保留在组件内。

```html
<div class="flex-between gap-16 m-b-24">
  <h2 class="font-xl">列表标题</h2>
  <div class="items-center gap-8">操作区</div>
</div>
```

## 5. 按钮、图标与反馈

- 页面主操作使用 primary，次要操作使用普通按钮；危险操作增加 danger，删除前确认。
- 图标采用 @ant-design/icons-vue；选择与动作一致的图标，并在项目内保持一致。
- 仅图标按钮必须同时提供 Tooltip 和 aria-label，文案一致。
- 表格行内文字操作采用 `a-button type="link"`，危险操作增加 danger；容器 table-actions，间距 8px，单行不换行。
- 表格工具栏的字段管理与 Excel 导出使用 large；导出图标 FileExcelOutlined，保留“导出 Excel”文字。不要因此将所有表单控件放大。
- 异步提交、导出、删除显示 loading，阻止重复点击；失败后恢复可操作状态并给出明确提示。
- 全部用户可见文案走国际化；模板组件通过 AntDesignVueResolver 自动引入，脚本中的 message、Modal 方法及类型仍显式导入。

## 6. 表格规范

- 使用公共表格封装统一查询、分页、字段管理与导出，保留原生 Table 能力。
- 列表首个业务主标识列内容加粗，序号、选择框和展开列不计入业务首列。
- tableTitle 用于平台标题；原生 title 保留原生渲染用途。标题工具栏位于右侧，支持自定义工具插槽。
- 表头固定，表体在剩余空间滚动，分页位于底部；横向滚动条不可被分页覆盖。
- 列明确 dataIndex、稳定 key 和适当 width；操作列设置 className: table-actions-cell，宽度按操作数量确定。
- 表头排序图标紧随标题，非推到单元格最右侧；表头内边距 10px 16px。
- 长内容不撑破列；数字格式在业务展示层处理，原始值继续用于排序、筛选和接口参数。
- 客户端模式依次筛选、排序、分页；服务端模式只维护查询状态，业务层请求数据。
- 统一查询结构为 filters、sorter、pagination；sorter 包含 field、order、columnKey；pagination 包含 current、pageSize。
- 字段管理支持显隐和顺序调整；固定列不可随意取消；恢复默认需恢复显隐和顺序。
- 空数据使用表格内部 emptyText，保留表头与分页。不要用另一块空状态替代表格导致布局跳动。
- Excel 导出默认关闭，开启后位于字段管理左侧。自定义回调接收 currentColumns、currentTableData、query。
- 导出列支持 excel:false 或 excel:{title,visible,formatter}；显隐优先 excel.visible，再回退 visible。formatter 可返回基础值或 {value,style}。
- Excel 样式是 ExcelJS 配置，与 CSS 无关；日期在导出前格式化，不执行 customRender/VNode。

## 7. 表单规范

- 原生 Ant Design 控件，垂直布局：Label → 控件 → 辅助说明/错误。普通业务表单一行最多两列。
- 默认 size=middle，控件高度 32px、圆角 6px；必填项有标识，错误贴近字段。
- 普通弹窗 Label 14px、字重 500；正文 14px，说明 12px；区块标题 16px、字重 600。
- Textarea 默认一行，输入换行后最多自动展开三行，特殊长文本场景单独定义。
- 联动字段明确显隐、禁用和清空规则；不要以禁用控件代替无法解释的业务限制。
- 初始值、展示值、校验规则和提交值分离；保留 0、false、空数组等有效值。
- 只读表单中的输入控件显式 disabled；业务需要可复制时明确复制入口。
- 公共动态表单负责 schema 渲染、字段变化和校验，不直接请求或保存业务数据。

### 表单弹窗

- 使用 form-modal 启用统一外观；Header、Body、Footer 分区，居中展示，最大高度 90vh，Body 内部滚动。
- Header padding:20px 24px 16px；Body padding:24px；Footer padding:12px 24px 16px。
- Header/Footer 使用 1px 弱边框分隔；表单项间距 24px，按钮间距 8px、最小宽度 80px。
- 标题 18px/600，副标题 13px/弱文字；创建、编辑、查看、删除分别使用 PlusOutlined、EditOutlined、EyeOutlined、DeleteOutlined；图标容器 40×40px、圆角 6px、主色图标配主色弱背景。
- Footer 右对齐，取消在左、保存/创建/确认在右；提交按钮 primary。
- 768px 及以下 Body 水平内边距降为 16px，form-grid 收为单列。
- 弹窗宽度按内容确定，普通弹窗优先不超过视口一半；复杂表单可加宽，窄屏保留安全边距并收为单列。

### 二级表单页

- 新增、编辑、查看二级表单页只使用主布局面包屑标识页面，不在正文重复添加页面标题。
- 表单组件统一使用中等尺寸，Ant Design Vue 对应 `size="middle"`；不得使用 large 放大正文表单控件。
- Textarea 初始展示一行，使用 `:auto-size="{ minRows: 1, maxRows: 3 }"` 自动增高，最多展示三行，超出后内部滚动，不限制文本内容只能输入三行。
- 页脚区域所有操作按钮统一使用 `size="large"`，最小宽度为 `90px`；此尺寸规则仅针对页脚按钮，不改变正文表单控件尺寸。

- 根容器 secondary-form-page，背景使用容器色，8px 圆角并裁切溢出。
- 正文 secondary-form-body、底栏 secondary-form-footer，水平 padding 同为 24px，主按钮与正文左边缘对齐。
- 单列 secondary-form-field 最大 400px；双列 secondary-form-field--double 最大 816px（400×2+16），不超过父容器宽度。
- Label 字重为 600，颜色使用 --dm-text，随主题切换。

## 8. 卡片与标签

- 统计卡片突出数字、标签和趋势；数字使用默认界面字体，不单独引入数字字体。
- 卡片可用 dm-card-1…dm-card-5；这些类同时设置背景、边框色、文字色及 1px 实线边框，不负责布局、圆角和内边距。
- 标签可用 dm-tag-1…dm-tag-6；同样只提供配色和边框；Ant Tag 全局圆角 10px。
- 普通表单分组不默认增加背景、边框和圆角，避免卡片套卡片。
- 状态映射在业务层统一配置，不在模板里堆叠颜色判断。

## 9. 图表规范

- 统一使用 Charts 封装，业务传 option、events；父容器必须提供可计算的高度，组件铺满父级。
- 组件按需导入，避免全局 eager 注册把 ECharts 全量包带入初始包。使用 ECharts 官方 API，按包体预算选择全量或按类型加载。
- 配置层次：base → line/bar/pie 类型默认 → 业务覆盖；系列默认分别应用于每条 series，不改写输入或模块级默认配置。
- option 按引用更新，默认 notMerge:true；业务替换整个 option，不依赖原地修改深层字段。
- base：grid 四边 8px、containLabel:true；图例圆点 10×10px、间距 20px、字号 12px；Tooltip 深色半透明底、白字；默认关闭动画。
- 折线：axis Tooltip、点大小 8、线宽 2；默认蓝 #2f66d8。柱图：axis Tooltip、柱宽 28px。
- 坐标轴：隐藏刻度，字号 12px；Y 轴隐藏轴线，分割线虚线。业务根据数据量控制标签密度和数值单位。
- 环形图：半径 60%～80%，中心 50%/50%；Tooltip=item；不显示引导线，中心可显示 24px/600 总量和 12px 说明，中心 formatter 由业务提供。
- ResizeObserver 处理容器变化，尺寸为 0 时跳过；重新可见及 keep-alive 激活后 resize；卸载时解绑事件、断开观察器并 dispose。
- showEmpty 显式控制空态，默认 false；不以空 option 猜测业务状态。加载、错误、无权限由页面编排。
- 图例、轴线和中心文字使用主题令牌，主题变化后重建并整体替换 option；Canvas 不会自行响应 CSS 变量变化。

## 10. 全局样式规范

样式按主题变量、基础重置、组件覆盖、通用工具四层组织，文件名与目录由使用项目决定，不依赖预置文件。

- 加载顺序：组件库基础样式 → 主题变量 → 基础重置 → 组件覆盖 → 工具类。
- 基础重置：全局 border-box；标题和段落 margin:0；输入、按钮继承字体；页面 margin:0；页面背景使用主题变量；最小宽度 320px。
- 按钮覆盖：link 按钮 padding:0，普通按钮保留组件库点击区域。
- 标签覆盖：圆角 10px，背景、边框、文字成组配置。
- 表格覆盖：操作区间距 8px、操作列不换行、排序图标紧随标题、空态在表内显示。
- 弹窗覆盖：居中、最大高度 90vh，正文内部滚动，Header 和 Footer 固定。
- 表单覆盖：实现第 7 节的分区内边距、控件圆角、字段间距和二级页布局。
- 树组件：复选框与节点内容垂直对齐，不增加多余顶部偏移。
- 组件覆盖优先限定在应用或语义容器内，避免影响其他用途的同类组件。

### 样式编写约定

- 专属样式使用 scoped，根节点完整组件名，内部使用稳定短前缀，如 project-panel / pp-header。
- 状态使用同前缀 BEM 修饰符，如 pp-item--active；不要使用无前缀 title、item、box 等通用名。
- Less 使用可直接检索的完整选择器，不用 & 拼接类名。
- 优先令牌和已有工具类；避免重复硬编码，避免扩大 :deep/global 影响范围，尽量不使用 !important。
- 仅 font-size 使用 rem；ECharts option 的 fontSize 使用图表 API 的数字像素值。

## 11. 独立实施要求

1. 先在使用项目中实现主题变量、字号与布局工具类，再使用本文的类名；不假设已有组件或样式。
2. 保留应用原有根字号，按表中的实际尺寸换算字号类，避免影响已有 rem 布局。
3. 主题切换同步更新 CSS 变量、组件库配置和图表 option。
4. 公共 Table、Charts、表单组件的名字只表示职责，由使用项目实现；不依赖其他仓库的可导入模块。
5. 组件自动导入是可选配置，未配置解析器时显式导入；脚本方法与类型按实际配置引入。
6. 公共组件不依赖业务 API、权限、状态枚举；文案和业务状态映射由调用方提供。
7. CSS 变量、:has()、ResizeObserver、IntersectionObserver 按浏览器基线验证并提供必要替代方案。
8. 特定 iframe、编辑器和业务页面的背景仅在局部生效，不加入管理端基础重置。

## 12. 交付验收

- 浅色/深色：正文、禁用态、边框、浮层、标签、图表对比度。
- 布局：窄屏、长标题、长选项、大数字、空列表、单条数据、横向滚动。
- 表单：必填、错误定位、联动清空、只读、重复提交、失败重试、弹窗内部滚动。
- 表格：筛选与排序、页码、列显隐及顺序、空态、操作可访问性、导出。
- 图表：容器变化、Tab 切换、keep-alive、空态、主题切换、销毁与事件解绑。
- 执行目标项目格式、Lint、类型检查和构建；业务逻辑与关键交互编写回归测试，纯样式不使用源码字符串断言。
