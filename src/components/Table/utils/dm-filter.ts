import type { DmFilterConfig, DmFilterOption } from "../types";

export type DmFilterValue =
  | string
  | number
  | boolean
  | Array<string | number | boolean>
  | { min?: number; max?: number; strict: boolean }
  | { date?: string; strict: boolean }
  | { start?: string; end?: string; strict: boolean };

/** 判断单条记录是否符合 dmFilter 产生的过滤条件。 */
export function matchesDmFilter(
  value: unknown,
  filter: DmFilterConfig,
  input: DmFilterValue,
): boolean {
  if (input === "" || input === undefined || input === null) return true;
  if (filter.type === "enum") {
    return Array.isArray(input)
      ? input.includes(value as never)
      : value === input;
  }
  if (filter.type === "text")
    return String(value ?? "").includes(String(input));
  if (filter.type === "number") {
    const range = input as { min?: number; max?: number; strict: boolean };
    const number = Number(value);
    if (Number.isNaN(number)) return false;
    const minOk =
      range.min === undefined ||
      (range.strict ? number >= range.min : number > range.min);
    const maxOk =
      range.max === undefined ||
      (range.strict ? number <= range.max : number < range.max);
    return minOk && maxOk;
  }
  const range = input as { start?: string; end?: string; strict: boolean };
  const date = String(value ?? "");
  const startOk =
    !range.start || (range.strict ? date >= range.start : date > range.start);
  const endOk =
    !range.end || (range.strict ? date <= range.end : date < range.end);
  return startOk && endOk;
}

/** 将枚举选项转换为 a-table 原生 filters 配置。 */
export function toAntTableFilters(options: DmFilterOption[] = []) {
  return options.map((option) => ({ ...option }));
}
