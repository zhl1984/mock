import { expect, it } from "vitest";
import { generatePromptStructureWithMultimodal } from "./prompt-model-service";
import { isPromptStructurePreview } from "./prompt-preview-schema";
/** 本地预览展示明确的演示结果，不需要模型地址或远端配置。 */
it("本地提示词结构保留版本并通过公共结构校验", async () => {
  const result = await generatePromptStructureWithMultimodal(
    '输出 {"category": "车辆", "description": "描述"}',
    2,
  );
  expect(isPromptStructurePreview(result)).toBe(true);
  expect(result.systemConfigVersion).toBe(2);
  expect(result.sections[0]!.fields.map((field) => field.name)).toContain(
    "category",
  );
  await expect(generatePromptStructureWithMultimodal(" ", 2)).rejects.toThrow();
  await expect(
    generatePromptStructureWithMultimodal("说明", 0),
  ).rejects.toThrow();
});
