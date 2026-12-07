import { i18n } from "@/locales";
import { loadSearchState } from "@/api/semantic-search";
import type { SearchSettings } from "@/api/semantic-search/types";
import {
  getSearchModel,
  isSearchModelId,
  searchModelLabels,
} from "./search-models";
import type { ModelRecord } from "./types";

/** 按关键字筛选已配置的检索模型，并应用本地卡片状态。 */
export function listSupplementalModels(
  settings: SearchSettings,
  overrides: Record<string, boolean | null>,
  query = "",
  iteration?: boolean,
) {
  const rows: ModelRecord[] = [];
  // 检索服务不参与 SALT 状态筛选。
  if (iteration !== undefined) return rows;
  const matches = (name: string) =>
    name.toLowerCase().includes(query.toLowerCase());
  const configuredEndpoints = {
    "search-vector": settings.endpoint,
    "search-generation": settings.generation?.endpoint,
    "search-multimodal": settings.multimodal?.endpoint,
    "search-reranker": settings.reranker?.endpoint,
  };
  for (const key of Object.keys(searchModelLabels).filter(isSearchModelId)) {
    if (overrides[key] === null) continue;
    // 回退配置仅供检索使用，空地址和模拟地址都不代表已接入。
    const endpoint = configuredEndpoints[key]?.trim();
    if (
      !endpoint ||
      /^(?:mock:\/\/|https?:\/\/mock\.invalid(?:[/:?#]|$))/i.test(endpoint)
    )
      continue;
    const model = getSearchModel(settings, key);
    const service = i18n.global.t(`semanticSearch.${searchModelLabels[key]}`);
    if (![service, model.model].some(matches)) continue;
    rows.push({
      key,
      name: model.model || service,
      description: model.description ?? service,
      endpoint: model.endpoint,
      apiKey: "",
      protocol: "",
      labels: [],
      selfIterationEnabled: false,
      selfIterationSupported: false,
      enabled: overrides[key] ?? model.enabled,
      status: "notReady",
      version: "",
      updatedAt: "-",
    });
  }
  return rows;
}

/** 工作流原型按需读取实际检索配置。 */
export async function loadSupplementalModels(
  overrides: Record<string, boolean | null>,
) {
  try {
    const { settings } = await loadSearchState();
    // 工作流读取服务实际开关，同时沿用目录删除记录。
    const removed = Object.fromEntries(
      Object.entries(overrides).filter(([, value]) => value === null),
    );
    return { rows: listSupplementalModels(settings, removed) };
  } catch (searchError: unknown) {
    return { rows: [], searchError };
  }
}
