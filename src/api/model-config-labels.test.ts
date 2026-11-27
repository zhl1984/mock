import { describe, expect, it } from "vitest";
import {
  createModelConfigApi,
  deleteModelConfigApi,
  getAssociatedModelLabelIdsApi,
  getModelConfigDetailApi,
  getModelConfigPageApi,
  getModelVersionListApi,
  updateModelConfigApi,
} from "./model-config";

describe("本地模型与标签", () => {
  it("模型创建和编辑更新标签关联，版本和详情一致", async () => {
    const input = {
      modelName: "模型关联演示",
      modelDesc: "",
      apiEndpoint: "https://mock.invalid/inference",
      apiKey: "",
      apiProtocol: "HTTP_JSON",
      labels: [],
      selfIterationSupported: true,
      selfIterationEnabled: false,
    };
    await createModelConfigApi(input);
    const { modelId } = (
      await getModelConfigPageApi({ keyword: input.modelName })
    ).list[0]!;
    expect((await getModelConfigDetailApi(modelId)).labels).toEqual([]);
    const labels = [{ outputLabelName: "桥梁", platformLabelId: 24 }];
    await updateModelConfigApi(modelId, { ...input, labels });
    expect((await getModelConfigDetailApi(modelId)).labels).toMatchObject(
      labels,
    );
    expect(await getAssociatedModelLabelIdsApi()).toContain(24);
    expect(await getModelVersionListApi(modelId)).toMatchObject([
      { versionNo: "v1" },
    ]);
    await deleteModelConfigApi(modelId);
    expect(await getAssociatedModelLabelIdsApi()).not.toContain(24);
    await expect(getModelConfigDetailApi(modelId)).rejects.toThrow();
  });
});
