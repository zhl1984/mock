import { expect, it } from "vitest";
import { applySearchParameters } from "./parameters";

const settings = {
  endpoint: "vector",
  model: "vector",
  threshold: 0.6,
  historyDays: 30,
  connections: [],
  reranker: { enabled: true, endpoint: "rank", model: "rank", threshold: 0.5 },
};
const draft = {
  threshold: 0.7,
  historyDays: 60,
  suppress: true,
  rerankThreshold: 0.8,
  rerankLimit: 20 as const,
};

it("applies valid parameters and rejects empty or out of range enabled parameters", () => {
  expect(applySearchParameters(settings, draft)).toMatchObject({
    threshold: 0.7,
    historyDays: 60,
    suppress: true,
    rerankLimit: 20,
    reranker: { threshold: 0.8 },
  });
  expect(
    applySearchParameters(settings, { ...draft, historyDays: 2.5 }),
  ).toBeNull();
  expect(
    applySearchParameters(settings, { ...draft, rerankThreshold: null }),
  ).toBeNull();
});

it("preserves disabled values and ignores stale invalid drafts for those models", () => {
  const noVector = { ...settings, vectorEnabled: false, suppress: false };
  expect(
    applySearchParameters(noVector, { ...draft, threshold: null }),
  ).toMatchObject({
    threshold: 0.6,
    historyDays: 30,
    suppress: false,
    reranker: { threshold: 0.8 },
  });
  const noRerank = {
    ...settings,
    rerankLimit: 100 as const,
    reranker: { ...settings.reranker, enabled: false },
  };
  expect(
    applySearchParameters(noRerank, { ...draft, rerankThreshold: null }),
  ).toMatchObject({ reranker: noRerank.reranker, rerankLimit: 100 });
});
