/** 设计稿默认纵轴：不超过 100 时保持 0–100、间隔 20。 */
const DEFAULT_MAX = 100;
const DEFAULT_INTERVAL = 20;
/** 抬高后的纵轴仍分成 5 段，和默认 0–100 的虚线档数一致。 */
const SPLIT_COUNT = 5;
/** 峰值按这些倍数向上取整，避免刻度出现 175.6 这类零碎间隔。 */
const NICE_STEPS = [1, 2, 2.5, 5, 10];

/** 生产效率纵轴的上限和主刻度间隔。 */
export interface EfficiencyAxisScale {
  max: number;
  interval: number;
}

/**
 * 计算生产效率纵轴刻度。
 * 不超过 100 时沿用设计稿，避免小数值被拉疏。
 * 超过 100 时把上限抬到能盖住峰值的整齐数，再均分 5 段，避免点被裁在 100 之外。
 * 空值和非有限数不参与峰值。
 */
export function resolveProductionEfficiencyAxis(
  values: Array<number | null | undefined>,
): EfficiencyAxisScale {
  const peak = values.reduce((current, value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return current;
    }
    return Math.max(current, value);
  }, 0);

  // 设计范围内不改刻度，空序列也保持同一张空轴。
  if (peak <= DEFAULT_MAX) {
    return { max: DEFAULT_MAX, interval: DEFAULT_INTERVAL };
  }

  const max = niceCeil(peak);
  return { max, interval: max / SPLIT_COUNT };
}

/**
 * 把峰值抬到不小于它的 1、2、2.5、5、10 倍数量级。
 * 只在峰值大于 100 时调用，数量级至少是百，除以 5 后间隔仍是整数。
 */
function niceCeil(value: number): number {
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const normalized = value / magnitude;
  const step = NICE_STEPS.find((item) => normalized <= item) ?? 10;
  return step * magnitude;
}
