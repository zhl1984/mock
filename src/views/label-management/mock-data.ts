import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { readSavedLabelEditor } from "./editor-storage";
import type { ProjectTypeCategoryKey } from "@/views/project-management/project-type-options";

export type LabelTemplateMock = {
  id: string;
  name: string;
  category: ProjectTypeCategoryKey;
  dataType: string;
  modelMatch: "yes" | "no";
  createdBy: string;
  description: string;
};

export type CreateLabelTemplateMockInput = Pick<
  LabelTemplateMock,
  "name" | "category" | "dataType" | "description"
>;

export const LABEL_TEMPLATE_STORAGE_KEY = "label-template-mocks";

const DEFAULT_LABEL_TEMPLATES: LabelTemplateMock[] = [
  {
    id: "0001",
    name: "机动车标签模版",
    category: "image",
    dataType: "image-2d",
    modelMatch: "yes",
    createdBy: "系统管理员",
    description: "适用于机动车目标检测与全局属性标注",
  },
  {
    id: "0002",
    name: "城市道路点云标注模版",
    category: "point-cloud",
    dataType: "point-cloud-3d",
    modelMatch: "no",
    createdBy: "系统管理员",
    description: "适用于城市道路三维点云目标标注",
  },
  {
    id: "0003",
    name: "客服文本分类模版",
    category: "text",
    dataType: "text-summary",
    modelMatch: "yes",
    createdBy: "张三",
    description: "适用于客服对话文本分类",
  },
  {
    id: "0004",
    name: "大模型回答评测模版",
    category: "large-model",
    dataType: "large-model-evaluation",
    modelMatch: "no",
    createdBy: "李四",
    description: "适用于大模型回答质量评测",
  },
  {
    id: "0005",
    name: "语音转录模版",
    category: "audio-video",
    dataType: "audio-transcription",
    modelMatch: "yes",
    createdBy: "系统管理员",
    description: "适用于语音内容转录",
  },
  {
    id: "0006",
    name: "图片采集模版",
    category: "collection",
    dataType: "image-collection",
    modelMatch: "no",
    createdBy: "王五",
    description: "适用于图片数据采集",
  },
];

function cloneDefaults(): LabelTemplateMock[] {
  return DEFAULT_LABEL_TEMPLATES.map((item) => ({ ...item }));
}

function isLabelTemplateMock(value: unknown): value is LabelTemplateMock {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LabelTemplateMock>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.category === "string" &&
    typeof item.dataType === "string" &&
    (item.modelMatch === "yes" || item.modelMatch === "no") &&
    typeof item.createdBy === "string" &&
    typeof item.description === "string"
  );
}

/** 读取已分配序号并与现有列表合并，兼容只有旧会话列表的情况。 */
function getTemplateSequence(templates: readonly LabelTemplateMock[]): number {
  const sequence =
    readMockStorage(
      `${LABEL_TEMPLATE_STORAGE_KEY}:sequence`,
      (value): value is number =>
        Number.isSafeInteger(value) && Number(value) >= 0,
    ) ?? 0;
  return Math.max(sequence, 0, ...templates.map((item) => Number(item.id)));
}

/** 分配持久化递增 ID，防止删除后创建的新模版读取旧编辑数据。 */
function getNextTemplateId(templates: readonly LabelTemplateMock[]): string {
  const next = getTemplateSequence(templates) + 1;
  // 先占用序号；后续列表写入失败最多产生空号，不会重复分配旧模版 ID。
  writeMockStorage(`${LABEL_TEMPLATE_STORAGE_KEY}:sequence`, next);
  return String(next).padStart(4, "0");
}

/** 保存标签模版列表；写入失败直接交由操作页面反馈。 */
function saveLabelTemplateMocks(templates: LabelTemplateMock[]): void {
  writeMockStorage(LABEL_TEMPLATE_STORAGE_KEY, templates);
}

/** 读取持久化模版，首次迁移旧会话数据；仅没有记录时采用默认集合。 */
export function getLabelTemplateMocks(): LabelTemplateMock[] {
  if (typeof window === "undefined") return cloneDefaults();
  const stored = readMockStorage(
    LABEL_TEMPLATE_STORAGE_KEY,
    (value): value is LabelTemplateMock[] =>
      Array.isArray(value) && value.every(isLabelTemplateMock),
  );
  return (stored ?? cloneDefaults()).map((item) => ({
    ...item,
    name: readSavedLabelEditor(item.id)?.name ?? item.name,
  }));
}

/** 复制指定模版并分配下一个四位 ID。 */
export function copyLabelTemplateMock(id: string): LabelTemplateMock | null {
  const templates = getLabelTemplateMocks();
  const source = templates.find((item) => item.id === id);
  if (!source) return null;
  const nextId = getNextTemplateId(templates);
  const copy = {
    ...source,
    id: nextId,
    name: `${source.name}副本`,
    createdBy: "系统管理员",
  };
  templates.push(copy);
  saveLabelTemplateMocks(templates);
  return copy;
}

/** 创建标签模版 Mock，模型匹配默认关闭。 */
export function createLabelTemplateMock(
  input: CreateLabelTemplateMockInput,
): LabelTemplateMock {
  const templates = getLabelTemplateMocks();
  const template: LabelTemplateMock = {
    ...input,
    id: getNextTemplateId(templates),
    modelMatch: "no",
    createdBy: "系统管理员",
  };
  templates.push(template);
  saveLabelTemplateMocks(templates);
  return template;
}

/** 删除指定模版并持久化列表，保留序号避免旧编辑数据串入新模版。 */
export function deleteLabelTemplateMock(id: string): boolean {
  const templates = getLabelTemplateMocks();
  const remainingTemplates = templates.filter((item) => item.id !== id);
  if (remainingTemplates.length === templates.length) return false;
  // 删除前保留原列表的最大 ID，旧会话数据尚未分配序号时也不会复用。
  writeMockStorage(
    `${LABEL_TEMPLATE_STORAGE_KEY}:sequence`,
    getTemplateSequence(templates),
  );
  saveLabelTemplateMocks(remainingTemplates);
  return true;
}

export function getLabelTemplateMock(id: string): LabelTemplateMock | null {
  return getLabelTemplateMocks().find((item) => item.id === id) ?? null;
}

/** 更新并持久化模版基础信息。 */
export function updateLabelTemplateMock(
  id: string,
  updates: Partial<Pick<LabelTemplateMock, "name" | "description">>,
): LabelTemplateMock | null {
  const templates = getLabelTemplateMocks();
  const index = templates.findIndex((item) => item.id === id);
  if (index < 0) return null;
  templates[index] = { ...templates[index], ...updates };
  saveLabelTemplateMocks(templates);
  return { ...templates[index] };
}
