/** 抬高后的纵轴仍分成 5 段，和默认 0–100 的虚线档数一致。 */
const SPLIT_COUNT = 5;

/** 效率按间隔取整，增加中间档位以减少顶部留白。 */
const EFFICIENCY_STEPS = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** 生产效率纵轴的上限和主刻度间隔。 */
export interface EfficiencyAxisScale {
  max: number;
  interval: number;
}

/**
 * 计算生产效率纵轴刻度。
 * 先将峰值的五分之一向上取整为刻度间隔，再计算上限，兼顾小数值和高峰值。
 * 空值和非有限数不参与峰值。
 */
export function resolveProductionEfficiencyAxis(
  values: Array<number | null | undefined>,
): EfficiencyAxisScale {
  const peak = resolvePeak(values);
  // 空数据与全零保留可读坐标轴，避免零间隔。
  if (peak === 0) return { max: 5, interval: 1 };
  const target = peak / SPLIT_COUNT;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step =
    EFFICIENCY_STEPS.find((item) => item * magnitude >= target) ?? 10;
  const interval = Number((step * magnitude).toPrecision(12));
  return { max: Number((interval * SPLIT_COUNT).toPrecision(12)), interval };
}

/** 生产平均时长复用效率的自适应刻度，统一峰值取整与空数据规则。 */
export function resolveProductionDurationAxis(
  values: Array<number | null | undefined>,
): EfficiencyAxisScale {
  return resolveProductionEfficiencyAxis(values);
}

/** 取所有有效数据的非负峰值，忽略缺省值和非有限数。 */
function resolvePeak(values: Array<number | null | undefined>): number {
  return values.reduce<number>((current, value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return current;
    return Math.max(current, value);
  }, 0);
}
