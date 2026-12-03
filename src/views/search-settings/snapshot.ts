import type { RerankAnnotationSettings } from "@/api/prompt-templates";
import type { SearchSettings } from "@/api/semantic-search";
import type { SearchParameters } from "./parameters";

interface SearchSnapshot {
  parameters: SearchParameters;
  annotation: RerankAnnotationSettings;
  templateName?: string;
  vectorEnabled: boolean;
  rerankEnabled: boolean;
}

type Merchant = number | string;
const defaults: SearchSnapshot = {
  parameters: {
    threshold: 0.55,
    historyDays: 30,
    suppress: false,
    rerankThreshold: 0.6,
    rerankLimit: 20,
  },
  annotation: { enabled: false },
  vectorEnabled: true,
  rerankEnabled: true,
};
const snapshots = new Map<Merchant, SearchSnapshot>();

/** Use a separate browser key for each merchant's display snapshot. */
function key(merchant: Merchant): string {
  return `search-settings-display:v1:${merchant}`;
}

/** Validate browser data before using it to populate the form. */
function isSnapshot(value: unknown): value is SearchSnapshot {
  if (!value || typeof value !== "object") return false;
  const {
    parameters: p,
    annotation: a,
    vectorEnabled,
    rerankEnabled,
    templateName,
  } = value as Partial<SearchSnapshot>;
  const score = (n: unknown) => typeof n === "number" && n >= 0 && n <= 1;
  return Boolean(
    p &&
      a &&
      score(p.threshold) &&
      score(p.rerankThreshold) &&
      p.historyDays !== null &&
      Number.isInteger(p.historyDays) &&
      p.historyDays >= 1 &&
      p.historyDays <= 3650 &&
      typeof p.suppress === "boolean" &&
      [20, 50, 100].includes(p.rerankLimit) &&
      typeof vectorEnabled === "boolean" &&
      typeof rerankEnabled === "boolean" &&
      typeof a.enabled === "boolean" &&
      (templateName === undefined || typeof templateName === "string") &&
      (a.templateId === undefined || typeof a.templateId === "string"),
  );
}

/** Read the last saved display values synchronously, falling back to defaults. */
export function readSnapshot(merchant: Merchant): SearchSnapshot {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(key(merchant)) ?? "null",
    );
    if (isSnapshot(stored)) return stored;
  } catch {
    // Blocked storage or an invalid cache must not prevent entry to the form.
  }
  return snapshots.get(merchant) ?? defaults;
}

/** Keep successful saves available in this tab even if storage is blocked. */
export function writeSnapshot(
  merchant: Merchant,
  snapshot: SearchSnapshot,
): void {
  snapshots.set(merchant, snapshot);
  try {
    localStorage.setItem(key(merchant), JSON.stringify(snapshot));
  } catch {
    // The server save succeeded; only cross-refresh recall is unavailable.
  }
}

/** Keep just display fields, never connection settings or prompt contents. */
export function makeSnapshot(
  settings: SearchSettings,
  annotation: RerankAnnotationSettings,
  templateName?: string,
): SearchSnapshot {
  return {
    parameters: {
      threshold: settings.threshold,
      historyDays: settings.historyDays,
      suppress: settings.suppress ?? false,
      rerankThreshold:
        settings.reranker?.threshold ?? defaults.parameters.rerankThreshold,
      rerankLimit: settings.rerankLimit ?? defaults.parameters.rerankLimit,
    },
    annotation: {
      enabled: annotation.enabled,
      templateId: annotation.templateId,
    },
    templateName: annotation.templateId ? templateName : undefined,
    vectorEnabled: settings.vectorEnabled !== false,
    rerankEnabled: settings.reranker?.enabled === true,
  };
}
