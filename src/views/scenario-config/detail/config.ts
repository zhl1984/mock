import { computed } from "vue";
import type {
  SceneModel,
  ResourceModule,
} from "@/api/scenario-workbench/types";
import { useText } from "./useText";

export interface Field {
  key: string;
  label: string;
  options?: { value: string; label: string }[];
  multiple?: boolean;
}
export const moduleTitles: Record<
  ResourceModule,
  {
    overview: string;
    list: string;
    create: string;
    secondary: string;
    category?: string;
  }
> = {
  assets: {
    overview: "assetOverview",
    list: "assetList",
    create: "import",
    secondary: "createAsset",
    category: "modality",
  },
  workflows: {
    overview: "workflowOverview",
    list: "workflowList",
    create: "createWorkflow",
    secondary: "templates",
    category: "type",
  },
  models: {
    overview: "modelOverview",
    list: "modelList",
    create: "register",
    secondary: "deployments",
    category: "deployment",
  },
  projects: {
    overview: "projectOverview",
    list: "projectList",
    create: "createProject",
    secondary: "columns",
  },
  evaluations: {
    overview: "evaluationOverview",
    list: "evaluationList",
    create: "evaluate",
    secondary: "datasets",
  },
  tasks: {
    overview: "taskOverview",
    list: "taskList",
    create: "",
    secondary: "strategy",
    category: "type",
  },
};
export const tableFields: Record<string, string[]> = {
  projects: [
    "name",
    "solution",
    "dataScale",
    "workflow",
    "quality",
    "owner",
    "progress",
    "status",
    "updatedAt",
  ],
  tasks: [
    "name",
    "type",
    "project",
    "assignee",
    "quantity",
    "progress",
    "status",
  ],
  evaluations: [
    "name",
    "model",
    "dataset",
    "metric",
    "score",
    "threshold",
    "status",
    "createdAt",
  ],
};
/** 状态筛选包含该模块所有可用状态，新增草稿也能立即筛选。 */
export const moduleStatuses: Record<ResourceModule, string[]> = {
  assets: ["ready", "processing", "warning"],
  workflows: ["running", "completed", "warning", "failed"],
  models: ["available", "training", "validating"],
  projects: ["pending", "running", "reviewing", "completed", "paused"],
  tasks: ["pending", "annotating", "reviewing", "rejected", "completed"],
  evaluations: ["running", "completed", "failed"],
};
export const statusColors: Record<string, string> = {
  ready: "success",
  processing: "processing",
  warning: "warning",
  pending: "default",
  running: "processing",
  reviewing: "warning",
  completed: "success",
  paused: "default",
  annotating: "processing",
  rejected: "error",
  failed: "error",
  available: "success",
  validating: "warning",
  training: "processing",
};
/** 枚举来自源原型样例；不从业务文案反推出后端协议。 */
export function options(values: string[]): { value: string; label: string }[] {
  return values.map((value) => ({ value, label: value }));
}
/** 表单配置与语言包绑定，保留切换语言后的标签响应性。 */
export function useFormFields(models: () => SceneModel[]) {
  const { tr } = useText();
  const fields = computed<Record<string, Field[]>>(() => ({
    assets: [
      { key: "name", label: tr("name") },
      {
        key: "modality",
        label: tr("modality"),
        multiple: true,
        options: options(["Camera", "LiDAR", "Radar", "IMU"]),
      },
      { key: "source", label: tr("source") },
    ],
    projects: [
      { key: "name", label: tr("name") },
      {
        key: "solution",
        label: tr("solution"),
        options: options([
          "多传感器 3D 目标检测",
          "4D Tracking",
          "BEV / Occupancy",
          "Hard Case 数据闭环",
        ]),
      },
      {
        key: "owner",
        label: tr("owner"),
        options: options(["赵敏", "李明远", "周辰", "徐静"]),
      },
    ],
    models: [
      { key: "name", label: tr("name") },
      {
        key: "task",
        label: tr("task"),
        options: options([
          "3D 目标检测预标注",
          "Camera + LiDAR 融合检测",
          "4D Tracking 初始化",
          "3D Occupancy 预标注",
        ]),
      },
      {
        key: "framework",
        label: tr("framework"),
        options: options([
          "MMDetection3D",
          "PyTorch",
          "ONNX Runtime",
          "TensorRT",
        ]),
      },
      { key: "version", label: tr("version") },
    ],
    evaluations: [
      { key: "name", label: tr("name") },
      {
        key: "model",
        label: tr("model"),
        options: options(models().map((m) => `${m.name} ${m.version}`)),
      },
      {
        key: "dataset",
        label: tr("dataset"),
        options: options([
          "WH-GoldenSet v4",
          "Fusion-Benchmark v2",
          "Highway-TrackingSet v3",
          "Occ-HardCase v1",
        ]),
      },
      {
        key: "metric",
        label: tr("metric"),
        options: options(["mAP", "NDS", "AMOTA", "mIoU"]),
      },
    ],
    assign: [
      {
        key: "assignee",
        label: tr("team"),
        options: options([
          "点云一组",
          "高级质检组",
          "困难样本组",
          "分割二组",
          "视觉审核组",
        ]),
      },
    ],
    strategy: [
      {
        key: "team",
        label: tr("team"),
        options: options(["点云一组", "困难样本组"]),
      },
    ],
  }));
  return fields;
}
