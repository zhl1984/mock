import { compareAndSwapMockStorage, readMockStorage } from "@/api/mock-storage";
import { getLlmProjectStatusMap } from "@/api/llm-image-project/project-status";
import {
  projectDesignSeeds,
  embodiedProjectDesignSeed,
  embodiedOpenProjectDesignSeed,
} from "@/api/project-design-seed";
import type { ProjectListItem } from "@/api/project";
import type { ProjectDetailDisplay } from "@/views/project-management/types";
import { saveProjectWithPromptTemplate } from "@/api/prompt-templates";
import { additionalProjectDetails } from "@/mock/projects/additional-projects";
import { useUserStore } from "@/stores/user";

const STORAGE_KEY = "project-design-v1";
interface ProjectDesignSnapshot {
  rows: ProjectListItem[];
  createdDetails: ProjectDetailDisplay[];
  nextId: number;
  supplementalSamplesAdded?: true;
}

/** 只接收项目列表契约，空列表有效，避免损坏记录静默恢复为样例。 */
function isProjectRow(value: unknown): value is ProjectListItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    [
      item.projectId,
      item.annotationTypeId,
      item.dataCount,
      item.batchSize,
    ].every((value) => typeof value === "number" && Number.isFinite(value)) &&
    [item.projectCode, item.projectName, item.deadline].every(
      (value) => typeof value === "string",
    ) &&
    (item.projectDesc === null || typeof item.projectDesc === "string") &&
    typeof item.iterationEnabled === "boolean" &&
    ["PROCESSING", "RUNNING", "COMPLETED", "FAILED"].includes(
      String(item.projectStatus),
    )
  );
}

/** 新建详情需保留成员、模型配置和数据来源，不从列表推测已保存配置。 */
function isCreatedDetail(value: unknown): value is ProjectDetailDisplay {
  if (!isProjectRow(value)) return false;
  const detail = value as unknown as Record<string, unknown>;
  return (
    typeof detail.projectDesc === "string" &&
    [detail.ownerUserId, detail.sceneId, detail.datasetId].every(
      (value) => typeof value === "number" && Number.isFinite(value),
    ) &&
    typeof detail.dataType === "string" &&
    (detail.annotatorUserIds === undefined ||
      isMemberIds(detail.annotatorUserIds)) &&
    (detail.qualityUserIds === undefined ||
      isMemberMap(detail.qualityUserIds)) &&
    (detail.memberNames === undefined ||
      (isRecord(detail.memberNames) &&
        Object.values(detail.memberNames).every(
          (name) => typeof name === "string",
        ))) &&
    (detail.startDate === undefined || typeof detail.startDate === "string") &&
    (detail.embodiedMode === undefined ||
      detail.embodiedMode === "sop" ||
      detail.embodiedMode === "open-vocabulary") &&
    (detail.projectType === undefined ||
      typeof detail.projectType === "string") &&
    (detail.datasetName === undefined ||
      typeof detail.datasetName === "string") &&
    (detail.labelTemplate === undefined ||
      (isRecord(detail.labelTemplate) &&
        typeof detail.labelTemplate.name === "string" &&
        (detail.labelTemplate.id === undefined ||
          (typeof detail.labelTemplate.id === "string" &&
            detail.labelTemplate.id.trim().length > 0)) &&
        ["yes", "no"].includes(String(detail.labelTemplate.modelMatch)))) &&
    (detail.qualityPlan === undefined ||
      (isRecord(detail.qualityPlan) &&
        typeof detail.qualityPlan.name === "string" &&
        typeof detail.qualityPlan.levelCount === "number")) &&
    (detail.iterationConfig == null ||
      (isRecord(detail.iterationConfig) &&
        typeof detail.iterationConfig.targetAccuracy === "number" &&
        typeof detail.iterationConfig.maxRounds === "number"))
  );
}

/** 只把普通对象当作配置映射，不接受数组或空值。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 成员结构用于详情表单，恢复前保证编号数组可安全复制。 */
function isMemberIds(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === "number" && Number.isFinite(id))
  );
}

/** 各审核层级独立保留，拒绝把任意对象当作成员分配。 */
function isMemberMap(value: unknown): value is Record<string, number[]> {
  return isRecord(value) && Object.values(value).every(isMemberIds);
}

/** 持久化使用同一快照更新列表与新建详情，避免列表与详情部分写入。 */
function isSnapshot(value: unknown): value is ProjectDesignSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const snapshot = value as Record<string, unknown>;
  return (
    Array.isArray(snapshot.rows) &&
    snapshot.rows.every(isProjectRow) &&
    Array.isArray(snapshot.createdDetails) &&
    snapshot.createdDetails.every(isCreatedDetail) &&
    typeof snapshot.nextId === "number" &&
    Number.isSafeInteger(snapshot.nextId) &&
    snapshot.nextId > 9007
  );
}

/** 首次无项目文件记录才提供源码样例，每次读取返回独立快照供调用方使用。 */
async function readSnapshot(
  stored = readMockStorage(STORAGE_KEY, isSnapshot),
): Promise<ProjectDesignSnapshot> {
  const snapshot = structuredClone(
    (await stored) ?? {
      rows: projectDesignSeeds,
      createdDetails: [
        embodiedOpenProjectDesignSeed,
        embodiedProjectDesignSeed,
      ],
      nextId: 9013,
    },
  );
  // Upgrade the original demo identity only; preserve deletions and user edits.
  for (const row of [...snapshot.rows, ...snapshot.createdDetails]) {
    if (row.projectCode !== "PJ202609230001") continue;
    if (row.projectName === "医学影像项目") {
      row.projectName = "道路2D项目";
    }
    if (row.projectDesc === "医学影像目标检测任务") {
      row.projectDesc = "城市道路2D图片标注";
    }
  }
  // 只扩充初始样例一次；已删除的项目不会在后续读取中重新出现。
  if (!snapshot.supplementalSamplesAdded) {
    const existingCodes = new Set(snapshot.rows.map((row) => row.projectCode));
    const supplemental = additionalProjectDetails.filter(
      (detail) => !existingCodes.has(detail.projectCode),
    );
    snapshot.rows.push(...supplemental);
    snapshot.createdDetails.push(...supplemental);
    snapshot.supplementalSamplesAdded = true;
  }
  return snapshot;
}

/** 保存前校验读取版本，阻止其他标签页的旧快照覆盖删除结果。 */
async function changeSnapshot<T>(
  update: (snapshot: ProjectDesignSnapshot) => T,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stored = readMockStorage(STORAGE_KEY, isSnapshot);
    const snapshot = await readSnapshot(stored);
    const result = update(snapshot);
    if (await compareAndSwapMockStorage(STORAGE_KEY, await stored, snapshot))
      return result;
  }
  throw new Error("项目数据已更新，请重试");
}

/** 返回未应用状态覆盖的项目列表记录，供详情校验和描述回显。 */
export async function getProjectDesignRow(
  projectCode: string,
): Promise<ProjectListItem | undefined> {
  return (await readSnapshot()).rows.find(
    (row) => row.projectCode === projectCode,
  );
}

/** 将描述写入列表和新建详情共用的快照，空字符串代表清空。 */
export async function saveProjectDesignDescription(
  projectCode: string,
  description: string,
): Promise<void> {
  await changeSnapshot((snapshot) => {
    const row = snapshot.rows.find((item) => item.projectCode === projectCode);
    if (!row) throw new Error("未找到项目");
    row.projectDesc = description;
    const detail = snapshot.createdDetails.find(
      (item) => item.projectCode === projectCode,
    );
    if (detail) detail.projectDesc = description;
  });
}

/**
 * 返回项目文件已保存的设计列表，不影响真实项目 API。
 * 返回独立副本，调用方排序和展示格式化不会修改存储中的原始数据。
 */
export async function getProjectDesignRows(): Promise<ProjectListItem[]> {
  const rows = (await readSnapshot()).rows;
  const statuses = await getLlmProjectStatusMap();
  return rows.map((row) =>
    statuses.has(row.projectCode)
      ? { ...row, projectStatus: statuses.get(row.projectCode)! }
      : row,
  );
}

/**
 * 保存新建页已校验的完整配置，返回包含编号和初始状态的详情。
 * 同一快照递增编号，全部删除后仍不复用旧项目的任务及编辑草稿标识。
 * 存储错误直接抛出，页面保留表单；不发送真实创建项目请求。
 */
export async function createProjectDesign(
  detail: Omit<
    ProjectDetailDisplay,
    "projectId" | "projectCode" | "projectStatus"
  >,
): Promise<ProjectDetailDisplay> {
  const config = detail.llmImage;
  if (!config?.promptTemplate) return persistProjectDesign(detail);
  const merchantId = useUserStore().user?.merchantId ?? null;
  // The numeric identifier is unique within the template's merchant only.
  if (config.workflow)
    return persistProjectDesign({
      ...detail,
      llmImage: {
        ...config,
        promptTemplate: { ...config.promptTemplate, merchantId },
      },
    });
  return saveProjectWithPromptTemplate(
    config.promptTemplate.id,
    config.prompt,
    ({ id, name }) =>
      persistProjectDesign({
        ...detail,
        llmImage: { ...config, promptTemplate: { id, name, merchantId } },
      }),
  );
}

/** 写入项目编号、列表和详情，供传统创建与模板项目共同使用。 */
async function persistProjectDesign(
  detail: Parameters<typeof createProjectDesign>[0],
): Promise<ProjectDetailDisplay> {
  return changeSnapshot((snapshot) => {
    const created: ProjectDetailDisplay = {
      ...detail,
      projectId: snapshot.nextId,
      projectCode: `PJLOCAL${snapshot.nextId}`,
      projectStatus: "PROCESSING",
    };
    snapshot.nextId += 1;
    snapshot.rows.unshift(created);
    snapshot.createdDetails.push(created);
    return structuredClone(created);
  });
}

/** 仅有效项目详情构成删除拦截，历史任务继续持有独立正文。 */
export async function hasProjectPromptTemplate(id: string): Promise<boolean> {
  const merchantId = useUserStore().user?.merchantId ?? null;
  return (await readSnapshot()).createdDetails.some(({ llmImage }) => {
    const binding = llmImage?.promptTemplate;
    // Older UUIDs were unique even without an explicit merchant.
    return (
      binding?.id === id &&
      (binding.merchantId === undefined || binding.merchantId === merchantId)
    );
  });
}

/**
 * 从共享快照移除项目列表记录及新建详情，本地刷新后仍保留删除结果。
 * 保留编号序列及有效空集合。
 */
export async function deleteProjectDesign(projectCode: string): Promise<void> {
  await changeSnapshot((snapshot) => {
    snapshot.rows = snapshot.rows.filter(
      (item) => item.projectCode !== projectCode,
    );
    snapshot.createdDetails = snapshot.createdDetails.filter(
      (item) => item.projectCode !== projectCode,
    );
  });
}

/** 旧项目唯一解析模板引用时仅需稳定编号及历史列表名称。 */
function isTemplateReferences(
  value: unknown,
): value is Array<{ id: string; name: string }> {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string",
    )
  );
}

/** 兼容旧项目按重命名后的显示名称创建、但尚未记录ID的配置。 */
function isTemplateName(value: unknown): value is { name: string } {
  return isRecord(value) && typeof value.name === "string";
}

/**
 * 恢复新建项目详情；仅为缺失ID的历史引用迁移一次稳定绑定。
 * 历史名称或当前名称必须唯一匹配，已绑定ID绝不按名称重新选择。
 */
export async function getCreatedProjectDesignDetail(
  projectCode: string,
): Promise<ProjectDetailDisplay | null> {
  const snapshot = await readSnapshot();
  const project =
    snapshot.createdDetails.find((item) => item.projectCode === projectCode) ??
    null;
  const binding = project?.labelTemplate;
  if (!binding || binding.id) return project;
  const templates = await readMockStorage(
    "label-template-mocks",
    isTemplateReferences,
  );
  let candidates = (templates ?? []).filter(
    (item) => item.name === binding.name,
  );
  // 原始列表名称优先用于历史绑定；只有未匹配时才读取当前显示名称。
  if (!candidates.length) {
    const current = await Promise.all(
      (templates ?? []).map(async (item) => {
        const editor = await readMockStorage(
          `label-template-editor:${item.id}`,
          isTemplateName,
        );
        return { ...item, name: editor?.name ?? item.name };
      }),
    );
    candidates = current.filter((item) => item.name === binding.name);
  }
  // 重名或不存在时保留原数据，由工作台给出明确的未绑定提示。
  if (candidates.length !== 1) return project;
  const templateId = candidates[0]!.id;
  return changeSnapshot((latest) => {
    const detail = latest.createdDetails.find(
      (item) => item.projectCode === projectCode,
    );
    // 读取模板期间，其他标签页可能已删除项目或写入绑定。
    if (
      detail?.labelTemplate?.name === binding.name &&
      !detail.labelTemplate.id
    ) {
      detail.labelTemplate.id = templateId;
      latest.rows = latest.rows.map((row) =>
        row.projectCode === projectCode
          ? { ...row, labelTemplate: { ...detail.labelTemplate! } }
          : row,
      );
    }
    return detail ?? null;
  });
}
