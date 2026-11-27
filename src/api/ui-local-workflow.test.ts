import { expect, it, vi } from "vitest";
import {
  createDatasetImportApi,
  getDatasetListApi,
  getDatasetSamplesApi,
  startDatasetImportApi,
  uploadDatasetSource,
} from "./dataset";
import { getProjectListApi } from "./project";
import {
  getAnnotationTaskDetailApi,
  getAnnotationTaskListApi,
  submitAnnotationTaskQualityApi,
} from "./annotation-task";
import {
  getQualityTaskDetailApi,
  submitQualityTaskStatusApi,
} from "./quality-task";
import {
  createQualityCommentApi,
  getQualityCommentHistoryApi,
} from "./quality-comment";

it("uploads into the current session and exposes samples without network", async () => {
  const network = vi.fn(() => {
    throw new Error("Unexpected network");
  });
  vi.stubGlobal("fetch", network);
  try {
    const file = new File(["demo"], "test.zip");
    const created = await createDatasetImportApi({
      datasetName: "测试数据集",
      dataType: "IMAGE",
      dataFormat: "IMAGES",
      source: { fileName: file.name, sizeBytes: file.size },
    });
    expect(created.code).toBe("0");
    const { uploadTarget, importId, datasetId } = created.data!;
    expect((await startDatasetImportApi(importId)).code).not.toBe("0");
    await uploadDatasetSource(uploadTarget, file);
    expect((await startDatasetImportApi(importId)).data?.status).toBe(
      "SUCCESS",
    );
    expect(
      (await getDatasetListApi()).data?.list.some(
        (row) => row.id === datasetId,
      ),
    ).toBe(true);
    expect(
      (await getDatasetSamplesApi({ datasetId, page: 2 })).list.length,
    ).toBeGreaterThan(0);
    expect(network).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("provides multiple project pages", async () => {
  const page = await getProjectListApi({ pageNo: 2, pageSize: 20 });
  expect(page.total).toBeGreaterThan(20);
  expect(page.list.length).toBeGreaterThan(0);
});

it("links annotation submission, quality comments and return for rework", async () => {
  const { list } = await getAnnotationTaskListApi({ status: "annotating" });
  const task = await getAnnotationTaskDetailApi(list[0]!.id);
  const result = await submitAnnotationTaskQualityApi(task.id);
  const qualityId = String(result.qualityTaskId);
  const sample = (await getQualityTaskDetailApi(qualityId)).samples[0]!;
  const id = await createQualityCommentApi({
    qualityTaskId: qualityId,
    itemId: sample.id,
    issueLevel: "MUST_FIX",
    description: "补充标注对象",
  });
  expect(
    await getQualityCommentHistoryApi(
      task.id,
      sample.id,
      "SAMPLE",
      "demo",
      qualityId,
    ),
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id, content: "补充标注对象" }),
    ]),
  );
  await submitQualityTaskStatusApi(qualityId, "fail");
  expect((await getAnnotationTaskDetailApi(task.id)).status).toBe("reworking");
});
