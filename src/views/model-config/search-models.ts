import {
  defaultGenerationSettings,
  defaultMultimodalSettings,
  defaultRerankerSettings,
  type SearchSettings,
} from "@/api/semantic-search";

export const searchModelLabels = {
  "search-vector": "service",
  "search-generation": "generationService",
  "search-multimodal": "multimodalService",
  "search-reranker": "rerankerService",
} as const;
export type SearchModelId = keyof typeof searchModelLabels;

export interface SearchModelDraft {
  endpoint: string;
  model: string;
  enabled: boolean;
  designers?: string[];
  description?: string;
}

/** 将固定模型作为列表前缀，跨页最多补读一个常规模型分页。 */
export async function paginateWithSearchModels<T>(
  fixed: T[],
  page: number,
  size: number,
  load: (page: number) => Promise<{ list: T[]; total: number }>,
): Promise<{ list: T[]; total: number }> {
  const offset = (page - 1) * size;
  const rows = fixed.slice(offset, offset + size);
  const start = Math.max(0, offset - fixed.length);
  const firstPage = Math.floor(start / size) + 1;
  const first = await load(firstPage);
  const end = (start % size) + size - rows.length;
  const next =
    end > size && firstPage * size < first.total
      ? (await load(firstPage + 1)).list
      : [];
  return {
    list: [...rows, ...[...first.list, ...next].slice(start % size, end)],
    total: fixed.length + first.total,
  };
}

/** 固定服务使用独立 ID，避免与模型管理的数字 ID 冲突。 */
export function isSearchModelId(id: unknown): id is SearchModelId {
  return (
    typeof id === "string" &&
    Object.prototype.hasOwnProperty.call(searchModelLabels, id)
  );
}

/** 保持检索配置原有的旧版本默认行为，并隔离编辑草稿。 */
export function getSearchModel(
  settings: SearchSettings,
  id: SearchModelId,
): SearchModelDraft {
  const saved = settings.modelDetails?.[id];
  const details = saved && {
    designers: Array.isArray(saved.designers) ? [...saved.designers] : [],
    description: typeof saved.description === "string" ? saved.description : "",
  };
  switch (id) {
    case "search-vector":
      return {
        ...details,
        endpoint: settings.endpoint,
        model: settings.model,
        enabled: settings.vectorEnabled ?? true,
      };
    case "search-generation":
      return {
        ...(settings.generation ?? defaultGenerationSettings),
        ...details,
      };
    case "search-multimodal":
    case "search-reranker": {
      const { enabled, endpoint, model } =
        id === "search-multimodal"
          ? (settings.multimodal ?? defaultMultimodalSettings)
          : (settings.reranker ?? defaultRerankerSettings);
      return { enabled, endpoint, model, ...details };
    }
  }
}

/** 保存当前模型的参数和表单信息，保留最新启停状态及其他模型配置。 */
export function mergeSearchModel(
  settings: SearchSettings,
  id: SearchModelId,
  draft: SearchModelDraft,
): SearchSettings {
  const { model } = draft;
  const { enabled } = getSearchModel(settings, id);
  const endpoint = draft.endpoint.trim();
  const service = { enabled, endpoint, model };
  if (draft.designers !== undefined && draft.description !== undefined) {
    settings = {
      ...settings,
      modelDetails: {
        ...settings.modelDetails,
        [id]: {
          designers: [...draft.designers],
          description: draft.description,
        },
      },
    };
  }
  switch (id) {
    case "search-vector":
      return {
        ...settings,
        endpoint,
        model,
        vectorEnabled: enabled,
      };
    case "search-generation":
      return { ...settings, generation: service };
    case "search-multimodal":
      return {
        ...settings,
        multimodal: { ...settings.multimodal, ...service },
      };
    case "search-reranker":
      return { ...settings, reranker: { ...settings.reranker, ...service } };
  }
}

/** 列表操作仅修改目标模型的启停值，保留原接入参数。 */
export function setSearchModelEnabled(
  settings: SearchSettings,
  id: SearchModelId,
  enabled: boolean,
): SearchSettings {
  switch (id) {
    case "search-vector":
      return { ...settings, vectorEnabled: enabled };
    case "search-generation":
      return {
        ...settings,
        generation: {
          ...(settings.generation ?? defaultGenerationSettings),
          enabled,
        },
      };
    case "search-multimodal":
      return {
        ...settings,
        multimodal: {
          ...(settings.multimodal ?? defaultMultimodalSettings),
          enabled,
        },
      };
    case "search-reranker":
      return {
        ...settings,
        reranker: {
          ...(settings.reranker ?? defaultRerankerSettings),
          enabled,
        },
      };
  }
}
