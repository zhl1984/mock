/** 固定行业模板的数据定义：不支持未评审的任意图编辑。 */
export type NodeKind = "data" | "ai" | "human" | "qualityGroup" | "outputGroup";
export interface FlowNode {
  key: string;
  title: string;
  subtitle: string;
  kind: NodeKind;
  status: string;
}
export type Parameter = string | number | boolean | string[];
export type NodeConfig = Record<string, Parameter>;
export type WorkflowConfig = Record<string, NodeConfig>;
export interface PropertyField {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "multi" | "switch";
  options?: string[];
  localized?: boolean;
  min?: number;
  max?: number;
  step?: number;
}
export const nodes: FlowNode[] = [
  {
    key: "data-import",
    title: "dataImport",
    subtitle: "WH-City Fusion Dataset",
    kind: "data",
    status: "configured",
  },
  {
    key: "sensor-sync",
    title: "sensorSync",
    subtitle: "Camera · LiDAR · Radar",
    kind: "data",
    status: "configured",
  },
  {
    key: "ai-prelabel",
    title: "aiPrelabel",
    subtitle: "PointPillars-WH-City v2.1.3",
    kind: "ai",
    status: "running",
  },
  {
    key: "human-correction",
    title: "humanCorrection",
    subtitle: "点云一组 · SLA 8h",
    kind: "human",
    status: "waiting",
  },
  {
    key: "quality-check",
    title: "qualityCheck",
    subtitle: "完整性 + 时序一致性",
    kind: "qualityGroup",
    status: "waiting",
  },
  {
    key: "dataset-output",
    title: "datasetOutput",
    subtitle: "KITTI + nuScenes",
    kind: "outputGroup",
    status: "waiting",
  },
];
export const palette: { key: NodeKind | "control"; nodes: string[] }[] = [
  {
    key: "data",
    nodes: ["dataImport", "dataClean", "slice", "sample", "convert"],
  },
  { key: "ai", nodes: ["inference", "aiPrelabel", "hardCase", "augment"] },
  {
    key: "human",
    nodes: ["annotation", "humanCorrection", "review", "expertCheck"],
  },
  {
    key: "qualityGroup",
    nodes: ["qualityCheck", "modelQuality", "sampleCheck", "consistency"],
  },
  { key: "control", nodes: ["condition", "branch", "router", "retryNode"] },
  { key: "outputGroup", nodes: ["datasetOutput", "benchmark", "exportNode"] },
];
/** 创建字段时明确数值边界，保证撤销与导出使用同一类型。 */
function number(
  key: string,
  min: number,
  max: number,
  step = 1,
): PropertyField {
  return { key, label: key, type: "number", min, max, step };
}
/** 枚举的稳定值与标签分开；模型名、团队名等业务内容不翻译。 */
function select(
  key: string,
  options: string[],
  localized = false,
  multiple = false,
): PropertyField {
  return {
    key,
    label: key,
    type: multiple ? "multi" : "select",
    options,
    localized,
  };
}
/** 所有节点表单配置共享类型，避免把 DOM 表单值当作后端协议。 */
export const propertyFields: Record<string, PropertyField[]> = {
  data: [
    select("dataset", [
      "武汉城区多传感器路测数据集",
      "长三角高速 4D Tracking 数据集",
    ]),
    select("channels", ["Camera", "LiDAR", "Radar", "IMU"], false, true),
    number("tolerance", 0, 1000),
    select("missing", ["mark", "skip"], true),
  ],
  ai: [
    select("model", [
      "PointPillars-WH-City v2.1.3",
      "BEVFusion-MultiSensor v1.6.0",
    ]),
    number("confidence", 0, 1, 0.01),
    select(
      "classes",
      ["Car", "Pedestrian", "Cyclist", "Truck", "Bus"],
      false,
      true,
    ),
    select("lowConfidence", ["humanReview", "expertReview", "drop"], true),
    select("gpu", ["GPU Pool A · 8 × A100", "GPU Pool B · 4 × L40S"]),
    number("retry", 0, 5),
  ],
  human: [
    select("team", ["点云一组", "困难样本组"]),
    number("batch", 1, 10000),
    select("sla", ["4h", "8h", "24h"]),
    select("spec", ["AD-3D-BOX-SPEC v3.2"]),
    select("shortcuts", ["standard"], true),
  ],
  qualityGroup: [
    select("ruleset", ["3D Production Quality v2"]),
    number("sampleRate", 0, 100),
    { key: "intercept", label: "intercept", type: "switch" },
    select("rework", ["originalWorker", "expert"], true),
  ],
  outputGroup: [
    select("formats", ["KITTI", "nuScenes", "Waymo", "JSONL"], false, true),
    { key: "datasetVersion", label: "datasetVersion", type: "text" },
    select("outputStorage", ["OSS / production-datasets"]),
  ],
  execution: [
    number("timeout", 1, 1440),
    number("concurrency", 1, 20),
    select("failure", ["retryHuman", "stop", "skipError"], true),
    { key: "notification", label: "notification", type: "switch" },
    select("priority", ["high", "normal", "low"], true),
  ],
  output: [
    { key: "outputName", label: "outputName", type: "text" },
    select("retention", ["temporary", "projectPeriod", "permanent"], true),
    { key: "log", label: "log", type: "switch" },
  ],
};
/** 每个节点独立持有输入、策略和输出，切换节点时不重置用户配置。 */
export function initialConfig(): WorkflowConfig {
  const defaults: Record<NodeKind, NodeConfig> = {
    data: {
      dataset: "武汉城区多传感器路测数据集",
      channels: ["Camera", "LiDAR", "Radar"],
      tolerance: 20,
      missing: "mark",
    },
    ai: {
      model: "PointPillars-WH-City v2.1.3",
      confidence: 0.72,
      classes: ["Car", "Pedestrian", "Cyclist"],
      lowConfidence: "humanReview",
      gpu: "GPU Pool A · 8 × A100",
      retry: 3,
    },
    human: {
      team: "点云一组",
      batch: 200,
      sla: "8h",
      spec: "AD-3D-BOX-SPEC v3.2",
      shortcuts: "standard",
    },
    qualityGroup: {
      ruleset: "3D Production Quality v2",
      sampleRate: 20,
      intercept: true,
      rework: "originalWorker",
    },
    outputGroup: {
      formats: ["KITTI", "nuScenes"],
      datasetVersion: "WH-3D-TRAIN-v4",
      outputStorage: "OSS / production-datasets",
    },
  };
  return Object.fromEntries(
    nodes.map((node) => [
      node.key,
      {
        ...structuredClone(defaults[node.kind]),
        timeout: 30,
        concurrency: 4,
        failure: "retryHuman",
        notification: true,
        priority: "normal",
        outputName: `${node.key}_output`,
        retention: "projectPeriod",
        log: true,
      },
    ]),
  );
}
/** 纯函数校验，运行和导出均复用，不能只弹出固定成功提示。 */
export function validateConfig(config: WorkflowConfig): boolean {
  return nodes.every((node) =>
    [
      ...propertyFields[node.kind],
      ...propertyFields.execution,
      ...propertyFields.output,
    ].every((field) => {
      const value = config[node.key]?.[field.key];
      if (field.type === "number")
        return (
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= (field.min ?? 0) &&
          value <= (field.max ?? Infinity)
        );
      if (field.type === "switch") return typeof value === "boolean";
      if (field.type === "multi")
        return (
          Array.isArray(value) &&
          value.length > 0 &&
          value.every((v) => field.options?.includes(v))
        );
      if (field.type === "select")
        return typeof value === "string" && !!field.options?.includes(value);
      return typeof value === "string" && !!value.trim();
    }),
  );
}
