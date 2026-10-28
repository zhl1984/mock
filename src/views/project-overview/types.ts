/** 图表分桶。label 由页面按 key 翻译，percentage 保留接口百分比字符串。 */
export interface ProjectOverviewChartItem {
  key: string;
  label: string;
  count: number;
  percentage: string | null;
}

/** 绩效概览的两个独立统计页签。 */
export type PerformanceTab = "annotation" | "quality";

/** 时长、效率和比率展示时拼接的单位。 */
export interface PerformanceDisplayUnits {
  hours: string;
  minutes: string;
  efficiency: string;
  percent: string;
}

/** 需要拼单位的绩效数值。原始字段仍保存不带单位的数字。 */
export type PerformanceValueFormat =
  | "hours"
  | "minutes"
  | "efficiency"
  | "percent";

/** 标注绩效原始数值。时长、效率和比率不带单位。 */
export interface AnnotationPerformanceRaw {
  memberId: string;
  memberName: string;
  sampleCount: number;
  sampleTimes: number;
  durationHours: number;
  averageMinutes: number;
  efficiency: number;
  resultCount: number;
  labelCount: number;
  repairSampleCount: number;
  repairSampleTimes: number;
  repairDurationHours: number;
  repairEfficiency: number;
  repairAverageMinutes: number;
  inspectedSampleCount: number;
  passedSampleCount: number;
  samplePassRate: number;
  /** 当前绩效接口没有结果准确率，缺失时为 null。 */
  resultAccuracy: number | null;
}

/** 标注绩效行。带单位的字段另有 Display 文案，只用于单元格。 */
export interface AnnotationPerformanceRow extends AnnotationPerformanceRaw {
  durationHoursDisplay: string;
  averageMinutesDisplay: string;
  efficiencyDisplay: string;
  repairDurationHoursDisplay: string;
  repairEfficiencyDisplay: string;
  repairAverageMinutesDisplay: string;
  samplePassRateDisplay: string;
  resultAccuracyDisplay: string;
}

/** 质检绩效原始数值。时长和效率不带单位。 */
export interface QualityPerformanceRaw {
  memberId: string;
  memberName: string;
  sampleCount: number;
  sampleTimes: number;
  passedSampleCount: number;
  passedSampleTimes: number;
  rejectedSampleCount: number;
  rejectedSampleTimes: number;
  resultCount: number;
  labelCount: number;
  durationHours: number;
  averageMinutes: number;
  efficiency: number;
  reviewSampleCount: number;
  reviewSampleTimes: number;
  reviewDurationHours: number;
  reviewAverageMinutes: number;
  reviewEfficiency: number;
}

/** 质检绩效行。带单位的字段另有 Display 文案，只用于单元格。 */
export interface QualityPerformanceRow extends QualityPerformanceRaw {
  durationHoursDisplay: string;
  averageMinutesDisplay: string;
  efficiencyDisplay: string;
  reviewDurationHoursDisplay: string;
  reviewAverageMinutesDisplay: string;
  reviewEfficiencyDisplay: string;
}
