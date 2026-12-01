import { beforeEach, expect, it, vi } from "vitest";
const transport = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./remote", () => ({ remoteRequest: transport.request }));
import {
  startRerank,
  getRerankTask,
  pauseRerank,
  resumeRerank,
  updateRerankThreshold,
} from "./rerank";
const task = {
  id: "job",
  searchId: "search",
  userId: "u",
  status: "running",
  sampleIds: ["a", "b"],
  results: [{ sampleId: "a", rerankScore: 0.8 }],
  failures: [],
  activeSampleId: "b",
  completed: 1,
  total: 2,
  model: "Qwen3-VL-Reranker-2B",
  revision: "rev",
  threshold: null,
};
beforeEach(() =>
  transport.request.mockReset().mockResolvedValue(structuredClone(task)),
);
it("accepts legacy task responses for pure rerank but requires a snapshot for annotation", async () => {
  await expect(
    startRerank("u", "search", ["a", "b"], null, null),
  ).resolves.toMatchObject({ id: "job" });
  await expect(
    startRerank("u", "search", ["a", "b"], null, "描述图片"),
  ).rejects.toThrow();
  transport.request.mockResolvedValue({
    ...task,
    annotationPromptVersion: null,
  });
  await expect(
    startRerank("u", "search", ["a", "b"], null, "描述图片"),
  ).rejects.toThrow();
});
it("creates a snapshot-bound task and polls true progress", async () => {
  expect(await startRerank("u", "search", ["a", "b"], null)).toEqual(task);
  expect(transport.request).toHaveBeenLastCalledWith(
    "POST",
    "/searches/search/rerank",
    { userId: "u", sampleIds: ["a", "b"], threshold: null },
  );
  await getRerankTask("u", "job");
  expect(transport.request).toHaveBeenLastCalledWith(
    "GET",
    "/rerank-tasks/job?userId=u",
  );
});
it("pause, resume, retry and threshold use distinct operations", async () => {
  await pauseRerank("u", "job");
  expect(transport.request).toHaveBeenLastCalledWith(
    "POST",
    "/rerank-tasks/job/pause",
    { userId: "u" },
  );
  await resumeRerank("u", "job", true);
  expect(transport.request).toHaveBeenLastCalledWith(
    "POST",
    "/rerank-tasks/job/resume",
    { userId: "u", retryFailed: true },
  );
  await updateRerankThreshold("u", "job", 0.5);
  expect(transport.request).toHaveBeenLastCalledWith(
    "PUT",
    "/rerank-tasks/job/threshold",
    { userId: "u", threshold: 0.5 },
  );
});
it.each([
  null,
  { ...task, completed: 3 },
  { ...task, results: [{ sampleId: "a", rerankScore: NaN }] },
  { ...task, activeSampleId: "other" },
  { ...task, userId: "someone" },
  { ...task, results: [{ sampleId: "outside", rerankScore: 0.5 }] },
])("rejects invalid progress and cross-user responses", async (result) => {
  transport.request.mockResolvedValue(result);
  await expect(getRerankTask("u", "job")).rejects.toThrow();
});
