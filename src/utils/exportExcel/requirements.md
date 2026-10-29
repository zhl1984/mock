# Excel 通用导出设计

Table 列的 excel.formatter 支持返回 ExcelCellInput：基础值或 `{ value, style? }` 单元格配置；样式透传 core，value 仍不接受 Date 或业务对象。普通取值仍要求基础值，业务对象必须由 formatter 转换。

`filterExcelColumns(columns)` 复用 deepFilter 返回新的导出列树：排除 excel=false，显隐优先 excel.visible 再回退 visible，移除空分组及隐藏父组。仅过滤，不执行 formatter 或覆盖 title，不修改输入。prepareColumns 和 DmTable 自定义导出共用此规则。

设计日期：2026-10-28。ExcelJS 4.4.0 已安装；core 与通用二进制下载已实现，当前实现 Table 配置转换，组合下载入口尚未实现。

## 功能目标

基于 ExcelJS 提供前端通用 XLSX 导出能力，支持多 Sheet、多级表头、数据写入、样式、列宽、行高、起始位置和单元格合并，并适配项目统一使用的 DmTable 列配置。

典型最大规模为单表 1,000 行、20 列。这是本轮性能验证基线，不作为工具的硬编码数量限制。第一版不使用 Web Worker，不计算自动列宽，不提取页面 CSS，不执行 customRender。

## 使用场景

- 普通二维数据直接导出为一个或多个 Sheet。
- 将 DmTable 的 columns 和 tableData 转换为 Sheet 后导出。
- 多个表格分别转换后组合到同一工作簿。
- 页面通过列上的 excel 配置独立控制导出标题、显隐和格式化。

## 模块与入口

```text
src/utils/exportExcel/
├── requirements.md  # 本设计及验收规则
├── types.ts         # 核心输入类型
├── core.ts          # ExcelJS 工作簿生成、Sheet 写入、样式和合并
├── table.ts         # DmTable 到核心 Sheet 配置的转换
└── index.ts         # 对外入口、组合调用和下载
```

- `exportExcel({ fileName, sheets }): Promise<void>`：根据通用配置生成文件并下载。
- `tableToSheet({ sheetName, columns, tableData, ... }): ExcelSheetOptions`：同步纯转换，不触发下载。
- `exportTableExcel({ fileName, sheets: TableSheetOptions[] }): Promise<void>`：转换一个或多个 Table 配置后复用 exportExcel。
- `exportExcel({ fileName, sheets }): Promise<void>`：直接下载已经准备好的 core Sheet 配置。
- core 内部拆分创建工作簿、添加 Sheet、写表头、写数据、应用样式、应用合并等职责，第一版不额外公开可变工作簿操作接口。
- core 提供 `generateExcelBuffer(sheets): Promise<Uint8Array<ArrayBuffer>>`，返回 XLSX 二进制，供后续下载入口使用。
- core 不依赖 Vue、Table、业务 API 或消息组件。table.ts 通过类型导入复用 `DmTableColumn<T>`，不从全局组件实例反推类型。
- 对外能力接入 `src/utils/index.ts` 和 AppUtils，复用项目现有统一工具入口。ExcelJS 在执行导出时动态加载，类型引用使用 import type。

## 核心配置与字段

核心层使用 `headers` 表达二维表头，避免与 Table 列定义及 ExcelJS columns 混淆。

```ts
type ExcelCellValue = string | number | boolean | null | undefined;
type ExcelPoint = readonly [x: number, y: number];

interface ExcelCellOptions {
  value: ExcelCellValue;
  style?: Partial<ExcelJS.Style>;
}

type ExcelCellInput = ExcelCellValue | ExcelCellOptions;

type ExcelMergeRange = readonly [start: ExcelPoint, end: ExcelPoint];

interface ExcelSheetOptions {
  sheetName: string;
  headers?: readonly (readonly ExcelCellInput[])[];
  rows: readonly (readonly ExcelCellInput[])[];
  origin?: ExcelPoint;
  merges?: readonly ExcelMergeRange[];
  columnWidths?: readonly (number | undefined)[];
  headerStyle?: Partial<ExcelJS.Style>;
  bodyStyle?: Partial<ExcelJS.Style>;
  headerRowHeight?: number;
  bodyRowHeight?: number;
}

interface ExportExcelOptions {
  fileName: string;
  sheets: readonly ExcelSheetOptions[];
}
```

以上为接口设计示意，ExcelJS 类型通过类型导入表达，不要求运行时命名空间。

### 写入与坐标规则

- headers、rows 都是二维数组，不使用 `[string[]]` 这样的单元素元组类型。
- origin 默认为 `[0, 0]`，坐标顺序为列 x、行 y；A1 对应 `[0, 0]`。内部访问 ExcelJS 时统一转换为从 1 开始。
- origin 指向表头左上角；数据紧跟表头，无额外空行。headers 缺省或为空时从 origin 直接写数据。
- merges 的坐标相对于 origin，覆盖表头和数据组成的完整区域；end 为包含端点。
- 每个合并范围写为 `[[startX, startY], [endX, endY]]`，例如 `merges: [[[0, 0], [2, 0]]]` 表示合并首行前三列。
- columnWidths 从 origin 所在列起依次应用；Excel 列宽作用于整列，行高作用于整行。
- 表格宽度取表头和数据的最大列数；短行按空单元格处理，不截断较长数据行。
- 数字、布尔值保留原始类型；日期由调用方提前格式化为字符串，core 不处理 Date；null、undefined 输出空单元格，0、false 和空字符串保留。
- 字符串按文本写入，包括以等号开头的字符串；第一版不支持公式对象、富文本或超链接对象。
- 不修改调用方的配置、数据或样式对象。

### 样式与尺寸

- 使用 ExcelJS 的样式类型，不重新设计样式协议。
- 优先级为内置默认样式、headerStyle/bodyStyle、单元格 style。按 font、alignment、border 等样式属性组合，避免单独设置 bold 时丢失默认字体属性；fill 作为完整联合结构替换，包含的渐变数组也整体替换。
- 默认字体为等线 11、深色文字（FF243247），全表使用细灰边框（FFD9E2EF）。表头为浅蓝填充（FFEAF2FF）、加粗、水平垂直居中；表体白色填充、垂直居中，水平对齐保留 Excel 按值类型的默认行为。不设置默认数字或日期格式，不扫描内容计算尺寸。
- 默认列宽为 20 个 Excel 字符单位，表头行高 28 point，数据行高 22 point；调用方配置覆盖默认值。默认主题不随页面深浅色切换，不启用斑马纹或自动换行。
- core 只接受显式 Excel 列宽，不扫描内容、不计算自动宽度。
- 合并区域以左上角单元格值为准，其余被覆盖单元格不写值；区域内样式仍按配置应用。

## DmTable 适配

### 列类型扩展

在 `src/components/Table/types.ts` 的 DmTableColumn 上增加可选 excel 配置，并为分组 children 保留相同的递归扩展类型。Table 的需求文档同步记录该元数据；本设计不改变 Table 的展示、过滤和分页行为。

```ts
interface DmTableExcelColumnConfig<T extends object> {
  title?: string;
  visible?: boolean;
  formatter?: (context: {
    cellValue: unknown;
    record: T;
    column: DmTableColumn<T>;
  }) => string | number | boolean | null | undefined;
}

// DmTableColumn<T> 新增：
// excel?: DmTableExcelColumnConfig<T> | false;
```

配置类型定义在 Table 类型模块，不依赖导出工具或 ExcelJS 运行时，避免双向依赖。使用标准拼写 formatter，不提供 formater 别名。

### 显隐与列顺序

1. excel 为 false：排除。
2. 否则使用 `excel.visible ?? column.visible ?? true`。
3. 分组排除时整组排除；分组保留时继续判断子列，最终没有叶子列的分组排除。
4. 保持传入列的顺序，不读取组件内部字段管理器状态。需要当前显示顺序时，由调用方传入对应列配置。
5. 不根据标题、key、className 猜测操作列；操作列由开发者设置 excel: false 或 excel.visible: false。

### 标题、取值与格式化

- 标题优先使用 excel.title，包括显式空字符串；否则使用 column.title 中的字符串或数字；缺省、函数或 VNode 标题输出空字符串，不调用、不解析。
- 叶子列按 dataIndex 取值，支持数组形式的嵌套路径。单个字符串按字面字段名取值，嵌套字段使用数组，避免点号字段歧义。
- 缺少 dataIndex 时原始值为 undefined，仍可通过 formatter 从 record 生成值。
- formatter 接收原始 `cellValue`、完整 `record` 和当前 `column`，仅支持同步返回值；`cellValue` 尚未格式化，`column` 为原始 DmTable 列引用。
- 不读取 customRender、Slot、DOM 或自动匹配 `*Display` 字段；展示字段由 formatter 显式选择。
- 对象、数组等非支持值要求开发者通过 formatter 转换，转换阶段给出定位错误，不静默转成 `[object Object]`。
- 不执行分页、过滤、排序、树形数据展开或接口请求；传入多少记录就按顺序导出多少记录。树表需要调用方先扁平化。

### Table 列宽转换

- 只处理导出叶子列的 width，不使用分组列宽度。
- 支持有限正数及正数 px 字符串；近似转换公式为 `max(1, (widthPx - 5) / 7)`，结果限制在 Excel 支持的列宽范围内。
- 该公式不保证与浏览器像素精确一致，实际显示取决于 Excel 字体和客户端。
- 百分比、auto、缺省及无法换算的值使用统一默认列宽 20。
- core 的 columnWidths 使用 Excel 单位；Table 调用方仍可显式传入 columnWidths 覆盖转换结果，按最终导出叶子列顺序对应。

### 表头与表体合并

- 按筛选后的 children 结构生成多级表头。组标题横跨实际导出叶子列，较浅叶子列纵向合并至最后一行表头。
- 不额外执行标题渲染函数，也不使用列上的表头 customHeaderCell 定义任意表头合并；表头合并统一由分组结构决定。
- 表体读取过滤后导出叶子列的 customCell(record, rowIndex)，提取返回值中的 rowSpan、colSpan，不处理其他 DOM 属性。隐藏列和隐藏分组不会调用 customCell，也不参与 span 计算；回调应为纯函数，不产生界面副作用。
- 被覆盖格缺省 span 或 span 为 1 时允许省略声明；显式 0 需要已有合并覆盖，显式大于 1 的 span 不得与已有覆盖重叠。显式 0 在另一方向仍大于 1 时按被覆盖格处理，不创建新锚点。
- span 缺省为 1；0 表示被覆盖单元格。必须是非负整数，覆盖关系、边界和重叠需要校验。
- span 基于传入 tableData 的顺序和过滤后导出叶子列的顺序。隐藏列先被移除，customCell 的 colSpan 按导出列重新解释；隐藏列不会成为合并锚点。
- 表体坐标转换为核心合并坐标时，加上表头行数；origin 的偏移由 core 统一处理，避免重复偏移。
- 被覆盖单元格不执行 formatter；合并锚点执行一次。孤立的 0 span、重叠或越界合并返回错误，不静默修复。

## 状态、错误与文件下载

- 空 rows 且存在 headers 时允许导出只有表头的 Sheet；两者均为空时允许空 Sheet。Table 列全部排除时允许空 Sheet，不意外恢复原列。
- sheets 为空、Sheet 名为空/重复/超过 31 字符/含 Excel 禁止字符、非法坐标或超出 Excel 行列上限时，在生成前拒绝。
- 核心合并必须位于数据与表头的逻辑矩形内，允许覆盖短行补齐的空单元格；单单元格范围无需执行合并。
- 配置错误包含 Sheet、行列或字段定位信息；formatter/customCell 抛错时附加上下文并保留原始原因。
- fileName 自动补齐 .xlsx 后缀；空文件名拒绝。使用 XLSX MIME 类型，通过 Blob 和临时链接下载，下载触发后延迟回收 Object URL 并清理链接。
- Promise 完成表示文件生成并已触发浏览器下载，不表示文件已保存到磁盘。
- 工具层不弹消息、不维护全局 loading、不请求 API。页面负责 loading、防重复点击及国际化错误提示。
- ExcelJS 加载、序列化和下载异常向调用方传播；不吞掉异常，不以空文件替代失败。

## 接口与依赖

- 新增 ExcelJS，版本基线为本轮核对的 4.4.0；实施时确认许可证、兼容性并锁定依赖版本。
- 不增加 FileSaver 等下载依赖，优先使用浏览器原生 Blob/Object URL。
- 无新增后端接口。导出范围及数据获取由业务调用方控制，真实请求仍托管在 src/api 下。
- 可复用的 Lodash 能力从项目现有工具入口获取，不创建重复封装。

## 验收与验证

### 有回归价值的行为测试

- 多 Sheet、origin 偏移、表头与数据衔接、数字/布尔值和空值保持、预格式化日期文本原样写入。
- 表头分组深度不同、导出显隐优先级、分组排除及列顺序保持。
- 嵌套 dataIndex、formatter 上下文、缺少标题、空标题和不执行 customRender。
- 数字/px 宽度转换和不支持宽度回退。
- 表体横向/纵向合并、0 span、隐藏列映射、合并越界及冲突。
- 样式覆盖且不修改输入对象；非法输入和回调异常有可定位信息。
- 使用 ExcelJS 重新读取生成的 XLSX，验证值、类型、Sheet、坐标、合并和样式；避免仅断言内部方法调用。

### 集成与人工验证

- 导出 1,000 × 20 的常规样式数据，记录目标浏览器、设备、生成耗时及文件大小，不预先承诺未经测量的耗时阈值。
- 在 Excel 或 WPS 人工检查多级表头、合并、宽度、日期、换行和边框，确认没有修复文件提示。
- 验证多次下载、异常后重试和资源释放；确认生产构建中 ExcelJS 按需加载。
- 实施后运行修改文件的 Prettier、ESLint、项目类型检查、相关测试和构建；记录未通过检查及其实际原因。

## 首期范围外

Web Worker、自动列宽、CSS/VNode/customRender 转换、公式、图片、富文本、超链接、树表自动展开、远程数据拉取、导入及面向超大数据的流式导出。后续有明确需求时单独扩展。

## 设计补充说明

用户已确认 ExcelJS、目录分层、显隐优先级、标题回退、不执行 customRender、不自动计算列宽。本文将 headers 命名、默认列宽、宽度公式、错误校验、隐藏列合并处理、下载语义等补齐为可审查的首期默认设计；这些细节随本文一起评审，尚不视为已实现行为。

## core 实施与调用

### 独立验收 Demo

- 开发服务器访问 `/src/utils/exportExcel/ExportExcelDemo.html`，不注册业务路由或菜单，不调用接口，不影响登录流程。
- 提供样式与多 Sheet 下载、1,000 × 20 下载两种操作，直接调用 generateExcelBuffer 和 downloadBuffer，不模拟下载结果。
- 样例文件覆盖多级表头、横纵合并、B3 起点、显式行高列宽、单元格样式覆盖、数字格式、预格式化日期文本、0/false/空值及第二个 Sheet。
- 显示生成耗时、文件大小和已触发下载状态；首次耗时包含 ExcelJS 加载。生成期间禁止重复点击，错误显示在当前页面并允许重试。
- 耗时表示文件生成耗时，不表示磁盘保存时间或最长主线程阻塞时长。性能样例使用演示数据，无业务接口依赖。
- 验收时检查 Excel/WPS 打开无修复提示，样例 Sheet 中 B3:D3、E3:E4、B5:B6 合并正确，统计 Sheet 可见，性能样例最后一格 T1001 为 19999。

### 性能优先规则

- 保留 Sheet、尺寸、值类型和合并冲突等必要校验，不提供绕过校验的开关。
- 普通单元格复用导出内部的区域样式；core 不判断日期或维护日期专属缓存。重复使用同一个局部样式对象时按引用缓存组合结果，不对每格样式做 JSON 序列化比较。
- 合并覆盖与冲突按每行列区间处理，不为合并区域中的每个单元格创建 Set 记录，不采用合并范围两两比较。
- 使用可重复执行的 Node 基准比较统一样式、共享局部样式、大面积合并和大量小合并；预热后记录中位数，将配置/写入与 ExcelJS 序列化区分计时，不将耗时写成易波动的单元测试断言。
- 不使用 Worker 的本轮实现仍包含主线程同步操作；Node 基准用于比较实现开销，不能证明浏览器不存在长任务。浏览器响应性和慢设备验收在接入阶段另测。

```ts
import { generateExcelBuffer } from "@/utils/exportExcel/core";

const bytes = await generateExcelBuffer([
  {
    sheetName: "任务统计",
    headers: [["任务", "数量"]],
    rows: [["示例任务", 12]],
    origin: [0, 0],
    columnWidths: [28, 16],
  },
]);
```

bytes 为 XLSX 二进制；core 不执行浏览器下载。配置错误中的 Sheet、字段及相对坐标用于开发定位，不应直接当作用户可见文案。

本轮验证：core 23 项测试通过，工具目录共 83 项测试通过；文件格式和 ESLint 通过；根 type-check 和项目 build 通过。显式 `vue-tsc --noEmit -p tsconfig.app.json` 未通过，现有业务 API、组件及场景模块存在类型错误，输出中没有 exportExcel 新文件的诊断。当前 core 尚未接入业务入口，生产导出分包、浏览器下载与 Excel/WPS 外观验证留待入口接入后进行。

### 性能迭代验证记录

2026-10-28，本机 Windows、Node v24.9.0、AMD Ryzen 7 170 with Radeon Graphics。运行 `yarn vitest bench --run src/utils/exportExcel/core.bench.ts`，每个场景为 1,000 × 20，预热 2 次后采样 7 次，以下为单轮基准的中位数（ms）。准备与写入包含校验和工作簿构建，序列化计时包装调用真实 ExcelJS writeBuffer；输入数据在计时前构建，已预加载依赖，不含首次网络下载成本。

| 场景                      | 优化前准备与写入 | 优化后准备与写入 | 优化前总耗时 | 优化后总耗时 |
| ------------------------- | ---------------: | ---------------: | -----------: | -----------: |
| 统一区域样式              |             43.3 |              5.1 |        182.7 |         71.1 |
| 共享局部样式引用          |             87.5 |              4.7 |        263.8 |         69.1 |
| 一个整表合并              |             53.4 |             11.7 |        205.0 |         57.7 |
| 每行一个合并，共 1,000 个 |             98.7 |             57.5 |        232.9 |        123.4 |

样式复用也使 ExcelJS 的样式引用缓存能够命中，因此总收益不仅来自工具层写入。各列分别取中位数，不保证准备耗时与序列化耗时的中位数之和等于总耗时中位数。以上不作为浏览器耗时或无卡顿承诺，不设置固定时限测试断言；大量合并仍有 ExcelJS 内部处理开销。

迭代后 core 26 项、工具目录共 86 项测试通过，格式与 ESLint 通过；根 type-check 通过，显式应用检查仍被其他模块类型错误阻塞，exportExcel 无诊断。针对 core 的 Vite 浏览器生产构建通过，确认 ExcelJS 生成为独立动态加载产物；本轮未重复全项目构建，浏览器长任务、下载和 Excel/WPS 外观尚未实测。

后续收敛：ExcelCellValue 不再包含 Date，调用方提前转换日期；core 删除日期判断、默认日期格式、日期复制和日期样式缓存。调整后 core 28 项测试、ESLint、格式和根 type-check 通过；显式应用类型检查仍有其他模块错误，exportExcel 无诊断。本次未重复基准或构建，以上性能数据对应移除日期逻辑前的版本。

## Table 转换调用与实施

```ts
import { tableToSheet } from "@/utils/exportExcel/table";
import { generateExcelBuffer } from "@/utils/exportExcel/core";
import type { DmTableColumn } from "@/components/Table/types";

interface TaskRow {
  name: string;
  count: number;
  statusDisplay: string;
}

const columns: DmTableColumn<TaskRow>[] = [
  { title: "任务", dataIndex: "name", width: 145 },
  { title: "数量", dataIndex: "count", width: "110px" },
  {
    title: "状态",
    excel: { formatter: ({ record }) => record.statusDisplay },
  },
  { title: "操作", excel: false },
];
const sheet = tableToSheet({
  sheetName: "任务列表",
  columns,
  tableData: [{ name: "任务 A", count: 0, statusDisplay: "进行中" }],
  origin: [0, 0],
});
const bytes = await generateExcelBuffer([sheet]);
```

转换为同步纯函数，未接入全局 utils 或组合下载入口。转换先使用 `deepFilter` 移除隐藏列和空分组，后续只在可见列树上处理。没有 customCell 的普通表格使用快速路径，仅执行导出列取值与格式化；有 customCell 时使用过滤后叶子列坐标和逐行合并区间，已处理行的区间及时删除。所有输入顺序由调用方决定，不读取 DmTable 组件内部的排序、分页或列管理状态。

列树统一复用 src/utils/tree.ts 的 deepEach2 前序遍历和 deepEach 后序遍历，分别负责父级显隐传播、叶子映射、空组移除及表头深度/合并生成，不新增通用树遍历实现。tableData 仍按输入记录处理；树形记录由调用方使用现有树工具提前展开，以明确参与导出的记录和 customCell 行索引。

2026-10-28 验证：转换测试 14 项通过（含 core 真实 XLSX 回读），工具与 Table 目录共 113 项测试通过，修改文件 ESLint、格式、根 type-check 通过。显式应用类型检查仍因其他模块错误失败，本次 exportExcel 与 Table 类型模块无诊断；转换模块独立 Vite 浏览器构建通过，无 ExcelJS 运行时依赖。未重复全项目构建或浏览器人工验收，未创建提交。
