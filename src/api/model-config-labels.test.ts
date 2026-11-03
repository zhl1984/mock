import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapModelRecord } from "@/views/model-config/model-record";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("./http", () => ({ default: { get } }));
import { getModelConfigDetailApi, getModelConfigPageApi } from "./model-config";

// 分页接口可能只给出模型摘要，不携带详情中的输出标签。
const summary = {
  modelId: 1,
  modelName: "未配置输出标签的模型",
  apiEndpoint: "https://model.example/predict",
  apiProtocol: "HTTP_JSON",
  accuracy: 0,
  modelDesc: null,
  createdAt: "2026-11-02T08:00:00Z",
  selfIterationEnabled: false,
  selfIterationSupported: false,
  versionNo: "v1",
};

/** 构造原始接口包装，保留缺失标签以复现真实转换链路。 */
function response(data: unknown) {
  return { status: 200, data: { code: "0", data, message: "" } };
}

beforeEach(() => get.mockReset());

describe("模型标签响应兼容", () => {
  for (const labels of [undefined, null, "", {}]) {
    it(`列表标签为 ${JSON.stringify(labels)} 时仍能转换并显示模型`, async () => {
      const record =
        labels === undefined ? { ...summary } : { ...summary, labels };
      get.mockResolvedValueOnce(
        response({ list: [record], pageNo: 1, pageSize: 10, total: 1 }),
      );
      const result = await getModelConfigPageApi();
      expect(result.list.map(mapModelRecord)).toEqual([
        expect.objectContaining({
          key: 1,
          name: summary.modelName,
          labels: [],
          confidence: "0",
        }),
      ]);
      // API 适配生成新对象，不改写请求返回的原始记录。
      if (labels === undefined) expect(record).not.toHaveProperty("labels");
      else expect(record.labels).toBe(labels);
    });
  }

  it("详情缺少标签时支持同一页面模型转换", async () => {
    get.mockResolvedValueOnce(response(summary));
    const detail = await getModelConfigDetailApi(1);
    expect(mapModelRecord(detail).labels).toEqual([]);
    expect(get).toHaveBeenCalledWith("/models/1");
  });

  it("空数组和有效映射均原样保留", async () => {
    const labels = [
      { outputLabelName: "car", platformLabelId: 2, platformLabelName: "车辆" },
    ];
    get.mockResolvedValueOnce(
      response({
        list: [
          { ...summary, labels },
          { ...summary, modelId: 2, labels: [] },
        ],
        pageNo: 1,
        pageSize: 10,
        total: 2,
      }),
    );
    const result = await getModelConfigPageApi();
    expect(result.list[0]?.labels).toEqual(labels);
    expect(result.list[1]?.labels).toEqual([]);
    expect(result.list.map(mapModelRecord)[0]?.labels).toEqual(labels);
  });

  it("业务失败仍提示接口错误，不被转换为空列表成功", async () => {
    get.mockResolvedValueOnce({
      status: 200,
      data: { code: "400", message: "模型查询失败", data: null },
    });
    await expect(getModelConfigPageApi()).rejects.toThrow("模型查询失败");
  });
});
