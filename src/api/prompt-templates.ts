import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import { deepEach } from "@/utils/tree";
import { compareAndSwapMockStorage, readMockStorage } from "./mock-storage";
import { getScenarioDesignListApi } from "./scenario-design";
import { validateScenePrompts } from "./semantic-search/scene-prompts";
import { RERANK_DATASET_ID } from "./rerank-workflow";
import type { DatasetAnnotationResult } from "./dataset-annotations";

export const promptTemplateTypes = [
  "objectDetection",
  "imageDescription",
  "structuredTags",
  "visualQa",
  "chainOfThought",
] as const;

export type PromptTemplateType = (typeof promptTemplateTypes)[number];

export interface PromptTemplateInput {
  name: string;
  prompt: string;
  description: string;
  types: readonly PromptTemplateType[];
}
export interface PromptTemplate extends Omit<PromptTemplateInput, "types"> {
  id: string;
  types?: readonly PromptTemplateType[];
  createdAt?: string;
  createdBy?: string;
}

export interface DatasetPromptSettings {
  enabled: boolean;
  templateId?: string;
}

export interface RerankAnnotationSettings {
  enabled: boolean;
  templateId?: string;
}

export interface DatasetAnnotationRun {
  submittedAt: string;
  total: number;
  retry: boolean;
  templateId?: string;
  completed?: number;
  status?: "completed" | "failed";
  prompt?: string;
  results?: DatasetAnnotationResult[];
  error?: string;
}

type DatasetAnnotationSubmission =
  | DatasetAnnotationRun
  | { templateId: string; prompt: string; submittedAt: string };

const t = i18n.global.t;
let projectPromptWrite: Promise<unknown> = Promise.resolve();
interface TemplateLibrary {
  templates: PromptTemplate[];
  nextId?: number;
  sceneBindings: Record<string, string>;
  rerankAnnotation?: RerankAnnotationSettings;
  datasetSettings?: Record<string, DatasetPromptSettings>;
  datasetAnnotationSubmissions?: Record<string, DatasetAnnotationSubmission>;
  legacyMigrated: boolean;
}

/** Derive the Mock partition from the authenticated account, never the display switch. */
function storageKey(maintenance = true): string {
  const { user, menus } = useUserStore();
  const granted = !deepEach(menus, (node) =>
    node.permissionKey === "prompt-templates" ? false : undefined,
  );
  if (!user || (maintenance && user.roleCode !== "R0" && !granted))
    throw new Error(t("promptTemplates.forbidden"));

  const merchantId = user.merchantId;
  // The current design deployment has a single merchant and no tenant field in older replies.
  if (merchantId == null) return "prompt-templates-v1:single-merchant";
  if (!Number.isSafeInteger(merchantId) || merchantId <= 0)
    throw new Error(t("promptTemplates.invalidMerchant"));
  return `prompt-templates-v1:${merchantId}`;
}

/** Historical records may have no types; new values must use the supported options. */
function isTemplateType(value: unknown): value is PromptTemplateType {
  return promptTemplateTypes.some((type) => type === value);
}

/** Reject invalid stored records before using them as a mutation baseline. */
function isTemplates(value: unknown): value is PromptTemplate[] {
  return (
    Array.isArray(value) &&
    value.every((entry: unknown) => {
      if (!entry || typeof entry !== "object") return false;
      const item = entry as Partial<PromptTemplate>;
      return (
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.prompt === "string" &&
        typeof item.description === "string" &&
        (item.types === undefined ||
          (Array.isArray(item.types) && item.types.every(isTemplateType))) &&
        (item.createdAt === undefined || typeof item.createdAt === "string") &&
        (item.createdBy === undefined || typeof item.createdBy === "string")
      );
    })
  );
}

/** 历史模板库允许缺少数据集设置，已有配置必须满足开关和模板约束。 */
function isDatasetSettings(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every((entry: unknown) => {
    if (!entry || typeof entry !== "object") return false;
    const settings = entry as Partial<DatasetPromptSettings>;
    return (
      typeof settings.enabled === "boolean" &&
      (settings.templateId === undefined
        ? !settings.enabled
        : typeof settings.templateId === "string" && !!settings.templateId)
    );
  });
}

/** 兼容旧模板库，读取之前核对新增提交记录的基本结构。 */
function isAnnotationSubmissions(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every((entry: unknown) => {
    if (!entry || typeof entry !== "object") return false;
    const submission = entry as Partial<
      DatasetAnnotationRun & { templateId: string; prompt: string }
    >;
    return (
      typeof submission.submittedAt === "string" &&
      (submission.total === undefined
        ? typeof submission.templateId === "string" &&
          typeof submission.prompt === "string"
        : Number.isSafeInteger(submission.total) &&
          submission.total > 0 &&
          typeof submission.retry === "boolean" &&
          (submission.templateId === undefined ||
            typeof submission.templateId === "string") &&
          Number.isFinite(Date.parse(submission.submittedAt)))
    );
  });
}

/** Existing installations stored a bare array; upgrade on the next write. */
function isSnapshot(
  value: unknown,
): value is PromptTemplate[] | TemplateLibrary {
  if (isTemplates(value)) return true;
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<TemplateLibrary>;
  const bindings = data.sceneBindings;
  return (
    isTemplates(data.templates) &&
    (data.nextId === undefined ||
      (Number.isSafeInteger(data.nextId) &&
        data.nextId >= 1 &&
        data.nextId <= 1000000)) &&
    isDatasetSettings(data.datasetSettings) &&
    isAnnotationSubmissions(data.datasetAnnotationSubmissions) &&
    typeof data.legacyMigrated === "boolean" &&
    !!bindings &&
    typeof bindings === "object" &&
    !Array.isArray(bindings) &&
    Object.values(bindings).every((id) => typeof id === "string")
  );
}

/** Start after the largest issued number, including numbers of deleted templates. */
function nextTemplateNumber(library: TemplateLibrary): number {
  return library.templates.reduce(
    (next, { id }) =>
      /^\d{6}$/.test(id) ? Math.max(next, Number(id) + 1) : next,
    library.nextId ?? 1,
  );
}

/** Keep leading zeroes and fail explicitly when the six-digit sequence is full. */
function formatTemplateId(number: number): string {
  if (number > 999999) throw new Error(t("promptTemplates.idExhausted"));
  return String(number).padStart(6, "0");
}

/** Normalize old records while retaining the original CAS baseline. */
async function readLibrary(key: string) {
  const previous = await readMockStorage(key, isSnapshot);
  const library: TemplateLibrary =
    previous && !Array.isArray(previous)
      ? previous
      : { templates: previous ?? [], sceneBindings: {}, legacyMigrated: false };
  return { previous, library };
}

/** Save templates and references atomically so concurrent deletes cannot orphan a scene. */
async function writeLibrary(
  key: string,
  previous: Awaited<ReturnType<typeof readLibrary>>["previous"],
  library: TemplateLibrary,
): Promise<void> {
  if (!(await compareAndSwapMockStorage(key, previous, library)))
    throw new Error(t("promptTemplates.conflict"));
}

/** 串行提交项目与模板写入；本地同源标签页共用锁，单页面环境使用队列。 */
function withProjectPromptLock<T>(action: () => Promise<T>): Promise<T> {
  if (navigator.locks)
    return navigator.locks.request("project-prompt-template", action);
  const result = projectPromptWrite.then(action, action);
  projectPromptWrite = result;
  return result;
}

/** 项目可读取当前商户全部模板，维护权限仍由模板库单独判断。 */
export async function listProjectPromptTemplates(): Promise<PromptTemplate[]> {
  return (await readLibrary(storageKey(false))).library.templates;
}

/** Read the saved rerank option from the current merchant's template library. */
export async function getRerankAnnotationSettings(): Promise<RerankAnnotationSettings> {
  const { library } = await readLibrary(storageKey(false));
  return library.rerankAnnotation ?? { enabled: false };
}

/** Validate the selected template and return its exact text for the new task. */
export function resolveRerankAnnotationPrompt(
  settings: RerankAnnotationSettings,
  templates: readonly PromptTemplate[],
): string | null {
  if (!settings.enabled) return null;
  if (!settings.templateId)
    throw new Error(t("promptTemplates.selectRequired"));
  const template = templates.find(({ id }) => id === settings.templateId);
  if (!template) throw new Error(t("promptTemplates.missing"));
  if (!validateScenePrompts({ 1: template.prompt }))
    throw new Error(t("semanticSearch.scenePromptInvalid"));
  return template.prompt;
}

/** Save the switch and template reference together, preserving other template bindings. */
export async function saveRerankAnnotationSettings(
  settings: RerankAnnotationSettings,
): Promise<void> {
  const key = storageKey(false);
  await withProjectPromptLock(async () => {
    const { previous, library } = await readLibrary(key);
    resolveRerankAnnotationPrompt(settings, library.templates);
    await writeLibrary(key, previous, {
      ...library,
      // Store a plain value because the configuration form uses a reactive draft.
      rerankAnnotation: { ...settings },
    });
  });
}

/** 数据集业务入口读取当前商户模板，不需要模板维护权限。 */
export async function listDatasetPromptTemplates(): Promise<PromptTemplate[]> {
  const key = storageKey(false);
  const { library } = await readLibrary(key);
  // 只有单商户旧数据允许沿用既有迁移流程，其他商户不回退到共享模板。
  if (
    key.endsWith(":single-merchant") &&
    !library.templates.length &&
    !library.legacyMigrated
  )
    return (await loadScenePromptLibrary()).templates;
  return library.templates;
}

/** 历史或未配置的数据集默认关闭。 */
export async function getDatasetPromptSettings(
  id: number,
): Promise<DatasetPromptSettings> {
  const { library } = await readLibrary(storageKey(false));
  return library.datasetSettings?.[id] ?? { enabled: false };
}

/** 开启必须有模板，任何保留的模板都必须属于当前商户。 */
function assertDatasetPromptSettings(
  settings: DatasetPromptSettings,
  templates: PromptTemplate[],
): void {
  if (settings.enabled && !settings.templateId)
    throw new Error(t("promptTemplates.selectRequired"));
  if (
    settings.templateId &&
    !templates.some(({ id }) => id === settings.templateId)
  )
    throw new Error(t("promptTemplates.missing"));
}

/** 上传前先校验，避免模板无效时先创建数据集。 */
export async function validateDatasetPromptSettings(
  settings: DatasetPromptSettings,
): Promise<void> {
  if (!settings.enabled && !settings.templateId) return;
  assertDatasetPromptSettings(settings, await listDatasetPromptTemplates());
}

/** 引用与模板通过同一次 CAS 保存，并发删除和绑定不能同时成功。 */
export async function saveDatasetPromptSettings(
  id: number,
  settings: DatasetPromptSettings,
): Promise<void> {
  const key = storageKey(false);
  const { previous, library } = await readLibrary(key);
  assertDatasetPromptSettings(settings, library.templates);
  const datasetSettings = { ...library.datasetSettings };
  if (settings.templateId) datasetSettings[id] = { ...settings };
  else if (datasetSettings[id]) delete datasetSettings[id];
  else return;
  await writeLibrary(key, previous, { ...library, datasetSettings });
}

const DATASET_ANNOTATION_MOCK_DURATION = 1800;

/** 根据已保存的模拟任务计算结果，刷新页面时仍能恢复。 */
export function getDatasetAnnotationProgress(
  run: DatasetAnnotationRun,
  now = Date.now(),
): {
  completed: number;
  total: number;
  status: "running" | "failed" | "completed";
} {
  if (run.status && run.completed !== undefined)
    return { completed: run.completed, total: run.total, status: run.status };
  const firstPass = run.total - Math.max(1, Math.floor(run.total / 10));
  const target = run.retry ? run.total : firstPass;
  const prior = run.retry ? firstPass : 0;
  const fraction = Math.min(
    1,
    Math.max(
      0,
      (now - Date.parse(run.submittedAt)) / DATASET_ANNOTATION_MOCK_DURATION,
    ),
  );
  const completed = prior + Math.floor((target - prior) * fraction);
  return {
    completed,
    total: run.total,
    status:
      fraction < 1
        ? "running"
        : completed === run.total
          ? "completed"
          : "failed",
  };
}

/** 实际输出放在独立本地文件，避免被模板库样例一起打包。 */
function validationRunKey(key: string) {
  return key.replace(
    "prompt-templates-v1:",
    "rerank-validation-annotation-v1:",
  );
}

/** 回读本商户的真实运行结果；旧任务继续从模板库恢复。 */
export async function getDatasetAnnotationRun(
  id: number,
): Promise<DatasetAnnotationRun | undefined> {
  const key = storageKey(false);
  if (import.meta.env.DEV && id === RERANK_DATASET_ID) {
    const run = await readMockStorage(validationRunKey(key), isValidationRun);
    if (run) return run;
  }
  const { library } = await readLibrary(key);
  const run = library.datasetAnnotationSubmissions?.[id];
  return run && "total" in run ? run : undefined;
}

/** 校验本地真实运行记录可用于计数及重试。 */
function isValidationRun(value: unknown): value is DatasetAnnotationRun {
  const run = value as Partial<DatasetAnnotationRun> | null;
  return (
    !!run &&
    isAnnotationSubmissions({ run }) &&
    (run.status === "completed" || run.status === "failed") &&
    Number.isSafeInteger(run.completed) &&
    Array.isArray(run.results) &&
    run.completed === run.results.length
  );
}

/** 固定本轮模板；同模板失败只重试余量，更换模板后从头处理。 */
export async function submitDatasetAnnotation(
  id: number,
  total: number,
  onProgress?: (completed: number) => void,
): Promise<DatasetAnnotationRun> {
  const key = storageKey(false);
  const { previous, library } = await readLibrary(key);
  const liveKey =
    import.meta.env.DEV && id === RERANK_DATASET_ID
      ? validationRunKey(key)
      : undefined;
  const savedLive = liveKey
    ? await readMockStorage(liveKey, isValidationRun)
    : null;
  const last = savedLive ?? library.datasetAnnotationSubmissions?.[id];
  const current = last && "total" in last ? last : undefined;
  const progress = current && getDatasetAnnotationProgress(current);
  const templateId = library.datasetSettings?.[id]?.templateId;
  const sameTemplate = current?.templateId === templateId;
  if (
    current &&
    (progress?.status === "running" ||
      (progress?.status === "completed" &&
        current.total === total &&
        (!templateId || sameTemplate)))
  )
    return current;
  if (!Number.isSafeInteger(total) || total <= 0)
    throw new Error(t("datasetImport.annotationStartFailed"));
  if (liveKey) {
    const template = library.templates.find((item) => item.id === templateId);
    if (!template) throw new Error(t("promptTemplates.selectRequired"));
    const { annotateValidationDataset } = await import(
      "./dataset-annotation-live"
    );
    const run = await annotateValidationDataset(
      id,
      total,
      template,
      sameTemplate && current?.prompt === template.prompt
        ? current.results
        : undefined,
      onProgress,
    );
    if (!(await compareAndSwapMockStorage(liveKey, savedLive, run)))
      throw new Error(t("promptTemplates.conflict"));
    return run;
  }
  const run: DatasetAnnotationRun = {
    submittedAt: new Date().toISOString(),
    total,
    retry:
      progress?.status === "failed" && current?.total === total && sameTemplate,
    ...(templateId ? { templateId } : {}),
  };
  await writeLibrary(key, previous, {
    ...library,
    datasetAnnotationSubmissions: {
      ...library.datasetAnnotationSubmissions,
      [id]: run,
    },
  });
  return run;
}

/** 保存项目之前核对预览所用原文，防止同时编辑或删除模板造成脏引用。 */
export function saveProjectWithPromptTemplate<T>(
  id: string,
  prompt: string,
  save: (template: PromptTemplate) => Promise<T>,
): Promise<T> {
  const key = storageKey(false);
  return withProjectPromptLock(async () => {
    const { library } = await readLibrary(key);
    const template = library.templates.find((item) => item.id === id);
    if (!template) throw new Error(t("promptTemplates.missing"));
    if (template.prompt !== prompt)
      throw new Error(t("llmImageForm.previewStale"));
    return save(template);
  });
}

/** Read the current merchant's templates in list order. */
export async function listPromptTemplates(): Promise<PromptTemplate[]> {
  return (await readLibrary(storageKey())).library.templates;
}

/** Read one template within the current merchant's partition. */
export async function getPromptTemplate(id: string): Promise<PromptTemplate> {
  const item = (await listPromptTemplates()).find((record) => record.id === id);
  if (!item) throw new Error(t("promptTemplates.missing"));
  return item;
}

/** Use the authenticated display name, falling back to the login name. */
function creatorName(): string | undefined {
  const { user } = useUserStore();
  return user?.userName.trim() || user?.loginName;
}

/** Validate and save all editable fields in the current merchant's template library. */
export async function savePromptTemplate(
  input: PromptTemplateInput,
  id?: string,
): Promise<PromptTemplate & PromptTemplateInput> {
  const key = storageKey();
  const createdBy = creatorName();
  const name = input.name.trim();
  if (!name) throw new Error(t("promptTemplates.requiredName"));
  if (!input.prompt.trim())
    throw new Error(t("promptTemplates.requiredPrompt"));
  if (!Array.isArray(input.types) || !input.types.length)
    throw new Error(t("promptTemplates.requiredType"));
  if (!input.types.every(isTemplateType))
    throw new Error(t("promptTemplates.invalidType"));
  const types = [...new Set(input.types)];
  const { previous, library } = await readLibrary(key);
  const records = library.templates;
  const original = id ? records.find((record) => record.id === id) : undefined;
  if (id && !original) throw new Error(t("promptTemplates.missing"));
  if (
    records.some(
      (record) =>
        record.id !== id && record.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw new Error(t("promptTemplates.duplicate"));
  // Editing leaves creation metadata intact, including gaps in historical records.
  const { prompt, description } = input;
  const nextId = nextTemplateNumber(library);
  const item = original
    ? { ...original, name, prompt, description, types }
    : {
        id: formatTemplateId(nextId),
        name,
        prompt,
        description,
        types,
        createdAt: new Date().toISOString(),
        createdBy,
      };
  const next = original
    ? records.map((record) => (record.id === item.id ? item : record))
    : [item, ...records];
  await withProjectPromptLock(() =>
    writeLibrary(key, previous, {
      ...library,
      templates: next,
      ...(!original ? { nextId: nextId + 1 } : {}),
    }),
  );
  return item;
}

/** Insert a copy using the same snapshot for source lookup and duplicate checks. */
export async function copyPromptTemplate(id: string): Promise<PromptTemplate> {
  const key = storageKey();
  const createdBy = creatorName();
  const { previous, library } = await readLibrary(key);
  const records = library.templates;
  const source = records.find((record) => record.id === id);
  if (!source) throw new Error(t("promptTemplates.missing"));

  const base = t("promptTemplates.copyName", { name: source.name });
  const usedNames = new Set(records.map((record) => record.name.toLowerCase()));
  let name = base;
  for (let suffix = 2; usedNames.has(name.toLowerCase()); suffix++) {
    name = `${base}${suffix}`;
  }
  const nextId = nextTemplateNumber(library);
  const copy: PromptTemplate = {
    id: formatTemplateId(nextId),
    name,
    prompt: source.prompt,
    description: source.description,
    ...(source.types ? { types: [...source.types] } : {}),
    createdAt: new Date().toISOString(),
    createdBy,
  };
  await writeLibrary(key, previous, {
    ...library,
    templates: [copy, ...records],
    nextId: nextId + 1,
  });
  return copy;
}

/** Remove the selected record within its merchant partition. */
export async function deletePromptTemplate(id: string): Promise<void> {
  const key = storageKey();
  await withProjectPromptLock(async () => {
    const { previous, library } = await readLibrary(key);
    if (!library.templates.some((record) => record.id === id))
      throw new Error(t("promptTemplates.missing"));
    if (
      library.rerankAnnotation?.enabled &&
      library.rerankAnnotation.templateId === id
    )
      throw new Error(t("semanticSearch.rerankTemplateInUse"));
    if (
      Object.values(library.datasetSettings ?? {}).some(
        (settings) => settings.templateId === id,
      )
    )
      throw new Error(t("promptTemplates.datasetInUse"));
    const { hasProjectPromptTemplate } = await import("./project-design");
    const [scenes, usedByProject] = await Promise.all([
      getScenarioDesignListApi(),
      hasProjectPromptTemplate(id),
    ]);
    if (scenes.some((scene) => library.sceneBindings[scene.id] === id))
      throw new Error(t("promptTemplates.sceneInUse"));
    if (usedByProject) throw new Error(t("promptTemplates.projectInUse"));
    await writeLibrary(key, previous, {
      ...library,
      templates: library.templates.filter((record) => record.id !== id),
      nextId: nextTemplateNumber(library),
      sceneBindings: Object.fromEntries(
        Object.entries(library.sceneBindings).filter(
          ([, templateId]) => templateId !== id,
        ),
      ),
    });
  });
}

/** The unscoped legacy search service belongs to the existing single-merchant demo only. */
export async function loadScenePromptLibrary(): Promise<TemplateLibrary> {
  const key = storageKey(false);
  const { previous, library } = await readLibrary(key);
  if (!key.endsWith(":single-merchant") || library.legacyMigrated)
    return library;
  const { loadSearchState } = await import("./semantic-search");
  const [state, scenes] = await Promise.all([
    loadSearchState(),
    getScenarioDesignListApi(),
  ]);
  const prompts = state.settings.multimodal?.scenePrompts ?? {};
  const templates = [...library.templates];
  let nextId = nextTemplateNumber(library);
  const sceneBindings = { ...library.sceneBindings };
  for (const scene of scenes) {
    const prompt = prompts[scene.id];
    if (!prompt?.trim() || sceneBindings[scene.id]) continue;
    // Reuse exact text when possible; never overwrite a user's existing template.
    let template = templates.find((item) => item.prompt === prompt);
    if (!template) {
      const base = t("promptTemplates.legacySceneName", { name: scene.name });
      let name = base;
      for (
        let suffix = 2;
        templates.some(
          (item) => item.name.toLowerCase() === name.toLowerCase(),
        );
        suffix++
      )
        name = `${base} ${suffix}`;
      template = {
        id: formatTemplateId(nextId++),
        name,
        prompt,
        description: "",
      };
      templates.push(template);
    }
    sceneBindings[scene.id] = template.id;
  }
  const migrated = {
    ...library,
    templates,
    nextId,
    sceneBindings,
    legacyMigrated: true,
  };
  // Another tab may have migrated the same merchant while the service was loading.
  if (!(await compareAndSwapMockStorage(key, previous, migrated))) {
    const current = (await readLibrary(key)).library;
    if (current.legacyMigrated) return current;
    throw new Error(t("promptTemplates.conflict"));
  }
  return migrated;
}

/** Save a same-merchant association, or clear the existing one. */
export async function saveScenePromptBinding(
  sceneId: number,
  templateId?: string,
): Promise<void> {
  const key = storageKey(false);
  const { previous, library } = await readLibrary(key);
  if (library.sceneBindings[sceneId] === templateId) return;
  const sceneBindings = { ...library.sceneBindings };
  if (templateId) {
    const template = library.templates.find((item) => item.id === templateId);
    if (!template) throw new Error(t("promptTemplates.missing"));
    if (!validateScenePrompts({ [sceneId]: template.prompt }))
      throw new Error(t("semanticSearch.scenePromptInvalid"));
    sceneBindings[sceneId] = templateId;
  } else {
    delete sceneBindings[sceneId];
  }
  await writeLibrary(key, previous, { ...library, sceneBindings });
}

/** Resolve the exact current text before creating a new rerank task. */
export async function resolveScenePrompt(
  sceneId: number,
): Promise<string | null> {
  const { templates, sceneBindings } = await loadScenePromptLibrary();
  const prompt = templates.find(
    (item) => item.id === sceneBindings[sceneId],
  )?.prompt;
  if (!prompt) return null;
  if (!validateScenePrompts({ [sceneId]: prompt }))
    throw new Error(t("semanticSearch.scenePromptInvalid"));
  return prompt;
}
export { optimizeMockPrompt as optimizePromptTemplate } from "@/mock/configuration/prompt-optimization";
