import { readMockStorage, writeMockStorage } from "../mock-storage";
import { isWorkbenchData } from "./storage";
import { getScenarioDesignDetailApi } from "@/api/scenario-design";
import {
  sceneDataAssets,
  sceneProjects,
  sceneTasks,
  sceneModels,
  sceneEvaluations,
  workflowTemplates,
  productionSolutions,
} from "./mock";
import type {
  SceneDataAsset,
  SceneProject,
  SceneTask,
  SceneModel,
  SceneEvaluation,
  WorkflowTemplate,
  ResourceModule,
} from "./types";

export type FormValues = Record<string, string | string[]>;
export type CreatableModule = "assets" | "projects" | "models" | "evaluations";
export interface WorkbenchData {
  assets: SceneDataAsset[];
  projects: SceneProject[];
  tasks: SceneTask[];
  models: SceneModel[];
  evaluations: SceneEvaluation[];
  workflows: WorkflowTemplate[];
  assignmentTeam: string;
}
// 仅 UI 设计使用：按场景保存资源，不写生产接口或用户凭证。
const storageKey = (id: number): string => `scenario-workbench-v1:${id}`;

/** 查询场景资源并统一旧复审类型；只有原始自动驾驶场景预置样例。 */
export async function getWorkbenchApi(id: number): Promise<WorkbenchData> {
  const scene = await getScenarioDesignDetailApi(id);
  const stored = await readMockStorage(storageKey(id), isWorkbenchData);
  // 限制种子到原始自动驾驶场景，避免新建同名场景继承旧业务数据。
  const seeded = scene.id === 1 && scene.name === "自动驾驶";
  const data: WorkbenchData = stored ?? {
    assets: seeded ? structuredClone(sceneDataAssets) : [],
    projects: seeded ? structuredClone(sceneProjects) : [],
    tasks: seeded ? structuredClone(sceneTasks) : [],
    models: seeded ? structuredClone(sceneModels) : [],
    evaluations: seeded ? structuredClone(sceneEvaluations) : [],
    workflows: seeded ? structuredClone(workflowTemplates) : [],
    assignmentTeam: "点云一组",
  };
  // 兼容已保存的设计数据，列表、详情和类型筛选共用同一审核类型。
  data.tasks = data.tasks.map((task) =>
    ["质检", "返工", "专家复核"].includes(task.type)
      ? { ...task, type: "审核" }
      : task,
  );
  return data;
}

/** 编辑器只接受存在且属于指定场景的流程，防止直接地址串入其他场景。 */
export async function getScenarioWorkflowApi(
  id: number,
  key: string,
): Promise<WorkflowTemplate> {
  const data = await getWorkbenchApi(id);
  const workflow = data.workflows.find((row) => row.key === key);
  if (!workflow) throw new Error("Workflow does not belong to this scenario");
  return workflow;
}

/** 读取表单原值；多模态数组转换为样例中使用的展示形式。 */
export function textValue(values: FormValues, key: string): string {
  const value = values[key];
  return Array.isArray(value) ? value.join(" + ") : (value ?? "").trim();
}

/** 创建本地资源，参数为前端表单值，返回更新后的场景资源快照。 */
export async function createResourceApi(
  id: number,
  kind: CreatableModule,
  values: FormValues,
): Promise<WorkbenchData> {
  const required = {
    assets: ["name", "modality", "source"],
    projects: ["name", "solution", "owner"],
    models: ["name", "task", "framework", "version"],
    evaluations: ["name", "model", "dataset", "metric"],
  };
  // API 同样校验必填，避免独立调用绕过表单写入不完整记录。
  if (required[kind].some((key) => !textValue(values, key)))
    throw new Error("Required resource field");
  const data = await getWorkbenchApi(id);
  const key = crypto.randomUUID(),
    name = textValue(values, "name"),
    now = new Date().toLocaleString("zh-CN");
  if (kind === "assets")
    data.assets.unshift({
      key,
      name,
      description: textValue(values, "source"),
      modality: textValue(values, "modality"),
      sensorCount: 0,
      sampleCount: 0,
      storage: "0 GB",
      completeness: 0,
      status: "processing",
      relatedProjects: 0,
      createdAt: now,
      updatedAt: now,
    });
  if (kind === "projects")
    data.projects.unshift({
      key,
      name,
      solution: textValue(values, "solution"),
      owner: textValue(values, "owner"),
      dataScale: "0",
      workflow: "—",
      quality: 0,
      progress: 0,
      status: "pending",
      updatedAt: now,
    });
  if (kind === "models")
    data.models.unshift({
      key,
      name,
      task: textValue(values, "task"),
      framework: textValue(values, "framework"),
      version: textValue(values, "version"),
      metric: "—",
      productionVersion: false,
      deployment: "未部署",
      relatedWorkflow: "—",
      status: "validating",
      updatedAt: now,
    });
  if (kind === "evaluations")
    data.evaluations.unshift({
      key,
      name,
      model: textValue(values, "model"),
      dataset: textValue(values, "dataset"),
      metric: textValue(values, "metric"),
      score: "—",
      threshold: "—",
      status: "running",
      createdAt: now,
    });
  await writeMockStorage(storageKey(id), data);
  return structuredClone(data);
}

/** 分配单个任务团队；仅修改指定场景的目标记录，返回新快照。 */
export async function assignTaskApi(
  id: number,
  key: string,
  team: string,
): Promise<WorkbenchData> {
  const data = await getWorkbenchApi(id);
  const task = data.tasks.find((row) => row.key === key);
  if (!task || !team.trim()) throw new Error("Invalid task assignment");
  task.assignee = team.trim();
  await writeMockStorage(storageKey(id), data);
  return structuredClone(data);
}

/** 保存本地分配策略，只处理尚未分配的任务，保留已有安排。 */
export async function setAssignmentStrategyApi(
  id: number,
  team: string,
): Promise<WorkbenchData> {
  const data = await getWorkbenchApi(id);
  if (!team.trim()) throw new Error("Assignment team required");
  data.assignmentTeam = team.trim();
  data.tasks = data.tasks.map((task) =>
    ["待分配", "—"].includes(task.assignee)
      ? { ...task, assignee: team.trim() }
      : task,
  );
  await writeMockStorage(storageKey(id), data);
  return structuredClone(data);
}

/** 确认后模拟运行/部署，不触发生产任务，返回更新后的资源快照。 */
export async function executeResourceApi(
  id: number,
  kind: "models" | "workflows",
  key: string,
): Promise<WorkbenchData> {
  const data = await getWorkbenchApi(id);
  if (kind === "models") {
    const model = data.models.find((row) => row.key === key);
    if (!model) throw new Error("Model not found");
    model.deployment = "灰度验证";
    model.status = "validating";
  } else {
    const flow = data.workflows.find((row) => row.key === key);
    if (!flow) throw new Error("Workflow not found");
    flow.status = "running";
  }
  await writeMockStorage(storageKey(id), data);
  return structuredClone(data);
}

/** 从已知行业模板复制本地草稿，不覆盖模板本身或已有流程。 */
export async function useTemplateApi(
  id: number,
  key: string,
): Promise<WorkbenchData> {
  const template = productionSolutions.find((row) => row.key === key);
  if (!template) throw new Error("Template not found");
  const data = await getWorkbenchApi(id);
  data.workflows.unshift({
    key: crypto.randomUUID(),
    name: template.name,
    description: template.description,
    nodes: [...template.nodes],
    version: "v0.1",
    usageCount: 0,
    type: template.subtitle,
    project: "—",
    lastRun: "—",
    status: "warning",
    successRate: 0,
    updatedAt: new Date().toLocaleString("zh-CN"),
  });
  await writeMockStorage(storageKey(id), data);
  return structuredClone(data);
}

/** 搜索只读取业务原值，翻译与格式化不影响查询条件。 */
export function matchesResource(
  record: WorkbenchData[ResourceModule][number],
  query: string,
): boolean {
  const term = query.trim().toLocaleLowerCase("zh-CN");
  return (
    !term ||
    Object.values(record).some((value) =>
      String(value).toLocaleLowerCase("zh-CN").includes(term),
    )
  );
}
