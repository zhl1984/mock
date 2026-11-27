import { describe, expect, it, vi } from "vitest";
import { getLlmPromptStructurePreview } from "./prompt-preview";
import { getLlmImageSystemConfig } from "./system-config";

vi.mock("@/api/http", () => {
  throw new Error("Prompt previews must not use HTTP");
});

describe("提示词本地结构预览", () => {
  it("提取显式字段并附上配置版本", async () => {
    const config = await getLlmImageSystemConfig();
    const result = await getLlmPromptStructurePreview(
      '{"vehicle": "轿车", "objects": []}',
    );
    expect(result).toMatchObject({
      systemConfigVersion: config.version,
      sections: [
        { fields: [{ name: "vehicle" }, { name: "objects", type: "array" }] },
      ],
    });
  });

  it("拒绝空提示词", async () => {
    await expect(getLlmPromptStructurePreview(" ")).rejects.toThrow();
  });
});
