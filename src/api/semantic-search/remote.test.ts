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
  saveRemoteSettings,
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
beforeEach(() => {
  transport.request.mockReset();
});
describe("真实检索服务接口", () => {
  const query: SearchQuery = {
    sceneId: 1,
    datasetIds: [2],
    text: "",
    threshold: 0.6,
    suppress: false,
    candidate: "all",
  };
  it("保存模型前确认后端拥有存储配置，再提交不含存储的设置", async () => {
    transport.request
      .mockResolvedValueOnce({
        data: {
          code: "0",
          data: { capabilities: { storageSettingsManaged: true } },
        },
      })
      .mockResolvedValueOnce({ data: { code: "0", data: null } });
    const settings = {
      endpoint: liveSearchRoot,
      model: "model",
      threshold: 0.6,
      historyDays: 30,
      connections: [],
    };
    await saveRemoteSettings(settings);
    expect(transport.request).toHaveBeenNthCalledWith(1, {
      method: "GET",
      url: "/state",
      data: undefined,
    });
    expect(transport.request).toHaveBeenLastCalledWith({
      method: "PUT",
      url: "/settings",
      data: {
        endpoint: liveSearchRoot,
        model: "model",
        threshold: 0.6,
        historyDays: 30,
      },
    });
  });
  it("旧后端保存相似度时保留实时存储连接，不使用页面旧快照", async () => {
    const connections = [
      {
        id: "server-storage",
        name: "images",
        endpoint: "https://storage",
        bucket: "annotation-images",
        prefix: "road-images/",
        enabled: true,
      },
    ];
    transport.request
      .mockResolvedValueOnce({
        data: { code: "0", data: { settings: { connections } } },
      })
      .mockResolvedValueOnce({ data: { code: "0", data: null } });
    await saveRemoteSettings({
      endpoint: liveSearchRoot,
      model: "model",
      threshold: 0.45,
      historyDays: 30,
      connections: [],
    });
    expect(transport.request).toHaveBeenLastCalledWith({
      method: "PUT",
      url: "/settings",
      data: {
        endpoint: liveSearchRoot,
        model: "model",
        threshold: 0.45,
        historyDays: 30,
        connections,
      },
    });
  });
  it.each([null, {}, { settings: {} }, { settings: { connections: null } }])(
    "旧后端未返回有效存储配置时拒绝保存：%j",
    async (state) => {
      transport.request.mockResolvedValue({ data: { code: "0", data: state } });
      await expect(
        saveRemoteSettings({
          endpoint: liveSearchRoot,
          model: "model",
          threshold: 0.6,
          historyDays: 30,
          connections: [],
        }),
      ).rejects.toThrow("服务返回的数据格式不正确");
      expect(transport.request).toHaveBeenCalledTimes(1);
    },
  );
  it("生成配置使用独立服务地址，连接测试从服务端获取模型名称", async () => {
    expect(defaultGenerationSettings).toEqual({
      enabled: true,
      endpoint: `${liveSearchRoot}/generation`,
      model: "",
    });
    const result = { ok: true, model: "Qwen3-VL-2B-Instruct", elapsedMs: 125 };
    transport.request
      .mockResolvedValueOnce({
        data: { code: "0", data: { model: result.model } },
      })
      .mockResolvedValueOnce({
        data: { code: "0", data: result },
      });
    await expect(
      testGenerationConnection(defaultGenerationSettings),
    ).resolves.toEqual(result);
    expect(transport.request).toHaveBeenNthCalledWith(1, {
      method: "GET",
      url: "/generation",
    });
    expect(transport.request).toHaveBeenNthCalledWith(2, {
      method: "POST",
      url: "/test/generation",
      data: { ...defaultGenerationSettings, model: result.model },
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
      testGenerationConnection({
        ...defaultGenerationSettings,
        model: "model",
      }),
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
  it("上传分块不超过512KiB以兼容演示入口限制，确认全部字节后创建数据集", async () => {
    const size = 1024 * 1024 + 17;
    const file = new File([new Uint8Array(size)], "large.zip");
    let offset = 0;
    transport.request.mockImplementation(
      async (request: { method: string; url: string; data?: Blob }) => {
        if (request.method === "GET")
          return { data: { code: "0", data: { offset } } };
        if (request.method === "PUT") {
          expect(request.data!.size).toBeLessThanOrEqual(512 * 1024);
          expect(
            new URL(request.url, "https://test").searchParams.get("offset"),
          ).toBe(String(offset));
          offset += request.data!.size;
          return { data: { code: "0", data: { offset } } };
        }
        expect(offset).toBe(size);
        return { data: { code: "0", data: { id: 920012 } } };
      },
    );
    await importRemoteDataset({
      name: "分块测试",
      description: "",
      source: "browser",
      sceneIds: [1],
      autoVector: true,
      files: [file],
    });
    expect(
      transport.request.mock.calls.filter((call) => call[0].method === "PUT"),
    ).toHaveLength(3);
  });
  it("上传ZIP后将真实autoVector和场景传入演示服务，分块失败不提交导入", async () => {
    const file = new File(["zip"], "real.zip");
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 0 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 3 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { id: 920012 } } });
    await importRemoteDataset({
      name: "通路测试",
      description: "",
      source: "browser",
      sceneIds: [1],
      autoVector: true,
      files: [file],
    });
    expect(transport.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "POST",
        url: "/imports",
        data: expect.objectContaining({
          autoVector: true,
          sceneIds: [1],
          source: "browser",
          uploads: [expect.any(String)],
        }),
      }),
    );
    transport.request.mockReset();
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 0 } } })
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { data: { message: "存储写入失败" } },
      });
    await expect(
      importRemoteDataset({
        name: "失败",
        description: "",
        source: "browser",
        sceneIds: [1],
        autoVector: true,
        files: [new File(["zip"], "failed.zip")],
      }),
    ).rejects.toThrow("存储写入失败");
    expect(
      transport.request.mock.calls.some((call) => call[0].url === "/imports"),
    ).toBe(false);
  });
  it("入库请求504明确文件已上传但结果待核对，同一文件不重复创建", async () => {
    const file = new File(["zip"], "ambiguous.zip");
    const onStage = vi.fn();
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 0 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 3 } } })
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 504, data: "<html>Gateway Timeout</html>" },
      });
    const input = {
      name: "入库测试",
      description: "",
      source: "browser" as const,
      sceneIds: [1],
      autoVector: true,
      files: [file],
      onStage,
    };
    await expect(importRemoteDataset(input)).rejects.toThrow("结果尚未确认");
    expect(onStage.mock.calls.map((call) => call[0])).toEqual([
      "uploading",
      "importing",
      "uncertain",
    ]);
    const count = transport.request.mock.calls.length;
    await expect(importRemoteDataset(input)).rejects.toThrow("结果尚未确认");
    expect(transport.request.mock.calls.length).toBe(count);
    expect(
      transport.request.mock.calls.filter((call) => call[0].url === "/imports"),
    ).toHaveLength(1);
  });
  it("上传断线提示上传阶段未创建数据集，保留服务器偏移续传", async () => {
    const file = new File(["12345"], "resume-error.zip");
    const onStage = vi.fn();
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 0 } } })
      .mockRejectedValueOnce({ isAxiosError: true, code: "ERR_NETWORK" });
    await expect(
      importRemoteDataset({
        name: "续传",
        description: "",
        source: "browser",
        sceneIds: [1],
        autoVector: false,
        files: [file],
        onStage,
      }),
    ).rejects.toThrow("文件上传阶段失败");
    expect(
      transport.request.mock.calls.some((call) => call[0].url === "/imports"),
    ).toBe(false);
    transport.request.mockReset();
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 2 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 5 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { id: 920099 } } });
    await expect(
      importRemoteDataset({
        name: "续传",
        description: "",
        source: "browser",
        sceneIds: [1],
        autoVector: false,
        files: [file],
        onStage,
      }),
    ).resolves.toMatchObject({ id: 920099 });
    expect(transport.request.mock.calls[1]![0].url).toContain("offset=2");
  });
  it("文件上传完毕但入库校验400时展示入库原因，不说向量失败", async () => {
    transport.request
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 0 } } })
      .mockResolvedValueOnce({ data: { code: "0", data: { offset: 3 } } })
      .mockResolvedValueOnce({
        status: 400,
        data: { code: "INVALID_REQUEST", message: "压缩包包含不安全路径" },
      });
    await expect(
      importRemoteDataset({
        name: "格式校验",
        description: "",
        source: "browser",
        sceneIds: [1],
        autoVector: true,
        files: [new File(["zip"], "invalid.zip")],
      }),
    ).rejects.toThrow("文件已传输完成，解压入库失败");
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
    transport.request
      .mockResolvedValueOnce({
        data: { code: "0", data: { model: result.model } },
      })
      .mockResolvedValueOnce({ data: { code: "0", data: result } });
    await expect(testRerankerConnection(config)).resolves.toEqual(result);
    expect(transport.request).toHaveBeenNthCalledWith(1, {
      method: "GET",
      url: "/reranker",
    });
    expect(transport.request).toHaveBeenNthCalledWith(2, {
      method: "POST",
      url: "/test/reranker",
      data: { ...config, model: result.model },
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
      testRerankerConnection({ ...defaultRerankerSettings, model: "model" }),
    ).rejects.toThrow("服务返回的数据格式不正确");
  });
  it("保留重排模型的业务错误", async () => {
    transport.request.mockResolvedValue({
      data: { code: "INVALID_REQUEST", message: "重排服务繁忙" },
    });
    await expect(
      testRerankerConnection({ ...defaultRerankerSettings, model: "model" }),
    ).rejects.toThrow("重排服务繁忙");
  });
});

it("多模态测试展示API实际返回的模型及耗时", async () => {
  expect(defaultMultimodalSettings.enabled).toBe(false);
  expect(defaultMultimodalSettings.model).toBe("");
  const config = {
    ...defaultMultimodalSettings,
    enabled: true,
  };
  const result = {
    ok: true,
    model: "active-vision-model",
    revision: "version",
    elapsedMs: 42,
  };
  transport.request
    .mockResolvedValueOnce({
      data: { code: "0", data: { model: "deployment-selected-vision-model" } },
    })
    .mockResolvedValueOnce({ data: { code: "0", data: result } });
  await expect(testMultimodalConnection(config)).resolves.toEqual(result);
  expect(transport.request).toHaveBeenNthCalledWith(1, {
    method: "GET",
    url: "/multimodal",
  });
  expect(transport.request).toHaveBeenLastCalledWith({
    method: "POST",
    url: "/test/multimodal",
    data: { ...config, model: "deployment-selected-vision-model" },
  });
  for (const invalid of [
    null,
    {},
    { ...result, model: " " },
    { ...result, revision: "" },
    { ...result, elapsedMs: -1 },
  ]) {
    transport.request.mockResolvedValue({ data: { code: "0", data: invalid } });
    await expect(
      testMultimodalConnection({ ...config, model: "model" }),
    ).rejects.toThrow();
  }
});
