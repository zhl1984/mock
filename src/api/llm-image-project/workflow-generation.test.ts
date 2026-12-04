import { expect, it, vi } from "vitest";
import { createDefaultLlmConfig } from "./defaults";
import {
  createProjectExecution,
  decideTask,
  generatePending,
  markSampleReviewed,
} from "./domain";
import { generateWorkflowPending } from "./workflow-generation";
import { runPromptTemplateTrial } from "@/api/prompt-template-trial";

vi.mock("@/api/workflow-resources", () => ({
  loadWorkflowSampleImage: async () => new File([], "sample.jpg"),
}));
vi.mock("@/api/prompt-template-trial", () => ({
  preparePromptTrialSample: async () => ({
    image: "pixels",
    width: 50,
    height: 50,
  }),
  runPromptTemplateTrial: vi.fn(),
}));

it("uses the frozen model and prompt, retries failed samples, then publishes after both reviews", async () => {
  const config = createDefaultLlmConfig();
  config.workflow = {
    id: "WF-2d",
    name: "2D",
    version: 1,
    designer: "llm-image-annotation-workbench",
  };
  config.modelId = "vision";
  config.prompt = "图像宽度 {image_width}";
  config.samples = ["1", "2"].map((id) => ({
    id,
    name: id,
    imageUrl: "/image.png",
    imageWidth: 100,
    imageHeight: 100,
  }));
  config.levelCount = 2;
  config.templateMappings = { car: "car-id" };
  const project = createProjectExecution("PJ-local", "2D", 1, config, 10);
  generatePending(project);
  expect(project.tasks[0]?.samples.map((sample) => sample.status)).toEqual([
    "waiting",
    "waiting",
  ]);
  const response = {
    model: "vision",
    elapsedMs: 20,
    output:
      '{"objects":[{"label":"car","bbox":[5,10,20,30]}],"tags":{},"caption":"车辆"}',
  };
  vi.mocked(runPromptTemplateTrial)
    .mockResolvedValue(response)
    .mockRejectedValueOnce(new Error("temporary"));
  const [task] = project.tasks;
  await generateWorkflowPending(project, task!.annotationTaskId);
  expect(task!.generation).toBe("failed");
  expect(task!.samples[1]?.result?.objects[0]).toMatchObject({
    mappedLabel: "car-id",
    bbox: [10, 20, 40, 60],
  });
  await generateWorkflowPending(project, task!.annotationTaskId);
  expect(runPromptTemplateTrial).toHaveBeenCalledTimes(3);
  expect(runPromptTemplateTrial).toHaveBeenCalledWith(
    "图像宽度 50",
    "pixels",
    "vision",
  );
  for (const reviewId of task!.reviewTaskIds) {
    for (const sample of task!.samples)
      markSampleReviewed(project, reviewId, sample.id, "pass");
    decideTask(project, reviewId, "pass");
  }
  expect(project.published).toHaveLength(2);
});
