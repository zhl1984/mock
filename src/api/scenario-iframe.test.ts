import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/api/http", () => ({ default: httpMock }));
import {
  getScenarioIframeTaskApi,
  saveScenarioIframeAnnotationsApi,
  submitScenarioIframeSampleApi,
} from "@/api/scenario-iframe";

describe("场景工作台 API 业务响应", () => {
  beforeEach(() => vi.clearAllMocks());

  it("HTTP fulfilled 仍按业务码拒绝错误，并优先采用内层消息", async () => {
    httpMock.get.mockResolvedValue({
      message: "外层",
      data: { code: "1", message: "无权访问" },
    });
    await expect(getScenarioIframeTaskApi(150)).rejects.toThrow("无权访问");
  });

  it("拒绝成功码下缺失的任务详情，避免页面读取空对象", async () => {
    httpMock.get.mockResolvedValue({ data: { code: 0, data: null } });
    await expect(getScenarioIframeTaskApi(150)).rejects.toThrow();
  });

  it("提交样本允许成功响应没有 data", async () => {
    httpMock.post.mockResolvedValue({
      data: { code: "0", message: "success" },
    });
    await expect(
      submitScenarioIframeSampleApi(150, 112),
    ).resolves.toBeUndefined();
    expect(httpMock.post).toHaveBeenCalledWith(
      "/annotation-tasks/150/items/112/submit",
      undefined,
      { redirectOnNotFound: false },
    );
  });

  it("保存标注保留空对象数组的清空语义和 false 返回值", async () => {
    httpMock.post.mockResolvedValue({ data: { code: "0", data: false } });
    const input = { frames: [{ frameId: 3716, objects: [] }] };
    await expect(
      saveScenarioIframeAnnotationsApi(150, 112, input),
    ).resolves.toBe(false);
    expect(httpMock.post).toHaveBeenCalledWith(
      "/annotation-tasks/150/items/112/annotation-results/save",
      input,
      { redirectOnNotFound: false },
    );
  });
});
