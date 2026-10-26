import { afterEach, describe, expect, it, vi } from "vitest";
import utils from "@/utils";
import { message } from "ant-design-vue";
import { SCENARIO_URL_MAPPING } from "@/constants/scenario";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("goToScenarioWorkbench", () => {
  it("医疗任务入口提示建设中且不打开窗口", () => {
    const info = vi.spyOn(message, "info").mockReturnValue(vi.fn());
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    utils.goToScenarioWorkbench("CT_DESIGNER", {
      taskId: "medical-task-1",
      itemId: "medical-sample-1",
      qualityTaskId: "medical-review-1",
    });
    expect(info).toHaveBeenCalledWith("建设中");
    expect(open).not.toHaveBeenCalled();
  });

  it("点云任务仍保留样本、质检上下文及审核模式", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    utils.goToScenarioWorkbench("3D_DY", {
      taskId: "task-1",
      itemId: "sample-1",
      qualityTaskId: "review-1",
      status: "qualityChecking",
    });
    const expected = new URL(
      SCENARIO_URL_MAPPING["3D_DY"]!,
      window.location.origin,
    );
    expected.searchParams.set("taskId", "task-1");
    expected.searchParams.set("clipId", "sample-1");
    expected.searchParams.set("qualityTaskId", "review-1");
    expected.searchParams.set("mode", "qc");
    expect(open).toHaveBeenCalledWith(
      expected.toString(),
      "_blank",
      "noopener,noreferrer",
    );
  });
});

describe("createUUID", () => {
  it("支持原生 UUID 时沿用原生实现", () => {
    const id = "12345678-1234-4123-8123-123456789abc";
    const randomUUID = vi.fn(() => id);
    const getRandomValues = vi.fn();
    vi.stubGlobal("crypto", { randomUUID, getRandomValues });
    expect(utils.createUUID()).toBe(id);
    expect(randomUUID).toHaveBeenCalledOnce();
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  it("普通 HTTP 缺少 randomUUID 时生成符合版本和变体要求的 UUID v4", () => {
    const getRandomValues = vi.fn((bytes: Uint8Array) => bytes.fill(255));
    vi.stubGlobal("crypto", { getRandomValues });
    expect(utils.createUUID()).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(getRandomValues).toHaveBeenCalledOnce();
  });

  it("回退路径连续生成独立 UUID，并保持标准字符串格式", () => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal("crypto", { getRandomValues });
    const ids = Array.from({ length: 100 }, () => utils.createUUID());
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids)
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
  });
});
