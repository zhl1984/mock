import type { ProjectOverviewPeriod } from "@/api/project-overview";

/** 近 30 天只缩短刻度文字，悬停提示继续使用原始日期。 */
export function overviewDateAxis(
  data: string[],
  period: ProjectOverviewPeriod,
) {
  return {
    type: "category" as const,
    data,
    axisLabel: {
      formatter: (date: string) =>
        period === "30d" ? date.replace(/^\d{1,2}-0?(\d{1,2})$/, "$1") : date,
    },
  };
}
