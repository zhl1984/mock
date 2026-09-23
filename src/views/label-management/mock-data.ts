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

function getNextTemplateId(templates: readonly LabelTemplateMock[]): string {
  return String(
    Math.max(0, ...templates.map((item) => Number(item.id))) + 1,
  ).padStart(4, "0");
}

function saveLabelTemplateMocks(templates: LabelTemplateMock[]): void {
  window.sessionStorage.setItem(
    LABEL_TEMPLATE_STORAGE_KEY,
    JSON.stringify(templates),
  );
}

/** 读取当前标签模版 Mock 集合；无有效会话数据时恢复默认数据。 */
export function getLabelTemplateMocks(): LabelTemplateMock[] {
  if (typeof window === "undefined") return cloneDefaults();
  try {
    const stored = JSON.parse(
      window.sessionStorage.getItem(LABEL_TEMPLATE_STORAGE_KEY) ?? "null",
    ) as unknown;
    if (Array.isArray(stored) && stored.every(isLabelTemplateMock)) {
      return stored.map((item) => ({ ...item }));
    }
  } catch {
    // 本地 Mock 数据损坏时回退默认集合，不阻塞页面预览。
  }
  return cloneDefaults();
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

/** 删除指定模版并同步当前标签页的 Mock 数据。 */
export function deleteLabelTemplateMock(id: string): boolean {
  const templates = getLabelTemplateMocks();
  const remainingTemplates = templates.filter((item) => item.id !== id);
  if (remainingTemplates.length === templates.length) return false;
  saveLabelTemplateMocks(remainingTemplates);
  return true;
}

export function getLabelTemplateMock(id: string): LabelTemplateMock | null {
  return getLabelTemplateMocks().find((item) => item.id === id) ?? null;
}

/** 更新当前标签页中的模版基础信息。 */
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
