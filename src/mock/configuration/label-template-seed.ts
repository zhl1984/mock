import { compareAndSwapMockStorage, readMockStorage } from "@/api/mock-storage";
import { readSavedLabelEditor } from "@/views/label-management/editor-storage";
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
    name: "机动车标签模板",
    category: "image",
    dataType: "image-2d",
    modelMatch: "yes",
    createdBy: "系统管理员",
    description: "适用于机动车目标检测与全局属性标注",
  },
  {
    id: "0002",
    name: "城市道路点云标注模板",
    category: "point-cloud",
    dataType: "point-cloud-3d",
    modelMatch: "no",
    createdBy: "系统管理员",
    description: "适用于城市道路三维点云目标标注",
  },
  {
    id: "0003",
    name: "客服文本分类模板",
    category: "text",
    dataType: "text-summary",
    modelMatch: "yes",
    createdBy: "张三",
    description: "适用于客服对话文本分类",
  },
  {
    id: "0004",
    name: "大模型回答评测模板",
    category: "large-model",
    dataType: "large-model-evaluation",
    modelMatch: "no",
    createdBy: "李四",
    description: "适用于大模型回答质量评测",
  },
  {
    id: "0005",
    name: "语音转录模板",
    category: "audio-video",
    dataType: "audio-transcription",
    modelMatch: "yes",
    createdBy: "系统管理员",
    description: "适用于语音内容转录",
  },
  {
    id: "0006",
    name: "图片采集模板",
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

/** 先占用序号，列表保存失败时最多产生空号。 */
async function reserveTemplateSequence(
  templates: readonly LabelTemplateMock[],
  increment: number,
): Promise<number> {
  const key = `${LABEL_TEMPLATE_STORAGE_KEY}:sequence`;
  const previous = await readMockStorage(
    key,
    (value): value is number =>
      Number.isSafeInteger(value) && Number(value) >= 0,
  );
  const next =
    Math.max(previous ?? 0, 0, ...templates.map((item) => Number(item.id))) +
    increment;
  if (
    next !== previous &&
    !(await compareAndSwapMockStorage(key, previous, next))
  )
    throw new Error("标签模板编号已变更，请重试");
  return next;
}

/** 分配持久化递增 ID，防止删除后创建的新模板读取旧编辑数据。 */
async function getNextTemplateId(
  templates: readonly LabelTemplateMock[],
): Promise<string> {
  const next = await reserveTemplateSequence(templates, 1);
  return String(next).padStart(4, "0");
}

/** 保存标签模板列表；写入失败直接交由操作页面反馈。 */
async function saveLabelTemplateMocks(
  previous: LabelTemplateMock[] | null,
  templates: LabelTemplateMock[],
): Promise<void> {
  if (
    !(await compareAndSwapMockStorage(
      LABEL_TEMPLATE_STORAGE_KEY,
      previous,
      templates,
    ))
  )
    throw new Error("标签模板列表已变更，请重试");
}

/** 读取项目文件中的模板，仅没有记录时采用源码默认集合。 */
function readTemplates() {
  return readMockStorage(
    LABEL_TEMPLATE_STORAGE_KEY,
    (value): value is LabelTemplateMock[] =>
      Array.isArray(value) && value.every(isLabelTemplateMock),
  );
}

/** 列表展示编辑快照中的最新名称。 */
export async function getLabelTemplateMocks(): Promise<LabelTemplateMock[]> {
  const stored = await readTemplates();
  return Promise.all(
    (stored ?? cloneDefaults()).map(async (item) => ({
      ...item,
      name: (await readSavedLabelEditor(item.id))?.name ?? item.name,
    })),
  );
}

/** 复制指定模板并分配下一个四位 ID。 */
export async function copyLabelTemplateMock(
  id: string,
): Promise<LabelTemplateMock | null> {
  const previous = await readTemplates();
  const templates = previous ?? cloneDefaults();
  const source = templates.find((item) => item.id === id);
  if (!source) return null;
  const nextId = await getNextTemplateId(templates);
  const copy = {
    ...source,
    id: nextId,
    name: `${(await readSavedLabelEditor(id))?.name ?? source.name}副本`,
    createdBy: "系统管理员",
  };
  await saveLabelTemplateMocks(previous, [...templates, copy]);
  return copy;
}

/** 创建标签模板 Mock，模型匹配默认关闭。 */
export async function createLabelTemplateMock(
  input: CreateLabelTemplateMockInput,
): Promise<LabelTemplateMock> {
  const previous = await readTemplates();
  const templates = previous ?? cloneDefaults();
  const template: LabelTemplateMock = {
    ...input,
    id: await getNextTemplateId(templates),
    modelMatch: "no",
    createdBy: "系统管理员",
  };
  await saveLabelTemplateMocks(previous, [...templates, template]);
  return template;
}

/** 删除指定模板并持久化列表，保留序号避免旧编辑数据串入新模板。 */
export async function deleteLabelTemplateMock(id: string): Promise<boolean> {
  const previous = await readTemplates();
  const templates = previous ?? cloneDefaults();
  const remainingTemplates = templates.filter((item) => item.id !== id);
  if (remainingTemplates.length === templates.length) return false;
  // 删除前保留原列表的最大 ID，旧会话数据尚未分配序号时也不会复用。
  await reserveTemplateSequence(templates, 0);
  await saveLabelTemplateMocks(previous, remainingTemplates);
  return true;
}

/** 根据编号读取模板，与列表共享文件中的编辑名称。 */
export async function getLabelTemplateMock(
  id: string,
): Promise<LabelTemplateMock | null> {
  const templates = (await readTemplates()) ?? cloneDefaults();
  const item = templates.find((template) => template.id === id);
  if (!item) return null;
  const saved = await readSavedLabelEditor(id);
  return { ...item, name: saved?.name ?? item.name };
}

/** 更新并持久化模板基础信息。 */
export async function updateLabelTemplateMock(
  id: string,
  updates: Partial<Pick<LabelTemplateMock, "name" | "description">>,
): Promise<LabelTemplateMock | null> {
  const previous = await readTemplates();
  const templates = [...(previous ?? cloneDefaults())];
  const index = templates.findIndex((item) => item.id === id);
  if (index < 0) return null;
  templates[index] = { ...templates[index], ...updates };
  await saveLabelTemplateMocks(previous, templates);
  return { ...templates[index] };
}
