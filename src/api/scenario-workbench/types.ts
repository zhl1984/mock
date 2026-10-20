export type DataAssetStatus = "ready" | "processing" | "warning";

export interface SceneDataAsset {
  key: string;
  name: string;
  description: string;
  modality: string;
  sensorCount: number;
  sampleCount: number;
  storage: string;
  completeness: number;
  status: DataAssetStatus;
  relatedProjects: number;
  createdAt: string;
  updatedAt: string;
}

export type SceneProjectStatus =
  | "pending"
  | "running"
  | "reviewing"
  | "completed"
  | "paused";

export interface SceneProject {
  key: string;
  name: string;
  solution: string;
  dataScale: string;
  workflow: string;
  quality: number;
  owner: string;
  progress: number;
  status: SceneProjectStatus;
  updatedAt: string;
}

export type SceneTaskStatus =
  | "pending"
  | "annotating"
  | "reviewing"
  | "rejected"
  | "completed";

export interface SceneTask {
  key: string;
  name: string;
  type: string;
  project: string;
  assignee: string;
  quantity: number;
  progress: number;
  status: SceneTaskStatus;
  deadline: string;
  createdAt: string;
}

export type WorkflowStatus = "running" | "completed" | "warning" | "failed";

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  nodes: string[];
  version: string;
  usageCount: number;
  type: string;
  project: string;
  lastRun: string;
  status: WorkflowStatus;
  successRate: number;
  updatedAt: string;
}

export type ModelStatus = "available" | "training" | "validating";

export interface SceneModel {
  key: string;
  name: string;
  task: string;
  framework: string;
  version: string;
  metric: string;
  productionVersion: boolean;
  deployment: string;
  relatedWorkflow: string;
  status: ModelStatus;
  updatedAt: string;
}

export type EvaluationStatus = "running" | "completed" | "failed";

export interface SceneEvaluation {
  key: string;
  name: string;
  model: string;
  dataset: string;
  metric: string;
  score: string;
  threshold: string;
  status: EvaluationStatus;
  createdAt: string;
}

export interface ProductionSolution {
  key: string;
  name: string;
  subtitle: string;
  description: string;
  tags: string[];
  nodes: string[];
  estimatedDuration: string;
  usageCount: number;
  status: "recommended" | "stable";
}

/** 可导航模块，编辑器使用独立路由。 */
export type ModuleKey =
  | "overview"
  | "assets"
  | "workflows"
  | "models"
  | "evaluations"
  | "projects"
  | "tasks";
export type ResourceModule = Exclude<ModuleKey, "overview">;
export interface Metric {
  label: string;
  value: number;
  detail: string;
  suffix?: string;
  precision?: number;
  path?: ModuleKey;
}
