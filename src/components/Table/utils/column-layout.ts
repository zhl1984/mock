import type { TableProps } from "ant-design-vue";
import type { DmTableRuntimeColumn } from "../types";

interface LayoutOptions {
  equalColumnWidth?: boolean;
  columnMinWidth?: number;
  tableLayout?: TableProps["tableLayout"];
  scrollX?: number | string | boolean;
  auxiliaryColumns?: boolean;
}

/** 解析正数或 px 像素宽度，其他单位不参与固定列预算。 */
function pixelWidth(value: unknown): number | undefined {
  const width =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+(?:\.\d+)?px$/.test(value.trim())
        ? Number.parseFloat(value)
        : NaN;
  return Number.isFinite(width) && width > 0 ? width : undefined;
}

/** 递归读取分组叶子列，并继承父级固定列设置。 */
function leaves(
  columns: DmTableRuntimeColumn[],
  inherited = false,
): { column: DmTableRuntimeColumn; fixed: boolean }[] {
  return columns.flatMap((column) => {
    const fixed =
      column.fixed === undefined
        ? inherited
        : column.fixed === true ||
          column.fixed === "left" ||
          column.fixed === "right";
    return column.children?.length
      ? leaves(column.children, fixed)
      : [{ column, fixed }];
  });
}

/** 固定列保留像素宽度，其余列平分剩余空间；宽度不足时由 scroll.x 触发横向滚动。 */
export function resolveColumnLayout(
  columns: DmTableRuntimeColumn[],
  options: LayoutOptions,
) {
  const fallback = {
    columns,
    scrollX: options.scrollX,
    tableLayout: options.tableLayout,
  };
  const minWidth = options.columnMinWidth;
  if (
    options.equalColumnWidth === false ||
    options.tableLayout === "auto" ||
    options.auxiliaryColumns ||
    typeof minWidth !== "number" ||
    !Number.isFinite(minWidth) ||
    minWidth <= 0
  )
    return fallback;

  const entries = leaves(columns);
  const fixed = entries.filter((entry) => entry.fixed);
  const ordinary = entries.filter((entry) => !entry.fixed);
  if (
    !entries.length ||
    fixed.some((entry) => pixelWidth(entry.column.width) === undefined)
  )
    return fallback;

  const fixedWidth = fixed.reduce(
    (sum, entry) => sum + pixelWidth(entry.column.width)!,
    0,
  );
  const ordinaryWidth = ordinary.length
    ? fixedWidth
      ? `calc((100% - ${fixedWidth}px) / ${ordinary.length})`
      : `calc(100% / ${ordinary.length})`
    : undefined;
  const widths = new Map(
    entries.map((entry) => [
      entry.column,
      entry.fixed ? pixelWidth(entry.column.width)! : ordinaryWidth,
    ]),
  );

  /** 仅复制展示列配置，保留字段管理重置使用的原始宽度。 */
  function transform(items: DmTableRuntimeColumn[]): DmTableRuntimeColumn[] {
    return items.map((column) =>
      column.children?.length
        ? { ...column, children: transform(column.children) }
        : { ...column, width: widths.get(column) },
    );
  }

  const declaredScroll =
    typeof options.scrollX === "number" &&
    Number.isFinite(options.scrollX) &&
    options.scrollX > 0
      ? options.scrollX
      : 0;
  const minimum = Math.max(
    fixedWidth + ordinary.length * minWidth,
    declaredScroll,
  );
  return {
    columns: transform(columns),
    scrollX: `max(100%, ${minimum}px)`,
    tableLayout: "fixed" as const,
  };
}
