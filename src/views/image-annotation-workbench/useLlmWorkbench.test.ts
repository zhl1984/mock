import { describe, expect, it, vi, beforeEach } from "vitest";
import type { JsonValue } from "@/api/llm-image-project/types";
import {
  getLlmProject,
  getLlmWorkbenchContext,
  saveLlmSampleResult,
  reviewLlmSample,
  decideLlmTask,
} from "@/api/llm-image-project";
import { useLlmWorkbench } from "./useLlmWorkbench";
import { toCanvasResults } from "./llmGeometry";

vi.mock("@/api/llm-image-project", async () => ({
  ...(await import("@/api/llm-image-project/mapping")),
  requiredReviewSamples: (await import("@/api/llm-image-project/domain"))
    .requiredReviewSamples,
  getLlmProject: vi.fn(),
  getLlmWorkbenchContext: vi.fn(),
  saveLlmSampleResult: vi.fn(),
  reviewLlmSample: vi.fn(),
  decideLlmTask: vi.fn(),
  runLlmPendingTasks: vi.fn(),
}));

import { createLlmWorkbenchContext as context } from "./llmWorkbenchFixtures";

beforeEach(() => vi.resetAllMocks());

describe("LLM workbench context", () => {
  it("返修标注任务保存后重新提交模型任务流程，不冒用质检通过接口", async () => {
    const fixture = context();
    fixture.reviewLevel = undefined;
    fixture.task.status = "rework";
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    const api = await import("@/api/llm-image-project");
    vi.mocked(api.runLlmPendingTasks).mockResolvedValue(fixture.project);
    const workbench = useLlmWorkbench();
    await workbench.initialize({ projectId: "PJ-LLM", taskId: "ann-1" });
    await workbench.submitTask("pass");
    expect(api.runLlmPendingTasks).toHaveBeenCalledWith("PJ-LLM", "ann-1");
    expect(decideLlmTask).not.toHaveBeenCalled();
  });
  it("未修改的保存不清除样本已审结论，整任务提交不会重新修订当前样本", async () => {
    const fixture = context();
    fixture.reviewed = true;
    fixture.task.reviewedSampleIds = [fixture.sample.id];
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    vi.mocked(decideLlmTask).mockResolvedValue(fixture.project);
    const workbench = useLlmWorkbench();
    await workbench.initialize({ projectId: "PJ-LLM", taskId: "review-1" });
    await workbench.save(
      toCanvasResults(fixture.sample.result!.objects, 1000, 500),
    );
    expect(saveLlmSampleResult).not.toHaveBeenCalled();
    await workbench.submitTask("pass");
    expect(decideLlmTask).toHaveBeenCalledWith(
      "PJ-LLM",
      "review-1",
      "pass",
      undefined,
      fixture.project.revision,
    );
  });

  it("试标一级全审，后续级明确应审范围但导航仍包含全部实际样本", async () => {
    const fixture = context();
    fixture.task.samples = [
      fixture.sample,
      ...[2, 3, 4].map((index) => ({
        ...fixture.sample,
        id: `sample-${index}`,
      })),
    ];
    fixture.project.config.reviewPercent = 25;
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    const workbench = useLlmWorkbench();
    await workbench.initialize({ projectId: "PJ-LLM", taskId: "review-1" });
    expect(workbench.requiredSamples.value).toHaveLength(4);
    const next = structuredClone(fixture);
    next.task.reviewLevel = 2;
    next.reviewLevel = 2;
    next.sample = next.task.samples[3]!;
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(next);
    await workbench.loadSample(next.sample.id);
    expect(workbench.requiredSamples.value).toHaveLength(1);
    expect(workbench.sampleRequired.value).toBe(false);
    expect(workbench.samples.value).toHaveLength(4);
  });
  it("只按真实任务装载样本并使用API审核层级，无项目时兼容传统工作台", async () => {
    const fixture = context();
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    const workbench = useLlmWorkbench();
    expect(
      await workbench.initialize({
        projectId: "PJ-LLM",
        taskId: "review-1",
        itemId: "dataset-real-9",
      }),
    ).toBe(true);
    expect(workbench.samples.value.map((sample) => sample.id)).toEqual([
      "dataset-real-9",
    ]);
    expect(workbench.isReview.value).toBe(true);
    expect(workbench.canEdit.value).toBe(true);
    vi.mocked(getLlmProject).mockResolvedValue(null);
    expect(
      await useLlmWorkbench().initialize({
        projectId: "traditional",
        taskId: "old-task",
      }),
    ).toBe(false);
  });

  it("保存画布像素修订到原JSON路径并保留未知字段与不可变原始输出", async () => {
    const fixture = context();
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    vi.mocked(saveLlmSampleResult).mockResolvedValue(fixture.project);
    const workbench = useLlmWorkbench();
    await workbench.initialize({ projectId: "PJ-LLM", taskId: "review-1" });
    const canvas = toCanvasResults(fixture.sample.result!.objects, 1000, 500);
    canvas[0]!.x = 20;
    canvas[0]!.width = 30;
    await workbench.save(canvas);
    const written = vi.mocked(saveLlmSampleResult).mock.calls[0]![3];
    expect(written).toMatchObject({
      extra: { keep: true },
      data: { targets: [{ box: [200, 50, 500, 150], untouched: "source" }] },
    });
    expect(fixture.sample.result!.raw).toMatchObject({
      data: { targets: [{ box: [100, 50, 300, 150] }] },
    });
    expect(vi.mocked(saveLlmSampleResult).mock.calls[0]![4]).toBe(
      fixture.project.revision,
    );
  });

  it("写入失败保留可重试JSON草稿，空白驳回原因不触发样本或任务决策", async () => {
    const fixture = context();
    vi.mocked(getLlmProject).mockResolvedValue(fixture.project);
    vi.mocked(getLlmWorkbenchContext).mockResolvedValue(fixture);
    vi.mocked(saveLlmSampleResult).mockRejectedValue(new Error("disk failure"));
    const workbench = useLlmWorkbench();
    await workbench.initialize({ projectId: "PJ-LLM", taskId: "review-1" });
    workbench.setCurrent({
      ...(fixture.sample.result!.current as Record<string, JsonValue>),
      extra: { keep: "edited" },
    });
    await expect(
      workbench.save(
        toCanvasResults(fixture.sample.result!.objects, 1000, 500),
      ),
    ).rejects.toThrow("disk failure");
    expect(workbench.current.value).toMatchObject({
      extra: { keep: "edited" },
    });
    await expect(workbench.review("reject", "   ")).rejects.toThrow();
    await expect(workbench.submitTask("reject", "")).rejects.toThrow();
    expect(reviewLlmSample).not.toHaveBeenCalled();
    expect(decideLlmTask).not.toHaveBeenCalled();
  });
});
