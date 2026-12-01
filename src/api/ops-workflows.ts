import { readMockStorage, compareAndSwapMockStorage } from "./mock-storage";
import utils from "@/utils";
import { remoteRequest } from "./semantic-search/remote";

export const pilotWorkflowId = "WF-1002";
export const pilotWorkflowEnabled = __WF1002_LOCAL__;
export const workflowExecutionEnabled = __WORKFLOW_EXECUTION__;
const pilotPath = "/workflows/WF-1002";

export interface PilotModel {
  model: string;
  revision: string;
  input: "image" | "text";
}

export interface WorkflowPort {
  id: string;
  name: string;
  kind: string;
  required?: boolean;
  multiple?: boolean;
}
export interface WorkflowCustom {
  name: string;
  category: string;
  method: string;
  target: string;
  parameters: string;
  mapping: string;
  inputs: WorkflowPort[];
  outputs: WorkflowPort[];
}

export interface WorkflowNode {
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  params: Record<string, string | number>;
  custom?: WorkflowCustom;
  bindings?: {
    sources: Record<string, string>;
    literals: Record<string, string>;
    resources: Record<string, string>;
    datasets?: string[];
  };
}
export interface WorkflowLink {
  from: string;
  output: string;
  to: string;
  input: string;
}
export interface WorkflowGraph {
  editor?: "node-config";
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
  pilot?: {
    activeVersion: number | null;
    activeWorkflowId?: string | null;
    canRollback: boolean;
    sceneId: number;
    models: PilotModel[];
  };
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

/** Accept incomplete drafts while checking the saved shape and stable port identity. */
function isCustom(value: unknown): value is WorkflowCustom {
  return (
    isObject(value) &&
    ["name", "category", "method", "target", "parameters", "mapping"].every(
      (key) => typeof value[key] === "string",
    ) &&
    [value.inputs, value.outputs].every(
      (ports) =>
        Array.isArray(ports) &&
        ports.every(
          (port: unknown) =>
            isObject(port) &&
            typeof port.id === "string" &&
            typeof port.name === "string" &&
            typeof port.kind === "string" &&
            (port.required === undefined ||
              typeof port.required === "boolean") &&
            (port.multiple === undefined || typeof port.multiple === "boolean"),
        ) &&
        new Set(ports.map((port: WorkflowPort) => port.id)).size ===
          ports.length,
    )
  );
}

/** 坐标必须是有限数；旧记录可省略卡片尺寸。 */
function isNode(value: unknown): value is WorkflowNode {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.type === "string" &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    (value.width === undefined ||
      (typeof value.width === "number" &&
        Number.isFinite(value.width) &&
        value.width > 0)) &&
    (value.height === undefined ||
      (typeof value.height === "number" &&
        Number.isFinite(value.height) &&
        value.height > 0)) &&
    isObject(value.params) &&
    (value.custom === undefined || isCustom(value.custom)) &&
    (value.bindings === undefined || isBindings(value.bindings)) &&
    Object.values(value.params).every(
      (v) => typeof v === "string" || Number.isFinite(v),
    )
  );
}

/** The node configuration editor stores resource choices separately from scalar parameters. */
function isBindings(
  value: unknown,
): value is NonNullable<WorkflowNode["bindings"]> {
  return (
    isObject(value) &&
    [value.sources, value.literals, value.resources].every(
      (entry) =>
        isObject(entry) &&
        Object.values(entry).every((item) => typeof item === "string"),
    ) &&
    (value.datasets === undefined ||
      (Array.isArray(value.datasets) &&
        value.datasets.every((id) => typeof id === "string")))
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
        (r.graph.editor === undefined || r.graph.editor === "node-config") &&
        Array.isArray(r.graph.nodes) &&
        r.graph.nodes.every(isNode) &&
        Array.isArray(r.graph.links) &&
        r.graph.links.every(isLink),
    )
  );
}

/** 读取运维工作流，空存储返回空列表。 */
export async function listWorkflows(): Promise<WorkflowRecord[]> {
  const rows = ((await readMockStorage(key, isCollection)) ?? []).map((row) => {
    if (row.id !== pilotWorkflowId) return row;
    // Previous local drafts included dedicated replay nodes and fixture inputs.
    const nodes = row.graph.nodes
      .filter(
        ({ type }) =>
          !["RerankValidationPrompt", "RerankValidationCaption"].includes(type),
      )
      .map((node) =>
        node.type === "RerankValidationSource" ? { ...node, params: {} } : node,
      );
    const ids = new Set(nodes.map(({ id }) => id));
    return {
      ...row,
      graph: {
        nodes,
        links: row.graph.links.filter(
          ({ from, to }) => ids.has(from) && ids.has(to),
        ),
      },
    };
  });
  if (!pilotWorkflowEnabled) return rows;
  const { draft, ...pilot } = await remoteRequest<
    NonNullable<WorkflowRecord["pilot"]> & { draft: WorkflowDraft | null }
  >("GET", pilotPath);
  return rows.map((row) => {
    const legacy = row.id === pilotWorkflowId;
    const active = (pilot.activeWorkflowId ?? pilotWorkflowId) === row.id;
    const usesRerank =
      pilot.activeWorkflowId !== undefined &&
      row.graph.nodes.some(({ type }) => type === "WorkflowRerank");
    if (!legacy && !usesRerank && !active) return row;
    return {
      ...row,
      ...(legacy ? draft : null),
      id: row.id,
      pilot: {
        ...pilot,
        activeVersion: active ? pilot.activeVersion : null,
        canRollback: active && pilot.canRollback,
      },
    };
  });
}

/** 发布当前服务端草稿，或将试点生效指针恢复到上一个版本。 */
export async function applyPilotWorkflow(
  action: "publish" | "rollback",
  record: WorkflowRecord,
) {
  const workflow =
    action === "publish" && record.id !== pilotWorkflowId
      ? {
          id: record.id,
          name: record.name,
          description: record.description,
          graph: record.graph,
        }
      : undefined;
  await remoteRequest("POST", pilotPath, {
    action,
    workflow,
    ...(action === "rollback" && { workflowId: record.id }),
  });
}

/** Read enabled rerankers from the same service registry used by the pilot. */
export async function listPilotModels(): Promise<PilotModel[] | undefined> {
  if (!pilotWorkflowEnabled) return undefined;
  const result = await remoteRequest<{ models: PilotModel[] }>(
    "GET",
    pilotPath,
  );
  if (!Array.isArray(result?.models))
    throw new Error("Rerank models unavailable");
  return result.models;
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
    ...(draft.graph.editor && { editor: draft.graph.editor }),
    nodes: draft.graph.nodes.map(copyWorkflowNode),
    links: draft.graph.links.map((link) => ({ ...link })),
  };
  const fields = { name, description: draft.description.trim(), graph };
  if (id === pilotWorkflowId && pilotWorkflowEnabled) {
    await remoteRequest("PUT", pilotPath, {
      ...fields,
      creator: draft.creator,
    });
    const saved = await getWorkflow(id);
    if (!saved) throw new Error("Workflow no longer exists");
    return saved;
  }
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

/** Create an independent copy even when the editor supplied reactive proxies. */
export function copyWorkflowNode(node: WorkflowNode): WorkflowNode {
  const { custom } = node;
  return {
    ...node,
    params: { ...node.params },
    ...(node.bindings && {
      bindings: {
        sources: { ...node.bindings.sources },
        literals: { ...node.bindings.literals },
        resources: { ...node.bindings.resources },
        ...(node.bindings.datasets && {
          datasets: [...node.bindings.datasets],
        }),
      },
    }),
    ...(custom && {
      custom: {
        ...custom,
        inputs: custom.inputs.map((port) => ({ ...port })),
        outputs: custom.outputs.map((port) => ({ ...port })),
      },
    }),
  };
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
