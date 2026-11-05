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
} from "./remote";
beforeEach(() => transport.request.mockReset());
describe("真实检索服务接口", () => {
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
});
