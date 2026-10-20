import { readMockStorage, writeMockStorage } from "../mock-storage";
import { getScenarioWorkflowApi } from "./index";

/** 工作流参数仅含 JSON 基础值，独立于编辑器组件和响应式状态。 */
export type WorkflowParameters = Record<
  string,
  Record<string, string | number | boolean | string[]>
>;

/** 校验节点参数结构，避免损坏缓存使编辑器读取属性时崩溃。 */
function isParameters(value: unknown): value is WorkflowParameters {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  return Object.values(value).every((node: unknown) => {
    if (typeof node !== "object" || node === null || Array.isArray(node))
      return false;
    return Object.values(node).every(
      (parameter: unknown) =>
        typeof parameter === "string" ||
        typeof parameter === "boolean" ||
        (typeof parameter === "number" && Number.isFinite(parameter)) ||
        (Array.isArray(parameter) &&
          parameter.every((item) => typeof item === "string")),
    );
  });
}

/** 参数按场景与流程隔离，不能由其他场景或新建同名流程继承。 */
function configKey(id: number, key: string): string {
  return `scenario-workflow-config-v1:${id}:${key}`;
}

/** 读取已保存配置；首先校验场景归属，无记录由编辑器加载默认参数。 */
export async function getWorkflowConfigApi(
  id: number,
  key: string,
): Promise<WorkflowParameters | null> {
  await getScenarioWorkflowApi(id, key);
  return readMockStorage(configKey(id, key), isParameters);
}

/** 保存业务参数快照；归属或存储失败向页面抛错，不改变当前编辑草稿。 */
export async function saveWorkflowConfigApi(
  id: number,
  key: string,
  config: WorkflowParameters,
): Promise<void> {
  await getScenarioWorkflowApi(id, key);
  if (!isParameters(config)) throw new Error("Invalid workflow parameters");
  await writeMockStorage(configKey(id, key), config);
}
