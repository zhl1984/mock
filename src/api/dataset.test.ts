import { expect, it } from "vitest";
import { applyDatasetCatalog, getDatasetCatalog } from "./dataset-catalog";
import {
  getLlmDesignDataset,
  getLlmVideoDesignDataset,
} from "./llm-image-project/demo-dataset";
import {
  createDatasetImportApi,
  getDatasetListApi,
  getDatasetSamplesApi,
  getDatasetTypesApi,
  startDatasetImportApi,
  uploadDatasetSource,
} from "./dataset";
/** 全新加载目录时，已移除的内置样例不会重新出现。 */
it("初始目录排除 ID 1–28 的内置样例并保留车道线点云样例", async () => {
  const list = (await getDatasetListApi()).data!.list;
  expect(list.filter(({ id }) => id >= 1 && id <= 28)).toEqual([]);
  expect(list).toContainEqual(
    expect.objectContaining({
      id: 9020261121,
      name: "车道线点云样本集",
      itemCount: 20,
    }),
  );
  await expect(getDatasetSamplesApi({ datasetId: 1 })).rejects.toThrow(
    "未找到数据集样本",
  );
  expect((await getDatasetTypesApi()).data!.length).toBeGreaterThan(0);
});
/** 演示服务删除同编号记录后，目录和详情不得回退至设计样例。 */
it("不恢复已清理的两个同编号样例", async () => {
  const demos = [getLlmDesignDataset(), getLlmVideoDesignDataset()];
  expect(applyDatasetCatalog(demos, await getDatasetCatalog())).toEqual([]);
  for (const { id } of demos) {
    await expect(getDatasetSamplesApi({ datasetId: id })).rejects.toThrow();
  }
});
/** 文件只在本地确认，上传前启动失败；重复启动不重复添加。 */
it("导入闭环与元数据校验无需请求真实上传服务", async () => {
  const file = new File(["demo"], "sample.zip");
  const created = await createDatasetImportApi({
    datasetName: "会话导入",
    dataType: "IMAGE",
    dataFormat: "IMAGES",
    source: { fileName: file.name, sizeBytes: file.size },
  });
  const record = created.data!;
  expect((await startDatasetImportApi(record.importId)).code).not.toBe("0");
  await expect(
    uploadDatasetSource(record.uploadTarget, new File(["x"], "other.zip")),
  ).rejects.toThrow();
  await uploadDatasetSource(record.uploadTarget, file);
  await startDatasetImportApi(record.importId);
  await startDatasetImportApi(record.importId);
  expect(
    (await getDatasetListApi()).data!.list.filter(
      (item) => item.id === record.datasetId,
    ),
  ).toHaveLength(1);
  const page = await getDatasetSamplesApi({
    datasetId: record.datasetId,
    page: 2,
    pageSize: 10,
  });
  expect(page.page).toBe(2);
  expect(page.list).toHaveLength(8);
  expect(page.total).toBe(18);
});
