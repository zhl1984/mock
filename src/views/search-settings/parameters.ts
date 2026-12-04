import type { SearchSettings } from "@/api/semantic-search";

export const MAX_HISTORY_DAYS = 30;

export interface SearchParameters {
  threshold: number | null;
  historyDays: number | null;
  suppress: boolean;
  rerankThreshold: number | null;
  rerankLimit: NonNullable<SearchSettings["rerankLimit"]>;
}

/** Validate and apply only parameters whose models are still enabled. */
export function applySearchParameters(
  settings: SearchSettings,
  draft: SearchParameters,
): SearchSettings | null {
  const next = { ...settings };
  const validScore = (value: number | null): value is number =>
    value !== null && Number.isFinite(value) && value >= 0 && value <= 1;
  if (settings.vectorEnabled !== false) {
    const { threshold, historyDays } = draft;
    if (
      !validScore(threshold) ||
      historyDays === null ||
      !Number.isSafeInteger(historyDays) ||
      historyDays < 1 ||
      historyDays > MAX_HISTORY_DAYS
    )
      return null;
    next.threshold = threshold;
    next.historyDays = historyDays;
    next.suppress = draft.suppress;
  }
  if (settings.reranker?.enabled) {
    if (!validScore(draft.rerankThreshold)) return null;
    // Keep the saved score at the same precision as the form.
    next.reranker = {
      ...settings.reranker,
      threshold:
        Math.round((draft.rerankThreshold + Number.EPSILON) * 100) / 100,
    };
    next.rerankLimit = draft.rerankLimit;
  }
  return next;
}
