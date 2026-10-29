import type { DmTableColumn } from "@/components/Table/types";
import { get } from "@/utils/lodash";
import { deepEach, deepEach2, deepFilter } from "@/utils/tree";
import type {
  ExcelCellInput,
  ExcelCellValue,
  ExcelMergeRange,
  ExcelSheetOptions,
  TableSheetOptions,
} from "@/utils/exportExcel/types";

/** 树节点保存原列引用，转换时只分配结构，不深拷贝业务配置。 */
interface ExportNode<T extends object> {
  column: DmTableColumn<T>;
  children: ExportNode<T>[];
  start: number;
  size: number;
}

/** 过滤后叶子列与导出索引的映射。 */
interface LeafColumn<T extends object> {
  column: DmTableColumn<T>;
  exportIndex: number;
}

/** 合并按行存区间，避免为宽合并中的每个单元格创建对象。 */
interface BodyInterval {
  start: number;
  end: number;
}

/** 补充 Sheet 与输入行列，cause 保留开发者回调的原始异常。 */
function fail(
  sheetName: string,
  y: number,
  x: number,
  reason: string,
  cause?: unknown,
): never {
  const error = new Error(
    `Sheet ${JSON.stringify(sheetName)} row[${y}] column[${x}]: ${reason}`,
  );
  if (cause !== undefined)
    // 不依赖较新 ErrorOptions 运行时，兼容项目现有浏览器目标。
    Object.defineProperty(error, "cause", { value: cause, configurable: true });
  throw error;
}

/** 导出显隐独立覆盖界面显隐，父组隐藏时不允许子列恢复。 */
function isVisible<T extends object>(column: DmTableColumn<T>): boolean {
  return (
    column.excel !== false && (column.excel?.visible ?? column.visible ?? true)
  );
}

/** 按 excel 优先的显隐规则过滤列树和空分组，保留顺序及业务配置，不修改输入。 */
export function filterExcelColumns<T extends object>(
  columns: readonly DmTableColumn<T>[],
): DmTableColumn<T>[] {
  return deepFilter(
    columns,
    (column) =>
      isVisible(column) &&
      (column.children === undefined || column.children.length > 0),
  );
}

/** 先过滤列树，再复用树工具构建叶子映射及表头节点。 */
function prepareColumns<T extends object>(
  columns: readonly DmTableColumn<T>[],
) {
  // 先移除隐藏列和空分组，后续所有坐标都基于实际导出列。
  const visibleColumns = filterExcelColumns(columns);
  const leaves: LeafColumn<T>[] = [];
  const nodes: ExportNode<T>[] = [];
  const nodeByColumn = new WeakMap<DmTableColumn<T>, ExportNode<T>>();
  let count = 0;
  // 前序先确定父组显隐；隐藏叶子仍保留原始索引用于合并映射。
  deepEach2(visibleColumns, (column, _index, parent) => {
    const start = count;
    if (column.children === undefined) {
      leaves.push({ column, exportIndex: count++ });
    }
    const node: ExportNode<T> = { column, children: [], start, size: 0 };
    nodeByColumn.set(column, node);
    const parentNode = parent ? nodeByColumn.get(parent) : undefined;
    if (parentNode) parentNode.children.push(node);
    else nodes.push(node);
  });
  // 后序计算子组宽度；deepFilter 已移除空组，只修改内部节点，不复制业务列对象。
  deepEach(nodes, (node) => {
    node.children = node.children.filter((child) => child.size > 0);
    node.size =
      node.column.children === undefined
        ? 1
        : node.children.reduce((size, child) => size + child.size, 0);
  });
  return { nodes, leaves, count };
}

/** 标题只接受静态文本或数字，不执行函数及 VNode。 */
function getTitle<T extends object>(column: DmTableColumn<T>): ExcelCellValue {
  if (column.excel && column.excel.title !== undefined)
    return column.excel.title;
  return typeof column.title === "string" || typeof column.title === "number"
    ? column.title
    : "";
}

/** 使用树工具的 depth 生成表头矩阵，浅层叶子纵向补齐。 */
function createHeaders<T extends object>(
  nodes: ExportNode<T>[],
  count: number,
) {
  let depth = 0;
  // 仅遍历导出树，隐藏的深层分组不增加表头高度。
  deepEach2(nodes, (_node, _index, _parent, level) => {
    depth = Math.max(depth, level + 1);
  });
  // 只为可见表头分配矩阵，树深度和输出宽度均已在列阶段确定。
  const headers: ExcelCellValue[][] = Array.from({ length: depth }, () =>
    Array<ExcelCellValue>(count).fill(""),
  );
  const merges: ExcelMergeRange[] = [];
  // 前序保持列配置顺序，所有合并坐标仍相对 core origin。
  deepEach2(nodes, (node, _index, _parent, y) => {
    headers[y]![node.start] = getTitle(node.column);
    const endX = node.start + node.size - 1;
    const endY = node.children.length ? y : depth - 1;
    if (endX !== node.start || endY !== y)
      merges.push([
        [node.start, y],
        [endX, endY],
      ]);
  });
  return { headers, merges };
}

/** 只换算正数字及 px 字符串，不扫描单元格内容或依赖浏览器测量。 */
function convertWidth(width: DmTableColumn<object>["width"]): number {
  const pixels =
    typeof width === "number"
      ? width
      : typeof width === "string" && /^\d+(?:\.\d+)?px$/i.test(width.trim())
        ? Number.parseFloat(width)
        : NaN;
  return Number.isFinite(pixels) && pixels > 0
    ? // 超大像素宽度截到 Excel 上限，core 不负责浏览器单位换算。
      Math.min(255, Math.max(1, (pixels - 5) / 7))
    : 20;
}

/** 校验 span 并补齐缺省值，不接受字符串、负数或小数。 */
function readSpan(value: unknown, sheet: string, y: number, x: number): number {
  if (value === undefined) return 1;
  // 不能用 truthy 回退：0 是被合并覆盖的合法标记。
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    fail(sheet, y, x, "span must be a non-negative integer");
  return value;
}

/** 读取基础值或 formatter 生成的单元格配置；配置的 value 保持基础值约束。 */
function readValue<T extends object>(
  column: DmTableColumn<T>,
  record: T,
  index: number,
  x: number,
  sheet: string,
): ExcelCellInput {
  const path = column.dataIndex;
  // 单字符串为字面字段名，只有数组 dataIndex 表示嵌套路径。
  const value: unknown =
    path === undefined
      ? undefined
      : get(record, Array.isArray(path) ? path : [path]);
  let result: unknown = value;
  // 格式化与取原始值分离，undefined 也允许由 formatter 生成业务内容。
  try {
    if (column.excel && column.excel.formatter)
      result = column.excel.formatter({ cellValue: value, record, column });
  } catch (cause: unknown) {
    fail(sheet, index, x, "formatter failed", cause);
  }
  // 仅 formatter 可显式构造单元格，避免把原始业务对象误识别成导出配置。
  const cell =
    column.excel &&
    column.excel.formatter &&
    typeof result === "object" &&
    result !== null &&
    "value" in result
      ? (result as Extract<ExcelCellInput, object>)
      : undefined;
  const cellValue = cell ? cell.value : result;
  if (
    cellValue == null ||
    typeof cellValue === "string" ||
    typeof cellValue === "boolean" ||
    (typeof cellValue === "number" && Number.isFinite(cellValue))
  )
    return cell ?? cellValue;
  return fail(sheet, index, x, "unsupported value; provide excel.formatter");
}

/** 添加原始坐标合并区间并检测交集；保持逐行区间排序以便后续定位覆盖格。 */
function addInterval(
  intervals: Map<number, BodyInterval[]>,
  x: number,
  y: number,
  columns: number,
  rows: number,
  sheet: string,
): void {
  for (let row = y; row < y + rows; row++) {
    const ranges = intervals.get(row) ?? [];
    const end = x + columns - 1;
    if (ranges.some((range) => x <= range.end && end >= range.start))
      fail(sheet, y, x, "overlapping body merges");
    ranges.push({ start: x, end });
    // 保存为连续区间，宽合并不会按覆盖的每一列分配对象。
    ranges.sort((left, right) => left.start - right.start);
    intervals.set(row, ranges);
  }
}

/** 按过滤后的叶子列处理 span；被覆盖格不执行 formatter。 */
function createRows<T extends object>(
  options: TableSheetOptions<T>,
  leaves: LeafColumn<T>[],
  count: number,
  headerCount: number,
  merges: ExcelMergeRange[],
): ExcelCellInput[][] {
  const intervals = new Map<number, BodyInterval[]>();
  // 常见的无合并表格直接取值，不为每格执行 span 校验或覆盖查询。
  if (leaves.every((leaf) => !leaf.column.customCell)) {
    const exported = leaves
      .map((leaf, x) => ({ ...leaf, x }))
      .filter((leaf) => leaf.exportIndex >= 0);
    return options.tableData.map((record, y) =>
      exported.map((leaf) =>
        readValue(leaf.column, record, y, leaf.x, options.sheetName),
      ),
    );
  }
  // 前缀计数在 O(1) 内得到一个原始合并范围实际保留的列数。
  const prefix = [0];
  for (const leaf of leaves)
    prefix.push(prefix[prefix.length - 1]! + (leaf.exportIndex >= 0 ? 1 : 0));
  return options.tableData.map((record, y) => {
    const row = Array<ExcelCellInput>(count).fill(null);
    for (let x = 0; x < leaves.length; x++) {
      const leaf = leaves[x]!;
      // 普通列没有 customCell，缺省返回值必须显式允许 undefined。
      let attributes:
        | ReturnType<NonNullable<DmTableColumn<T>["customCell"]>>
        | undefined;
      try {
        attributes = leaf.column.customCell?.(record, y, leaf.column);
      } catch (cause: unknown) {
        fail(options.sheetName, y, x, "customCell failed", cause);
      }
      const rowSpan = readSpan(attributes?.rowSpan, options.sheetName, y, x);
      const colSpan = readSpan(attributes?.colSpan, options.sheetName, y, x);
      const covered =
        intervals.get(y)?.some((range) => x >= range.start && x <= range.end) ??
        false;
      // 0 必须被已有锚点覆盖，省略 span 的被覆盖单元格可直接跳过。
      if (rowSpan === 0 || colSpan === 0) {
        if (!covered)
          fail(options.sheetName, y, x, "zero span without merge anchor");
        continue;
      }
      if (covered) {
        if (rowSpan > 1 || colSpan > 1)
          fail(options.sheetName, y, x, "overlapping body merges");
        continue;
      }
      if (x + colSpan > leaves.length || y + rowSpan > options.tableData.length)
        fail(options.sheetName, y, x, "body merge exceeds input bounds");
      if (rowSpan > 1 || colSpan > 1) {
        // 只压缩横向排除列，纵向仍严格按传入 tableData 的顺序。
        const retained = prefix[x + colSpan]! - prefix[x]!;
        if (leaf.exportIndex < 0 && retained > 0)
          fail(
            options.sheetName,
            y,
            x,
            "hidden merge anchor covers exported columns",
          );
        addInterval(intervals, x, y, colSpan, rowSpan, options.sheetName);
        if (retained && (rowSpan > 1 || retained > 1))
          merges.push([
            [leaf.exportIndex, headerCount + y],
            [leaf.exportIndex + retained - 1, headerCount + y + rowSpan - 1],
          ]);
      }
      if (leaf.exportIndex >= 0)
        row[leaf.exportIndex] = readValue(
          leaf.column,
          record,
          y,
          x,
          options.sheetName,
        );
    }
    // 已处理的行不再参与后续扫描，尽早释放区间结构。
    intervals.delete(y);
    return row;
  });
}

/** 将 DmTable 列与记录转换为 core 配置，不修改输入、不请求或下载、不执行渲染。 */
export function tableToSheet<T extends object>(
  options: TableSheetOptions<T>,
): ExcelSheetOptions {
  const { columns, tableData: _tableData, ...coreOptions } = options;
  // 解构排除 Table 输入，避免把业务记录和回调透传给生成核心。
  const { nodes, leaves, count } = prepareColumns(columns);
  const { headers, merges } = createHeaders(nodes, count);
  const exported = leaves.filter((leaf) => leaf.exportIndex >= 0);
  const columnWidths = exported.map(
    (leaf, index) =>
      options.columnWidths?.[index] ?? convertWidth(leaf.column.width),
  );
  // 全部列被排除时不读取数据回调，输出真正的空 Sheet。
  const rows = count
    ? createRows(options, leaves, count, headers.length, merges)
    : [];
  return { ...coreOptions, headers, rows, merges, columnWidths };
}
