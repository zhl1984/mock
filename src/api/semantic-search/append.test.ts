import { expect, it } from "vitest";
import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { initialSearchState } from "./seed";
import { appendCandidatesToDataset, loadSearchState } from "./index";
useMockFileStorage();

it("appends unique members, reuses vectors and removes only confirmed candidates", async () => {
  const state = structuredClone(initialSearchState);
  const target = state.datasets[2]!;
  target.sampleIds = ["img-001"];
  target.vectorIds = [];
  state.candidates = ["img-001", "img-002", "img-003"].map((sampleId) => ({
    sampleId,
    addedAt: "now",
    contexts: [],
    generatedIds: [],
  }));
  await writeTestMockRecord("semantic-search-design-v1", state);
  const result = await appendCandidatesToDataset(target.id, [
    "img-001",
    "img-002",
    "img-002",
  ]);
  expect(result).toEqual({
    datasetId: target.id,
    added: 1,
    skipped: 1,
    removed: 2,
  });
  const after = await loadSearchState();
  expect(after.datasets[2]?.sampleIds).toEqual(["img-001", "img-002"]);
  expect(after.datasets[2]?.vectorIds).toEqual(["img-001", "img-002"]);
  expect(after.datasets[2]?.imported).toBe(2);
  expect(after.datasets[2]?.name).toBe(target.name);
  expect(after.candidates.map((row) => row.sampleId)).toEqual(["img-003"]);
});

it("does not mutate either side for stale candidates, unavailable targets or running jobs", async () => {
  const state = structuredClone(initialSearchState);
  state.candidates = [
    { sampleId: "img-001", addedAt: "now", contexts: [], generatedIds: [] },
  ];
  await writeTestMockRecord("semantic-search-design-v1", state);
  for (const [id, ids] of [
    [999, ["img-001"]],
    [910001, []],
    [910001, ["img-001", "missing"]],
  ] as const) {
    await expect(appendCandidatesToDataset(id, [...ids])).rejects.toThrow();
    expect(await loadSearchState()).toEqual(state);
  }
  state.datasets[0]!.vectorState = "running";
  await writeTestMockRecord("semantic-search-design-v1", state);
  await expect(
    appendCandidatesToDataset(910001, ["img-001"]),
  ).rejects.toThrow();
  expect(await loadSearchState()).toEqual(state);
});
