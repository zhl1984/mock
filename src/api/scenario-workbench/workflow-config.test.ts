import { beforeEach, describe, expect, it, vi } from "vitest";
import { getWorkflowConfigApi, saveWorkflowConfigApi } from "./workflow-config";
import { initialConfig } from "@/views/scenario-config/detail/workflow";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
describe("工作流参数保存", () => {
  it("保存的参数重载后恢复，其他场景或不存在流程不可读取", async () => {
    const config = initialConfig();
    config["ai-prelabel"].confidence = 0.85;
    await saveWorkflowConfigApi(1, "wf-3d-detection", config);
    sessionStorage.clear();
    vi.resetModules();
    const api = await import("./workflow-config");
    expect(
      (await api.getWorkflowConfigApi(1, "wf-3d-detection"))?.["ai-prelabel"]
        .confidence,
    ).toBe(0.85);
    await expect(
      api.getWorkflowConfigApi(2, "wf-3d-detection"),
    ).rejects.toThrow();
    await expect(
      api.saveWorkflowConfigApi(1, "missing", config),
    ).rejects.toThrow();
  });
  it("首次未保存返回空值，写入失败保持原参数", async () => {
    expect(await getWorkflowConfigApi(1, "wf-3d-detection")).toBeNull();
    const config = initialConfig();
    await saveWorkflowConfigApi(1, "wf-3d-detection", config);
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("Storage unavailable");
      });
    try {
      await expect(
        saveWorkflowConfigApi(1, "wf-3d-detection", {
          ...config,
          "ai-prelabel": { ...config["ai-prelabel"], confidence: 0.99 },
        }),
      ).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
    expect(
      (await getWorkflowConfigApi(1, "wf-3d-detection"))?.["ai-prelabel"]
        .confidence,
    ).toBe(0.72);
  });
});
