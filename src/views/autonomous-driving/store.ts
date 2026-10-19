import { reactive } from "vue";
import {
  sceneDataAssets,
  sceneProjects,
  sceneTasks,
  sceneModels,
  sceneEvaluations,
  workflowTemplates,
} from "./mock";
/** 独立演示会话：切换路由不丢失编辑，刷新恢复原型样例，不持久化用户账号信息。 */
export const demo = reactive({
  assets: structuredClone(sceneDataAssets),
  projects: structuredClone(sceneProjects),
  tasks: structuredClone(sceneTasks),
  models: structuredClone(sceneModels),
  evaluations: structuredClone(sceneEvaluations),
  workflows: structuredClone(workflowTemplates),
});
// 分配策略属于当前演示会话，重新打开配置时回显，不写入平台。
export const assignmentStrategy = reactive({ team: "点云一组" });
export type FormValues = Record<string, string | string[]>;
/** 输入框和多选枚举转换为可展示的原始字符串，表单校验另行处理。 */
export function textValue(values: FormValues, key: string): string {
  const value = values[key];
  return Array.isArray(value) ? value.join(" + ") : (value ?? "").trim();
}
/** 使用当前会话新增演示记录，不伪装成服务器创建。 */
export function createDemo(kind: string, values: FormValues): void {
  const key = crypto.randomUUID(),
    name = textValue(values, "name"),
    now = new Date().toLocaleString("zh-CN");
  // 各实体仅补齐本地演示字段，不臆造后端 ID 或接口结构。
  if (kind === "assets")
    demo.assets.unshift({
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
    demo.projects.unshift({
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
    demo.models.unshift({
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
    demo.evaluations.unshift({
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
}
/** 在字段值中匹配关键词，不改变原始业务数据。 */
export function matches(record: object, query: string): boolean {
  const term = query.trim().toLocaleLowerCase("zh-CN");
  return (
    !term ||
    Object.values(record).some((value) =>
      String(value).toLocaleLowerCase("zh-CN").includes(term),
    )
  );
}
