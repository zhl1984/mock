import { beforeEach, expect, it, vi } from "vitest";
import {
  RERANK_CAPTION_TEMPLATE_ID,
  RERANK_DATASET_ID,
  RERANK_QUERY,
  RERANK_TEXT,
  RERANK_VISUAL,
  getRerankCaption,
  getRerankValidationModel,
  replayRerankWorkflow,
  updateRerankValidationModel,
} from "./rerank-workflow";
import workflowGraph from "@/test/rerank-workflow-graph.json";
import type { WorkflowGraph } from "./ops-workflows";

const { storage, settings, templates } = vi.hoisted(() => ({
  storage: new Map<string, unknown>(),
  settings: vi.fn(),
  templates: vi.fn(),
}));
vi.mock("./prompt-templates", () => ({
  getDatasetPromptSettings: settings,
  listDatasetPromptTemplates: templates,
}));
vi.mock("./mock-storage", () => ({
  readMockStorage: async (key: string) => storage.get(key) ?? null,
  compareAndSwapMockStorage: async (
    key: string,
    previous: unknown,
    next: unknown,
  ) => {
    if ((storage.get(key) ?? null) !== previous) return false;
    storage.set(key, next);
    return true;
  },
}));

beforeEach(() => {
  storage.clear();
  settings.mockReset().mockResolvedValue({
    enabled: true,
    templateId: RERANK_CAPTION_TEMPLATE_ID,
  });
  templates
    .mockReset()
    .mockResolvedValue([
      { id: RERANK_CAPTION_TEMPLATE_ID, prompt: "中文描述" },
    ]);
  storage.set("rerank-workflow-evidence", {
    datasetId: RERANK_DATASET_ID,
    query: RERANK_QUERY,
    captionModel: "模型输出来源",
    captionPrompt: "中文描述",
    samples: [
      {
        id: 1,
        name: "测试图片",
        width: 64,
        height: 64,
        caption: "道路上有一辆汽车",
      },
    ],
    runs: [
      {
        model: RERANK_VISUAL,
        revision: "visual-rev",
        durationSeconds: 1,
        scores: [{ sampleId: 1, score: 0.4 }],
      },
      {
        model: RERANK_TEXT,
        revision: "text-rev",
        durationSeconds: 0.2,
        scores: [{ sampleId: 1, score: 0.88 }],
      },
    ],
  });
});

/** A fresh draft mirrors the graph opened from the work list. */
function draft(): WorkflowGraph {
  return structuredClone(workflowGraph) as WorkflowGraph;
}

it("switches the captured input route and returns the associated sample caption", async () => {
  const graph = draft();
  await expect(replayRerankWorkflow(graph)).resolves.toMatchObject({
    model: RERANK_VISUAL,
    text: false,
  });
  graph.nodes[1].params.rerankValidationModel = RERANK_TEXT;
  await expect(replayRerankWorkflow(graph)).resolves.toMatchObject({
    model: RERANK_TEXT,
    revision: "text-rev",
    text: true,
    results: [{ sampleId: 1, score: 0.88 }],
  });
  await expect(getRerankCaption("1")).resolves.toMatchObject([
    { sampleId: "1", result: { caption: "道路上有一辆汽车" } },
  ]);
  graph.nodes[1].params.rerankValidationModel = RERANK_VISUAL;
  await expect(replayRerankWorkflow(graph)).resolves.toMatchObject({
    model: RERANK_VISUAL,
  });
});

it("rejects disconnected graphs and does not fall back after model disable or delete", async () => {
  const graph = draft();
  graph.nodes[1].params.rerankValidationModel = RERANK_TEXT;
  await updateRerankValidationModel(false);
  await expect(replayRerankWorkflow(graph)).rejects.toThrow();
  await updateRerankValidationModel(true);
  await expect(replayRerankWorkflow(graph)).resolves.toMatchObject({
    model: RERANK_TEXT,
  });
  await updateRerankValidationModel(null);
  await expect(getRerankValidationModel()).resolves.toBeNull();
  await expect(replayRerankWorkflow(graph)).rejects.toThrow();
  graph.nodes[1].params.rerankValidationModel = RERANK_VISUAL;
  graph.links = graph.links.filter((link) => link.from !== "rerank");
  await expect(replayRerankWorkflow(graph)).rejects.toThrow();
});

it("only requires the caption branch when the text model is selected", async () => {
  const graph = draft();
  graph.links = graph.links.filter((link) => link.output !== "PROMPT");
  await expect(replayRerankWorkflow(graph)).resolves.toMatchObject({
    model: RERANK_VISUAL,
  });
  graph.nodes[1].params.rerankValidationModel = RERANK_TEXT;
  await expect(replayRerankWorkflow(graph)).rejects.toThrow();
});

it("does not replay text scores after the source prompt is edited", async () => {
  const graph = draft();
  graph.nodes[1].params.rerankValidationModel = RERANK_TEXT;
  templates.mockResolvedValue([
    { id: RERANK_CAPTION_TEMPLATE_ID, prompt: "已修改正文" },
  ]);
  await expect(replayRerankWorkflow(graph)).rejects.toThrow(
    "当前提示词与文本重排记录不一致",
  );
});
