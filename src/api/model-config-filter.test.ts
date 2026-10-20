import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelConfigPageData, ModelConfigRecord } from "./model-config";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("./http", () => ({ default: { get } }));
import { getModelConfigPageApi } from "./model-config";

/** 构造支持能力为 false 的模型，确保筛选不把支持能力当作开启值。 */
function model(
  modelId: number,
  selfIterationEnabled: boolean,
): ModelConfigRecord {
  return {
    accuracy: null,
    apiEndpoint: "https://model.example/predict",
    apiProtocol: "HTTP_JSON",
    createdAt: "2026-10-20T08:00:00Z",
    createdBy: 1,
    latestVersionId: 1,
    labels: [],
    modelDesc: null,
    modelId,
    modelName: `模型${modelId}`,
    selfIterationEnabled,
    selfIterationSupported: false,
    status: "ENABLED",
    updatedAt: "2026-10-20T08:00:00Z",
    updatedBy: 1,
    versionNo: "v1",
  };
}
/** 使用真实分页包装，验证 API 跨页适配而不替换筛选实现。 */
function response(pageNo: number, list: ModelConfigRecord[], total: number) {
  return {
    status: 200,
    data: {
      code: "0",
      message: "",
      data: {
        list,
        pageNo,
        pageSize: 100,
        total,
      } satisfies ModelConfigPageData,
    },
  };
}

beforeEach(() => get.mockReset());

describe("模型自迭代状态筛选兼容", () => {
  it("关闭筛选覆盖不同支持能力，并在无匹配时返回零总数", async () => {
    get.mockResolvedValueOnce(
      response(
        1,
        [
          model(1, true),
          model(2, false),
          { ...model(3, false), selfIterationSupported: true },
        ],
        3,
      ),
    );
    expect(
      await getModelConfigPageApi({ selfIterationEnabled: false }),
    ).toEqual({
      list: [
        model(2, false),
        { ...model(3, false), selfIterationSupported: true },
      ],
      pageNo: 1,
      pageSize: 10,
      total: 2,
    });
    get.mockResolvedValueOnce(response(1, [model(1, true)], 1));
    expect(
      await getModelConfigPageApi({ selfIterationEnabled: false }),
    ).toEqual({ list: [], pageNo: 1, pageSize: 10, total: 0 });
  });

  it("服务端返回无效分页或后续页失败时拒绝返回部分筛选结果", async () => {
    get.mockResolvedValueOnce({ status: 200, data: { code: "0", data: null } });
    await expect(
      getModelConfigPageApi({ selfIterationEnabled: true }),
    ).rejects.toThrow("模型分页数据无效");
    get.mockResolvedValueOnce(response(1, [model(1, true)], 101));
    get.mockResolvedValueOnce({
      status: 200,
      data: { code: "400", message: "列表查询失败" },
    });
    await expect(
      getModelConfigPageApi({ selfIterationEnabled: true }),
    ).rejects.toThrow("列表查询失败");
  });
  it("读取所有关键词分页，按开启值筛选后再计算总数和当前页", async () => {
    const first = [
      model(1, true),
      ...Array.from({ length: 99 }, (_, index) => model(index + 2, false)),
    ];
    const second = [
      model(101, true),
      ...Array.from({ length: 99 }, (_, index) => model(index + 102, false)),
    ];
    get
      .mockResolvedValueOnce(response(1, first, 201))
      .mockResolvedValueOnce(response(2, second, 201))
      .mockResolvedValueOnce(response(3, [model(201, true)], 201));

    const result = await getModelConfigPageApi({
      keyword: "抓取",
      pageNo: 2,
      pageSize: 1,
      selfIterationEnabled: true,
    });

    expect(get).toHaveBeenCalledTimes(3);
    expect(get.mock.calls).toEqual(
      [1, 2, 3].map((pageNo) => [
        "/models/page",
        { params: { keyword: "抓取", pageNo, pageSize: 100 } },
      ]),
    );
    expect(result).toEqual({
      list: [model(101, true)],
      pageNo: 2,
      pageSize: 1,
      total: 3,
    });
  });

  it("没有开启筛选时保留原服务端分页及能力筛选", async () => {
    get.mockResolvedValueOnce(response(2, [model(2, false)], 201));
    const result = await getModelConfigPageApi({
      pageNo: 2,
      pageSize: 2,
      selfIterationSupported: true,
    });
    expect(get).toHaveBeenCalledExactlyOnceWith("/models/page", {
      params: { pageNo: 2, pageSize: 2, selfIterationSupported: true },
    });
    expect(result).toEqual({
      list: [model(2, false)],
      pageNo: 2,
      pageSize: 100,
      total: 201,
    });
  });
});
