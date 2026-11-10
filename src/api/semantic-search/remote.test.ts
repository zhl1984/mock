import { beforeEach, describe, expect, it, vi } from "vitest";
const transport = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("axios", () => ({
  default: {
    create: () => transport,
    isAxiosError: (value: unknown) =>
      !!value && typeof value === "object" && "isAxiosError" in value,
  },
}));
import {
  loadRemoteState,
  remoteRequest,
  testVectorConnection,
  testStorageConnection,
  importRemoteDataset,
  getRecommendations,
  testGenerationConnection,
  testRerankerConnection,
  testMultimodalConnection,
  defaultMultimodalSettings,
  defaultRerankerSettings,
  defaultGenerationSettings,
  liveSearchRoot,
} from "./remote";
import type { SearchQuery } from "./types";
beforeEach(() => transport.request.mockReset());
describe("真实检索服务接口", () => {
  const query: SearchQuery = {
    sceneId: 1,
    datasetIds: [2],
    text: "",
    threshold: 0.6,
    suppress: false,
    candidate: "all",
  };
  it("生成配置使用独立默认服务与模型，测试连接提交完整配置", async () => {
    expect(defaultGenerationSettings).toEqual({
      enabled: true,
      endpoint: `${liveSearchRoot}/generation`,
      model: "Qwen3-VL-2B-Instruct",
    });
    const result = { ok: true, model: "Qwen3-VL-2B-Instruct", elapsedMs: 125 };
    transport.request.mockResolvedValue({
      data: { code: "0", data: result },
    });
    await expect(
      testGenerationConnection(defaultGenerationSettings),
    ).resolves.toEqual(result);
    expect(transport.request).toHaveBeenCalledWith({
      method: "POST",
      url: "/test/generation",
      data: defaultGenerationSettings,
    });
  });
  it("推荐请求包含用户、查询和场景名，手动刷新明确绕过缓存", async () => {
    const result = { phrases: ["路口车辆", "行人过街"], cached: true };
    transport.request.mockResolvedValue({ data: { code: "0", data: result } });
    await expect(getRecommendations("u1", query, "交通")).resolves.toEqual(
      result,
    );
    expect(transport.request).toHaveBeenLastCalledWith({
      method: "POST",
      url: "/recommendations",
      data: { userId: "u1", query, sceneName: "交通", refresh: false },
    });
    await getRecommendations("u1", query, "交通", true);
    expect(transport.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { userId: "u1", query, sceneName: "交通", refresh: true },
      }),
    );
  });
  it.each([
    undefined,
    null,
    {},
    { phrases: ["a", "b", "c", "d"], cached: false },
    { phrases: [1], cached: false },
    { phrases: "a", cached: false },
    { phrases: [], cached: "false" },
  ])("拒绝不完整或超过三条的推荐响应：%j", async (result) => {
    transport.request.mockResolvedValue({ data: { code: "0", data: result } });
    await expect(getRecommendations("u1", query, "交通")).rejects.toThrow(
      "服务返回的数据格式不正确",
    );
  });
  it("推荐空数组是有效空态，模型故障保留错误且不返回固定词", async () => {
    transport.request.mockResolvedValueOnce({
      data: { code: "0", data: { phrases: [], cached: false } },
    });
    await expect(getRecommendations("u1", query, "交通")).resolves.toEqual({
      phrases: [],
      cached: false,
    });
    transport.request.mockResolvedValueOnce({
      data: { code: "FAILED", message: "生成服务未启动" },
    });
    await expect(getRecommendations("u1", query, "交通")).rejects.toThrow(
      "生成服务未启动",
    );
    expect(transport.request).toHaveBeenCalledTimes(2);
  });
  it.each([
    null,
    {},
    { ok: true, model: "", elapsedMs: 1 },
    { ok: true, model: "model", elapsedMs: -1 },
    { ok: "true", model: "model", elapsedMs: 1 },
  ])("拒绝无效生成连接测试响应：%j", async (result) => {
    transport.request.mockResolvedValue({ data: { code: "0", data: result } });
    await expect(
      testGenerationConnection(defaultGenerationSettings),
    ).rejects.toThrow("服务返回的数据格式不正确");
  });
  it("连接测试实际调用服务端接口，不直接返回模拟成功", async () => {
    transport.request.mockResolvedValue({
      data: { code: "0", data: { ok: true, dimension: 2048 } },
    });
    await testVectorConnection("https://service/api/platform");
    expect(transport.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        url: "/test/vector",
        method: "POST",
        data: { endpoint: "https://service/api/platform" },
      }),
    );
    const connection = {
      id: "one",
      name: "images",
      endpoint: "https://service",
      bucket: "annotation-images",
      prefix: "road-images/",
      enabled: true,
    };
    await testStorageConnection(connection);
    expect(transport.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/test/storage", data: connection }),
    );
  });
  it("HTTP200的业务失败和网络失败都抛错，不回落样例", async () => {
    transport.request.mockResolvedValueOnce({
      data: { code: "FAILED", message: "模型不可用" },
    });
    await expect(remoteRequest("GET", "/state")).rejects.toThrow("模型不可用");
    transport.request.mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { message: "存储连接失败" } },
    });
    await expect(loadRemoteState()).rejects.toThrow("存储连接失败");
    transport.request.mockResolvedValueOnce({
      data: { code: "0", data: { datasets: [] } },
    });
    await expect(loadRemoteState()).rejects.toThrow("服务返回的数据格式不正确");
  });
  it("恢复已确认上传偏移，上传剩余字节后才创建数据集", async () => {
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 2 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 5 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { id: 920001 } } });
    const onProgress = vi.fn();
    await importRemoteDataset({
      name: "real",
      description: "",
      sceneIds: [1],
      source: "browser",
      autoVector: false,
      files: [new File(["12345"], "x.png")],
      onProgress,
    });
    expect(transport.request.mock.calls[1]?.[0]).toMatchObject({
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
    });
    expect(transport.request.mock.calls[1]?.[0].url).toContain("offset=2");
    expect(onProgress).toHaveBeenCalledWith(100);
    expect(transport.request.mock.calls[2]?.[0]).toMatchObject({
      method: "POST",
      url: "/imports",
    });
  });
  it("历史导入排除macOS元数据误报，保留有效样本和真正坏图原因", async () => {
    const dataset = {
      id: 920011,
      sampleIds: ["real"],
      imported: 1,
      failed: 3,
      errors: [
        { name: "__MACOSX/images/._real.png", reason: "图片损坏或无法解码" },
        { name: "images/._second.jpg", reason: "图片损坏或无法解码" },
        { name: "images/broken.png", reason: "图片损坏或无法解码" },
      ],
    };
    transport.request.mockResolvedValue({
      data: {
        code: "0",
        data: {
          datasets: [dataset],
          images: [{ id: "real", url: "real.jpg" }],
          settings: {},
        },
      },
    });
    const state = await loadRemoteState();
    expect(state.datasets[0]).toMatchObject({
      sampleIds: ["real"],
      imported: 1,
      failed: 1,
      errors: [{ name: "images/broken.png", reason: "图片损坏或无法解码" }],
    });
    expect(dataset.errors).toHaveLength(3);
  });
});

describe("重排连接测试", () => {
  const result = {
    ok: true,
    model: "Qwen3-VL-Reranker-2B",
    revision: "4bd860ac4f15ad1897a214615cccc700f8f71818",
    score: 0.67,
    elapsedMs: 1200,
  };
  it("调用真实图文重排测试并提交独立配置", async () => {
    const config = { ...defaultRerankerSettings, enabled: true };
    transport.request.mockResolvedValue({ data: { code: "0", data: result } });
    await expect(testRerankerConnection(config)).resolves.toEqual(result);
    expect(transport.request).toHaveBeenCalledWith({
      method: "POST",
      url: "/test/reranker",
      data: config,
    });
  });
  it.each([
    null,
    {},
    { ...result, model: "" },
    { ...result, revision: "" },
    { ...result, score: NaN },
    { ...result, score: 1.1 },
    { ...result, elapsedMs: -1 },
  ])("拒绝无效的重排模型响应 %j", async (data) => {
    transport.request.mockResolvedValue({ data: { code: "0", data } });
    await expect(
      testRerankerConnection(defaultRerankerSettings),
    ).rejects.toThrow("服务返回的数据格式不正确");
  });
  it("保留重排模型的业务错误", async () => {
    transport.request.mockResolvedValue({
      data: { code: "INVALID_REQUEST", message: "重排服务繁忙" },
    });
    await expect(
      testRerankerConnection(defaultRerankerSettings),
    ).rejects.toThrow("重排服务繁忙");
  });
});

it("多模态测试使用独立API并验证模型身份与耗时", async () => {
  expect(defaultMultimodalSettings.enabled).toBe(false);
  const result = {
    ok: true,
    model: "Qwen2.5-VL-7B-Instruct-AWQ",
    revision: "version",
    elapsedMs: 42,
  };
  transport.request.mockResolvedValue({ data: { code: "0", data: result } });
  await expect(
    testMultimodalConnection(defaultMultimodalSettings),
  ).resolves.toEqual(result);
  expect(transport.request).toHaveBeenLastCalledWith({
    method: "POST",
    url: "/test/multimodal",
    data: defaultMultimodalSettings,
  });
  for (const invalid of [
    null,
    {},
    { ...result, model: "other" },
    { ...result, revision: "" },
    { ...result, elapsedMs: -1 },
  ]) {
    transport.request.mockResolvedValue({ data: { code: "0", data: invalid } });
    await expect(
      testMultimodalConnection(defaultMultimodalSettings),
    ).rejects.toThrow();
  }
});
