import { expect, it } from "vitest";
import type { SearchSettings } from "@/api/semantic-search/types";
import { getSearchModel, mergeSearchModel } from "./search-models";

it("merges one model into fresh settings without overwriting other services", () => {
  const fresh: SearchSettings = {
    endpoint: "https://example.test/vector",
    model: "vector",
    threshold: 0.64,
    historyDays: 45,
    connections: [],
    multimodal: { enabled: true, endpoint: "image", model: "current" },
    reranker: {
      enabled: false,
      endpoint: "rank",
      model: "rank",
      threshold: 0.72,
    },
  };
  const draft = getSearchModel(fresh, "search-reranker");
  expect(draft).not.toHaveProperty("threshold");
  const next = mergeSearchModel(fresh, "search-reranker", {
    ...draft,
    enabled: true, // Stale edit draft from before the service was turned off.
    model: "new-rank",
  });
  expect(next.reranker).toEqual({
    ...fresh.reranker,
    enabled: false,
    model: "new-rank",
  });
  expect(next.multimodal).toBe(fresh.multimodal);
  expect(next.historyDays).toBe(45);
  expect(fresh.reranker?.enabled).toBe(false);
});

it("keeps retrieval and prompt settings out of model drafts and preserves them when saving", () => {
  const settings: SearchSettings = {
    endpoint: "https://example.test/vector",
    model: "vector",
    threshold: 0.6,
    historyDays: 30,
    connections: [],
    generation: { enabled: true, endpoint: "generation", model: "current" },
    multimodal: {
      enabled: true,
      endpoint: "image",
      model: "current",
      scenePrompts: { "1": "prompt" },
    },
  };
  const draft = getSearchModel(settings, "search-vector");
  expect(draft).not.toHaveProperty("historyDays");
  const multimodal = getSearchModel(settings, "search-multimodal");
  expect(multimodal).not.toHaveProperty("scenePrompts");
  const saved = mergeSearchModel(settings, "search-vector", {
    ...draft,
    model: "new-vector",
  });
  expect(saved.historyDays).toBe(30);
  expect(saved.threshold).toBe(0.6);
  expect(saved.generation).toBe(settings.generation);
  expect(
    mergeSearchModel(saved, "search-multimodal", {
      ...multimodal,
      model: "new-image",
    }).multimodal?.scenePrompts,
  ).toEqual({ "1": "prompt" });
});

it("reopens saved model details and clears them without changing another model", () => {
  const settings: SearchSettings = {
    endpoint: "https://example.test/vector",
    model: "vector",
    threshold: 0.6,
    historyDays: 30,
    connections: [],
    modelDetails: {
      "search-reranker": { designers: ["pointCloud"], description: "重排" },
    },
  };
  const saved = mergeSearchModel(settings, "search-vector", {
    ...getSearchModel(settings, "search-vector"),
    designers: ["image"],
    description: "图文匹配",
  });
  const reopened = getSearchModel(saved, "search-vector");
  expect(reopened).toMatchObject({
    designers: ["image"],
    description: "图文匹配",
  });

  const cleared = mergeSearchModel(saved, "search-vector", {
    ...reopened,
    designers: [],
    description: "",
  });
  expect(getSearchModel(cleared, "search-vector")).toMatchObject({
    designers: [],
    description: "",
  });
  expect(cleared.modelDetails?.["search-reranker"]).toEqual(
    settings.modelDetails?.["search-reranker"],
  );
});
