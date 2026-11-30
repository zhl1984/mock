import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import { getDatasetAnnotationResults } from "./dataset-annotations";
import type { DatasetSample } from "./dataset";
import type { PromptTemplate } from "./prompt-templates";
import {
  runWorkflowDatasets,
  getWorkflowDatasetRuns,
  type WorkflowBatchUpdate,
} from "./workflow-dataset-run";

const mocks = vi.hoisted(() => ({
  samples: vi.fn(),
  account: { user: { id: 1, merchantId: 11 } },
  infer: vi.fn(),
}));
vi.mock("@/stores/user", () => ({ useUserStore: () => mocks.account }));
vi.mock("./dataset", () => ({ getDatasetSamplesApi: mocks.samples }));
vi.mock("./llm-image-project", () => ({
  getLlmPublishedResults: vi.fn(async () => []),
}));
vi.mock("./dataset-annotation-live", () => ({
  annotateValidationDataset: mocks.infer,
}));

useMockFileStorage();
const scope = [
  { id: 10, count: 2 },
  { id: 20, count: 2 },
];
const output = {
  workflowId: "WF-example",
  nodeId: "output",
  name: "图像描述",
  model: "vision",
  scope: "image",
  template: {
    id: "prompt",
    name: "中文描述",
    prompt: "描述图片",
    description: "",
    types: ["imageDescription"],
  } satisfies PromptTemplate,
};

beforeEach(() => {
  mocks.account.user = { id: 1, merchantId: 11 };
  mocks.samples
    .mockReset()
    .mockImplementation(async ({ datasetId }: { datasetId: number }) => ({
      total: 2,
      list: [1, 2].map((id) => ({
        id,
        name: String(id),
        imagePath: `/images/${datasetId}-${id}.jpg`,
      })),
    }));
  mocks.infer
    .mockReset()
    .mockImplementation(
      async (datasetId, total, template, previous, progress, workflow) => {
        const complete = previous.length || datasetId === 20;
        const pending = workflow.samples.filter(
          ({ id }: DatasetSample) =>
            !previous.some(
              (item: { sampleId: string }) => item.sampleId === String(id),
            ),
        );
        const results = [
          ...previous,
          ...pending
            .slice(0, complete ? 2 : 1)
            .map(({ id, imagePath }: DatasetSample) => ({
              id: `${workflow.version}:${id}`,
              datasetId,
              sampleId: String(id),
              version: workflow.version,
              projectCode: workflow.id,
              projectName: workflow.name,
              sourceType: "llm",
              sample: { id: String(id), imageUrl: imagePath },
              result: { raw: "图片描述", current: "图片描述" },
            })),
        ];
        progress(results.length);
        return {
          total,
          templateId: template.id,
          prompt: template.prompt,
          completed: results.length,
          status: results.length === total ? "completed" : "failed",
          results,
        };
      },
    );
});

describe("工作流批量数据集写回", () => {
  it("先固定两套样本，重试用原范围补齐结果并在原详情回显", async () => {
    const updates = new Map<number, WorkflowBatchUpdate>();
    const report = (update: WorkflowBatchUpdate) =>
      updates.set(update.datasetId, update);
    await runWorkflowDatasets(scope, output, report);
    expect(mocks.samples.mock.invocationCallOrder[1]).toBeLessThan(
      mocks.infer.mock.invocationCallOrder[0]!,
    );
    expect(updates.get(10)).toMatchObject({
      status: "failed",
      completed: 1,
      version: 1,
    });
    expect(updates.get(20)).toMatchObject({
      status: "completed",
      completed: 2,
    });
    expect(await getWorkflowDatasetRuns(scope, output)).toMatchObject([
      { datasetId: 10, status: "failed", completed: 1, version: 1 },
      { datasetId: 20, status: "completed", completed: 2, version: 1 },
    ]);
    expect(
      await getWorkflowDatasetRuns(scope, { ...output, scope: "other" }),
    ).toEqual([]);
    expect(await getDatasetAnnotationResults(10, "2")).toEqual([]);

    await runWorkflowDatasets(
      [{ ...scope[0]!, retryVersion: 1 }],
      output,
      report,
    );
    expect(mocks.samples).toHaveBeenCalledTimes(2);
    expect(mocks.infer).toHaveBeenCalledTimes(3);
    expect(mocks.infer.mock.lastCall?.[3]).toMatchObject([{ sampleId: "1" }]);
    expect(await getDatasetAnnotationResults(10, "1")).toMatchObject([
      { sampleId: "1", projectCode: output.workflowId },
    ]);
    expect(await getDatasetAnnotationResults(10, "2")).toMatchObject([
      { sampleId: "2", result: { raw: "图片描述" } },
    ]);

    mocks.account.user = { id: 2, merchantId: 22 };
    expect(await getDatasetAnnotationResults(10, "1")).toEqual([]);
  });

  it("配置变化或另一版本已经接替原批次时拒绝旧重试", async () => {
    const report = vi.fn();
    await runWorkflowDatasets([scope[0]!], output, report);
    const retry = [{ ...scope[0]!, retryVersion: 1 }];
    await runWorkflowDatasets(
      retry,
      { ...output, template: { ...output.template, prompt: "新正文" } },
      report,
    );
    expect(report).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "failed", error: expect.any(String) }),
    );
    await runWorkflowDatasets([scope[0]!], output, report);
    await runWorkflowDatasets(retry, output, report);
    expect(mocks.infer).toHaveBeenCalledTimes(2);
    expect(mocks.samples).toHaveBeenCalledTimes(2);
  });

  it("读取样本期间切换商户会停止执行并阻止保存", async () => {
    mocks.samples.mockImplementationOnce(async () => {
      mocks.account.user = { id: 2, merchantId: 22 };
      return { total: 2, list: [{ id: 1 }, { id: 2 }] };
    });
    await runWorkflowDatasets(scope, output, vi.fn());
    expect(mocks.infer).not.toHaveBeenCalled();
    expect(await getDatasetAnnotationResults(10, "1")).toEqual([]);
  });
});
