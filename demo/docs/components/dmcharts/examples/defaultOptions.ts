/** 调试台可选的图表类型，与组件已登记的 series.type 一致。 */
export type ChartDemoType = "line" | "bar" | "pie";

/** 下拉选项。label 同时给出中文名称和 series.type，便于对照默认配置。 */
export const chartTypeOptions: { value: ChartDemoType; label: string }[] = [
  { value: "line", label: "折线图 line" },
  { value: "bar", label: "柱状图 bar" },
  { value: "pie", label: "饼图 pie" },
];

/**
 * 各类型的业务 option 模板。
 * 只放 JSON 能表达的字段；图例 formatter、数值轴 max 等函数仍由组件默认配置补上。
 * 折线和柱状图加大 grid.top，避免默认图例压住绘图区。柱状图含 0，用于观察 1px 占位柱。
 */
const defaultOptions = {
  line: {
    legend: { data: ["产量"], top: 0, right: 0 },
    grid: { top: 36 },
    xAxis: { data: ["周一", "周二", "周三", "周四", "周五"] },
    series: [{ type: "line", name: "产量", data: [12, 18, 15, 22, 19] }],
  },
  bar: {
    legend: { data: ["完成量"], top: 0, right: 0 },
    grid: { top: 36 },
    xAxis: { data: ["项目 A", "项目 B", "项目 C", "项目 D"] },
    series: [{ type: "bar", name: "完成量", data: [32, 0, 26, 14] }],
  },
  pie: {
    legend: { bottom: 0, data: ["待处理", "进行中", "已完成"] },
    series: [
      {
        type: "pie",
        name: "任务",
        data: [
          { value: 12, name: "待处理" },
          { value: 28, name: "进行中" },
          { value: 46, name: "已完成" },
        ],
      },
    ],
  },
};

/** 判断下拉值是否属于调试台支持的三种图表。 */
export function isChartDemoType(value: unknown): value is ChartDemoType {
  return value === "line" || value === "bar" || value === "pie";
}

/** 生成编辑器中的默认 JSON。每次切换类型都重新序列化，避免沿用上次编辑。 */
export function getDefaultOptionText(type: ChartDemoType): string {
  return JSON.stringify(defaultOptions[type], null, 2);
}

/**
 * 克隆一份默认 option 交给图表。
 * ECharts 可能改写传入对象，不能把模块里的模板直接传进去。
 */
export function cloneDefaultOption(type: ChartDemoType): object {
  return structuredClone(defaultOptions[type]);
}

export type ChartOptionParseResult =
  | { ok: true; option: object }
  | { ok: false; message: string };

/**
 * 将编辑器文本解析为 ECharts option。
 * 仅接受 JSON 对象；数组、字面量和非法 JSON 都视为失败，由调用方保留当前图表。
 */
export function parseChartOption(text: string): ChartOptionParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // 语法错误只需要阻止更新，不把解析器原文展示到调试区。
    return { ok: false, message: "Option 不是合法 JSON" };
  }
  // 图表配置必须是对象。数组会被 ECharts 当成非法 option。
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, message: "Option 需要是 JSON 对象" };
  }
  return { ok: true, option: value };
}
