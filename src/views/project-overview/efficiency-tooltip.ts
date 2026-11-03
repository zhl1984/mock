import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatNumber } from "@/utils/format";

/** Intl 支持的最大小数位，用来完整输出后端返回的小数而不做四舍五入。 */
const MAX_FRACTION_DIGITS = 20;

/** 悬停数值的展示方式。效率收成一位小数；时长保留原小数。单位写在名称后。 */
export interface EfficiencyTooltipFormat {
  rawFraction: boolean;
  unit: string;
}

/**
 * 格式化效率或时长的悬停数值。
 * 空值和非法数返回占位。单位不写在数值上。
 * 时长不再收成一位小数；效率非整数收成一位。
 */
export function formatEfficiencyTooltipValue(
  value: unknown,
  rawFraction: boolean,
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_EMPTY_TEXT;
  }
  // 效率保持一位小数；时长按原值展示，避免 12.34 被收成 12.3。
  return rawFraction
    ? formatNumber(value, {
        useGrouping: false,
        maximumFractionDigits: MAX_FRACTION_DIGITS,
      })
    : Number.isInteger(value)
      ? String(value)
      : value.toFixed(1);
}

/**
 * 拼一条悬停文案。单位跟在名称后的括号里，数值单独放在冒号后。
 * 例如「标注效率(样本/小时)：100」「标注时长(分钟)：12.34」。
 */
export function formatEfficiencyTooltipLine(
  seriesName: string,
  value: unknown,
  format: EfficiencyTooltipFormat,
): string {
  const text = formatEfficiencyTooltipValue(value, format.rawFraction);
  const label = format.unit ? `${seriesName}(${format.unit})` : seriesName;
  return `${label}：${text}`;
}
