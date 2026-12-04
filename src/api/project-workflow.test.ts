import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import type { WorkflowRecord } from "./ops-workflows";
import {
  assertWorkflowDataset,
  listProjectWorkflowReleases,
  publishProjectWorkflow,
} from "./project-workflow";
import { createProjectDesign } from "./project-design";
import { embodiedProjectDesignSeed } from "./project-design-seed";
import {
  createDefaultLlmConfig,
  decideLlmTask,
  getLlmProject,
  getLlmPublishedResults,
  getLlmWorkbenchContext,
  reviewLlmSample,
  runLlmPendingTasks,
  saveLlmSampleResult,
} from "./llm-image-project";
import { runPromptTemplateTrial } from "./prompt-template-trial";

const mocks = vi.hoisted(() => ({ merchantId: 31, prompt: "原始提示词" }));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({
    user: { roleCode: "R0", merchantId: mocks.merchantId },
  }),
}));
vi.mock("./prompt-templates", () => ({
  listDatasetPromptTemplates: async () => [
    { id: "p", name: "模板", prompt: mocks.prompt },
  ],
}));
vi.mock("./quality-plan", () => ({
  getQualityPlanDetailApi: async () => ({
    name: "两级质检",
    levels: [
      { levelOrder: 2, scope: "sample", sampleRate: 50 },
      { levelOrder: 1, scope: "full" },
    ],
  }),
}));
vi.mock("./workflow-resources", () => ({
  getWorkflowModels: async () => ({
    multimodal: [
      { value: "vision", label: "vision" },
      { value: "vision-v2", label: "vision-v2" },
    ],
  }),
  getWorkflowDatasetTypes: async () => [
    { value: "image", formats: ["images"] },
  ],
  getWorkflowDatasets: async () => ({ entries: [{ id: 10, type: "IMAGE" }] }),
  loadWorkflowSampleImage: async () => new File([], "sample.jpg"),
  getWorkflowLabelTemplates: async () => [
    { id: "l", name: "标签", modelMatch: "yes" },
  ],
  getWorkflowTemplateLabels: async () => [{ value: "car-id", label: "车辆" }],
}));
vi.mock("./prompt-template-trial", () => ({
  preparePromptTrialSample: async () => ({
    image: "pixels",
    width: 100,
    height: 100,
  }),
  runPromptTemplateTrial: vi.fn(),
}));
useMockFileStorage();
beforeEach(() => {
  vi.stubGlobal("__WORKFLOW_EXECUTION__", true);
  mocks.merchantId = 31;
  mocks.prompt = "原始提示词";
  vi.mocked(runPromptTemplateTrial).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

/** The example uses generated node identities and the same ports as the canvas. */
function draft(): WorkflowRecord {
  const steps = [
    ["trigger", "WorkflowProject", { trialCount: "1" }],
    ["dataset", "WorkflowDataset", { datasetType: "image" }],
    ["prompt", "WorkflowPrompt", { templateId: "p" }],
    ["model", "WorkflowMultimodal", { modelId: "vision" }],
    [
      "mapping",
      "WorkflowMapResult",
      {
        labelTemplateId: "l",
        templateMappings: '{"car":"car-id"}',
        objectsPath: "objects",
        labelPath: "label",
        geometryPath: "bbox",
      },
    ],
    [
      "workbench",
      "WorkflowWorkbench",
      { designer: "llm-image-annotation-workbench", labelTemplateId: "l" },
    ],
    ["review", "WorkflowQuality", { qualityPlanId: "1" }],
    ["output", "WorkflowOutput", { destination: "publish" }],
  ] as const;
  const links = [
    ["trigger", "WORKFLOW_START", "dataset"],
    ["dataset", "SAMPLES", "model"],
    ["prompt", "PROMPT", "model"],
    ["model", "WORKFLOW_RESULT", "mapping"],
    ["mapping", "WORKBENCH_DRAFT", "workbench"],
    ["workbench", "SUBMITTED", "review"],
    ["review", "APPROVED", "output"],
  ] as const;
  return {
    id: "WF-2d",
    name: "2D 生产",
    description: "",
    creator: "管理员",
    createdAt: "",
    enabled: false,
    graph: {
      nodes: steps.map(([id, type, params]) => ({
        id,
        type,
        params,
        x: 0,
        y: 0,
      })),
      links: links.map(([from, output, to]) => ({
        from,
        to,
        output,
        input: output,
      })),
    },
  };
}

it("publishes a connected project plan and keeps old resource versions isolated", async () => {
  const graph = draft();
  const first = await publishProjectWorkflow(graph);
  expect(first).toMatchObject({
    version: 1,
    qualityPlan: { reviewPercents: [100, 50] },
  });
  expect(first.generation.prompt).toBe("原始提示词");
  mocks.prompt = "新提示词";
  expect((await publishProjectWorkflow(graph)).version).toBe(2);
  expect(
    (await listProjectWorkflowReleases()).map((plan) => plan.generation.prompt),
  ).toEqual(["原始提示词", "新提示词"]);
  graph.graph.links.pop();
  await expect(publishProjectWorkflow(graph)).rejects.toThrow();
  mocks.merchantId = 32;
  expect(await listProjectWorkflowReleases()).toEqual([]);
});

it("rejects an unsupported review designer at publish time", async () => {
  const graph = draft();
  graph.graph.nodes.find(({ id }) => id === "review")!.params.reviewDesigner =
    "medical-annotation-workbench";
  await expect(publishProjectWorkflow(graph)).rejects.toThrow();
  expect(await listProjectWorkflowReleases()).toEqual([]);
});

it.each(["review-edit", "review-only"])(
  "从已发布方案创建项目并按 %s 审核、返工和发布",
  async (reviewMode) => {
    const graph = draft();
    graph.graph.nodes.find(({ id }) => id === "review")!.params.reviewMode =
      reviewMode;
    await publishProjectWorkflow(graph);
    const [plan] = await listProjectWorkflowReleases();
    await assertWorkflowDataset(plan!, 10);
    await expect(assertWorkflowDataset(plan!, 20)).rejects.toThrow();
    const created = await createProjectDesign({
      ...embodiedProjectDesignSeed,
      projectType: "llm-image-annotation",
      projectName: "工作流 2D",
      datasetId: 10,
      batchSize: 1,
      llmImage: {
        ...createDefaultLlmConfig(),
        ...plan!.generation,
        workflow: {
          id: plan!.id,
          name: plan!.name,
          version: plan!.version,
          designer: plan!.designer,
          workbenches: plan!.workbenches,
        },
        levelCount: plan!.qualityPlan.reviewPercents.length,
        samples: [
          {
            id: "7",
            name: "图片",
            imageUrl: "/synthetic.png",
            imageWidth: 100,
            imageHeight: 100,
          },
        ],
      },
    });
    const code = created.projectCode;
    const [task] = (await getLlmProject(code))!.tasks;
    const annotationId = task!.annotationTaskId;
    const [first, second] = task!.reviewTaskIds;
    const raw = { objects: [{ label: "car", bbox: [5, 10, 20, 30] }] };
    vi.mocked(runPromptTemplateTrial).mockResolvedValue({
      model: "vision",
      output: JSON.stringify(raw),
      elapsedMs: 1,
    });
    mocks.prompt = "新版提示词";
    graph.graph.nodes.find(({ id }) => id === "review")!.params.reviewMode =
      reviewMode === "review-only" ? "review-edit" : "review-only";
    graph.graph.nodes.find(({ id }) => id === "model")!.params.modelId =
      "vision-v2";
    const updated = await publishProjectWorkflow(graph);
    const nextProject = await createProjectDesign({
      ...created,
      llmImage: {
        ...created.llmImage!,
        ...updated.generation,
        workflow: {
          id: updated.id,
          name: updated.name,
          version: updated.version,
          designer: updated.designer,
          workbenches: updated.workbenches,
        },
      },
    });
    // 暂停试点时，已有项目不可触发模型；恢复试点后仍使用原方案。
    vi.stubGlobal("__WORKFLOW_EXECUTION__", false);
    await expect(runLlmPendingTasks(code, annotationId)).rejects.toThrow();
    expect(runPromptTemplateTrial).not.toHaveBeenCalled();
    vi.stubGlobal("__WORKFLOW_EXECUTION__", true);
    await runLlmPendingTasks(code, annotationId);
    expect(runPromptTemplateTrial).toHaveBeenCalledWith(
      "原始提示词",
      "pixels",
      "vision",
    );
    expect(await getLlmWorkbenchContext(code, first!, "7")).toMatchObject({
      canEdit: reviewMode === "review-edit",
      designer: "llm-image-annotation-workbench",
      mode: reviewMode,
      project: {
        config: {
          workflow: { version: 1, designer: "llm-image-annotation-workbench" },
        },
      },
      sample: { result: { objects: [{ mappedLabel: "car-id" }] } },
    });
    if (reviewMode === "review-only")
      await expect(
        saveLlmSampleResult(code, first!, "7", raw),
      ).rejects.toThrow();
    await reviewLlmSample(code, first!, "7", "reject", "边框偏小");
    await decideLlmTask(code, first!, "reject", "修正边框");
    expect(await getLlmWorkbenchContext(code, annotationId, "7")).toMatchObject(
      {
        canEdit: true,
        mode: "rework",
      },
    );
    await saveLlmSampleResult(code, annotationId, "7", {
      objects: [{ label: "car", bbox: [5, 10, 25, 30] }],
    });
    await runLlmPendingTasks(code, annotationId);
    expect(runPromptTemplateTrial).toHaveBeenCalledTimes(1);
    await reviewLlmSample(code, first!, "7", "pass");
    await decideLlmTask(code, first!, "pass");
    expect(await getLlmPublishedResults(10, "7")).toEqual([]);
    await reviewLlmSample(code, second!, "7", "pass");
    await decideLlmTask(code, second!, "pass");
    expect(await getLlmPublishedResults(10, "7")).toMatchObject([
      {
        projectCode: code,
        result: { raw, objects: [{ bbox: [5, 10, 25, 30] }] },
      },
    ]);
    const [newTask] = (await getLlmProject(nextProject.projectCode))!.tasks;
    vi.mocked(runPromptTemplateTrial).mockResolvedValue({
      model: "vision-v2",
      output: JSON.stringify(raw),
      elapsedMs: 1,
    });
    await runLlmPendingTasks(
      nextProject.projectCode,
      newTask!.annotationTaskId,
    );
    expect(runPromptTemplateTrial).toHaveBeenLastCalledWith(
      "新版提示词",
      "pixels",
      "vision-v2",
    );
    expect(
      await getLlmWorkbenchContext(
        nextProject.projectCode,
        newTask!.reviewTaskIds[0]!,
      ),
    ).toMatchObject({
      canEdit: reviewMode === "review-only",
      mode: reviewMode === "review-only" ? "review-edit" : "review-only",
      project: { config: { workflow: { version: 2 } } },
    });
  },
);
