import { i18n } from "@/locales";
import { getRerankValidationModel } from "@/api/rerank-workflow";
import { loadSearchState } from "@/api/semantic-search";
import { mapModelRecord } from "./model-record";
import {
  getSearchModel,
  isSearchModelId,
  searchModelLabels,
} from "./search-models";
import type { ModelRecord } from "./types";

/** Read the entries shown before the backend model pages under the same access rules. */
export async function loadSupplementalModels(
  admin: boolean,
  overrides: Record<string, boolean | null>,
  query = "",
  iteration?: boolean,
) {
  const [search, validation] = await Promise.allSettled([
    admin && iteration === undefined ? loadSearchState() : undefined,
    admin ? getRerankValidationModel() : undefined,
  ]);
  const rows: ModelRecord[] = [];
  const matches = (name: string) =>
    name.toLowerCase().includes(query.toLowerCase());
  const local =
    validation.status === "fulfilled" ? validation.value : undefined;
  if (local && iteration !== true && matches(local.modelName))
    rows.push(mapModelRecord(local));
  if (search.status === "fulfilled" && search.value) {
    const { settings } = search.value;
    for (const key of Object.keys(searchModelLabels).filter(isSearchModelId)) {
      if (overrides[key] === null) continue;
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
        enabled: model.enabled,
        status: "notReady",
        version: "",
        updatedAt: "-",
        confidence: "-",
      });
    }
  }
  return {
    rows,
    hasLocal: Boolean(local),
    searchError:
      search.status === "rejected" ? (search.reason as unknown) : undefined,
    validationError:
      validation.status === "rejected"
        ? (validation.reason as unknown)
        : undefined,
  };
}
