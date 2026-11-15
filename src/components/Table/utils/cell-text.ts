import { DEFAULT_EMPTY_TEXT } from "@/constants/format";

/** 判断值是否属于需要默认占位文本的基础空值。 */
function isEmptyBasicCellText(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  return false;
}

/** 识别基础空值及 Antdv 插槽回退生成的纯空值数组，不解析渲染节点。 */
function isEmptyCellText(value: unknown): boolean {
  if (isEmptyBasicCellText(value)) return true;
  // bodyCell 未处理当前列时，Antdv 会把默认值包装为数组。
  if (Array.isArray(value)) {
    return value.every(isEmptyBasicCellText);
  }
  return false;
}

/** 仅替换最终展示空值，保留 0、false、自定义节点及原始数据。 */
export function resolveCellText(value: unknown): unknown {
  return isEmptyCellText(value) ? DEFAULT_EMPTY_TEXT : value;
}
