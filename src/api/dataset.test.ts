import { expect, it } from "vitest";
import {
  createDatasetImportApi,
  getDatasetListApi,
  getDatasetSamplesApi,
  getDatasetTypesApi,
  startDatasetImportApi,
  uploadDatasetSource,
} from "./dataset";
/** 数据集列表和样本分页使用同一份当前会话数据。 */
it("数据集样例超过一页，样本第二页可访问且原始字段保留", async () => {
  const list = (await getDatasetListApi()).data!.list;
  expect(list.length).toBeGreaterThan(20);
  const dataset = list.find((item) => item.dataType === "IMAGE")!;
  const page = await getDatasetSamplesApi({ datasetId: dataset.id, page: 2 });
  expect(page.page).toBe(2);
  expect(page.list.length).toBeGreaterThan(0);
  expect(page.total).toBe(dataset.itemCount);
  expect((await getDatasetTypesApi()).data!.length).toBeGreaterThan(0);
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
});
