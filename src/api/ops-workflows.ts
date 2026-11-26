import { readMockStorage, compareAndSwapMockStorage } from "./mock-storage";
import utils from "@/utils";

export interface WorkflowNode {
  id: string;
  type: string;
  x: number;
  y: number;
  params: Record<string, string | number>;
}
export interface WorkflowLink {
  from: string;
  output: string;
  to: string;
  input: string;
}
export interface WorkflowGraph {
  nodes: WorkflowNode[];
  links: WorkflowLink[];
}
export interface WorkflowRecord {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  creator: string;
  enabled: boolean;
  graph: WorkflowGraph;
}
type WorkflowDraft = Pick<
  WorkflowRecord,
  "name" | "description" | "creator" | "graph"
> & { id?: string };
const key = "ops-workflows-v1";

/** 文件与构建内置样例都经过相同的结构校验，拒绝将损坏快照写回。 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 坐标必须是有限数，参数仅保存画布控件支持的字面值。 */
function isNode(value: unknown): value is WorkflowNode {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.type === "string" &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    isObject(value.params) &&
    Object.values(value.params).every(
      (v) => typeof v === "string" || Number.isFinite(v),
    )
  );
}

/** 端口用名称标识，重排节点或更新参数时连线仍能恢复。 */
function isLink(value: unknown): value is WorkflowLink {
  return (
    isObject(value) &&
    ["from", "output", "to", "input"].every((k) => typeof value[k] === "string")
  );
}

/** 验证列表元数据以及编辑页需要还原的完整图。 */
function isCollection(value: unknown): value is WorkflowRecord[] {
  return (
    Array.isArray(value) &&
    value.every(
      (r) =>
        isObject(r) &&
        ["id", "name", "description", "creator", "createdAt"].every(
          (k) => typeof r[k] === "string",
        ) &&
        typeof r.enabled === "boolean" &&
        isObject(r.graph) &&
        Array.isArray(r.graph.nodes) &&
        r.graph.nodes.every(isNode) &&
        Array.isArray(r.graph.links) &&
        r.graph.links.every(isLink),
    )
  );
}

/** 读取运维工作流，空存储返回空列表。 */
export async function listWorkflows(): Promise<WorkflowRecord[]> {
  return (await readMockStorage(key, isCollection)) ?? [];
}

/** 按列表 ID 加载编辑快照，已删除或未知 ID 返回 null。 */
export async function getWorkflow(id: string): Promise<WorkflowRecord | null> {
  return (await listWorkflows()).find((r) => r.id === id) ?? null;
}

/** 编辑、启停和删除都以读取时的快照为基线，避免覆盖并发修改。 */
async function updateCollection(
  change: (rows: WorkflowRecord[]) => WorkflowRecord[],
) {
  const current = await readMockStorage(key, isCollection);
  const next = change(current ?? []);
  if (!(await compareAndSwapMockStorage(key, current, next))) {
    throw new Error("Workflow collection changed during save");
  }
}

/** 创建默认停用的记录；编辑只替换可编辑字段，保留创建信息和当前启停值。 */
export async function saveWorkflow(
  draft: WorkflowDraft,
): Promise<WorkflowRecord> {
  const name = draft.name.trim();
  if (!name) throw new Error("Missing workflow name");
  const id = draft.id ?? `WF-${utils.createUUID()}`;
  // 复制 Vue 编辑态中的响应式数组和参数，静态预览也能安全保存独立快照。
  const graph = {
    nodes: draft.graph.nodes.map((n) => ({ ...n, params: { ...n.params } })),
    links: draft.graph.links.map((link) => ({ ...link })),
  };
  const fields = { name, description: draft.description.trim(), graph };
  let result: WorkflowRecord;
  await updateCollection((rows) => {
    if (!draft.id) {
      result = {
        id,
        ...fields,
        creator: draft.creator,
        createdAt: new Date().toISOString(),
        enabled: false,
      };
      return [result, ...rows];
    }
    const existing = rows.find((r) => r.id === id);
    if (!existing) throw new Error("Workflow no longer exists");
    result = { ...existing, ...fields };
    return rows.map((r) => (r.id === id ? result : r));
  });
  return result!;
}

/** 按 ID 修改启用状态；返回时写入已完成。 */
export async function setWorkflowEnabled(
  id: string,
  enabled: boolean,
): Promise<void> {
  await updateCollection((rows) => {
    if (!rows.some((r) => r.id === id))
      throw new Error("Workflow no longer exists");
    return rows.map((r) => (r.id === id ? { ...r, enabled } : r));
  });
}

/** 按 ID 删除整张工作流，多次确认同一删除结果一致。 */
export async function deleteWorkflow(id: string): Promise<void> {
  await updateCollection((rows) => rows.filter((r) => r.id !== id));
}
