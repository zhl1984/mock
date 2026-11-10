import type { TableProps } from "ant-design-vue";
import type { DmTableRuntimeColumn } from "../types";
interface LayoutOptions {
  enabled?: boolean;
  tableLayout?: TableProps["tableLayout"];
  scrollX?: number | string | boolean;
  auxiliaryColumns?: boolean;
}
/** 解析正数或 px 像素宽度，其他单位保留原生布局。 */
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
/** 固定列保留像素宽度，普通列通过 CSS 按比例分配剩余空间，不测量 DOM。 */
export function resolveColumnLayout(
  columns: DmTableRuntimeColumn[],
  options: LayoutOptions,
) {
  const fallback = {
    columns,
    scrollX: options.scrollX,
    tableLayout: options.tableLayout,
  };
  // 辅助列宽度未知或使用内容自适应宽度时，无法建立可靠的像素预算，保留原生布局。
  if (
    options.enabled === false ||
    options.tableLayout === "auto" ||
    options.auxiliaryColumns ||
    (options.scrollX !== undefined &&
      (typeof options.scrollX !== "number" ||
        !Number.isFinite(options.scrollX) ||
        options.scrollX <= 0))
  )
    return fallback;
  const entries = leaves(columns);
  const fixed = entries.filter((entry) => entry.fixed);
  const ordinary = entries.filter((entry) => !entry.fixed);
  // 必须同时存在固定列与普通列，且所有叶子列均具有有效的正数像素宽度。
  if (
    !fixed.length ||
    !ordinary.length ||
    entries.some((entry) => pixelWidth(entry.column.width) === undefined)
  )
    return fallback;
  const fixedWidth = fixed.reduce(
    (sum, entry) => sum + pixelWidth(entry.column.width)!,
    0,
  );
  const ordinaryWidth = ordinary.reduce(
    (sum, entry) => sum + pixelWidth(entry.column.width)!,
    0,
  );
  const widths = new Map(
    entries.map((entry) => {
      const width = pixelWidth(entry.column.width)!;
      const ratio = width / ordinaryWidth;
      return [
        entry.column,
        entry.fixed ? width : `calc(${ratio * 100}% - ${ratio * fixedWidth}px)`,
      ] as const;
    }),
  );
  /** 仅复制展示列配置，保留导出和字段管理重置使用的原始宽度。 */
  function transform(items: DmTableRuntimeColumn[]): DmTableRuntimeColumn[] {
    return items.map((column) =>
      column.children?.length
        ? { ...column, children: transform(column.children) }
        : { ...column, width: widths.get(column) },
    );
  }
  const minimum = Math.max(
    fixedWidth + ordinaryWidth,
    typeof options.scrollX === "number" ? options.scrollX : 0,
  );
  return {
    columns: transform(columns),
    scrollX: `max(100%, ${minimum}px)`,
    tableLayout: "fixed" as const,
  };
}
