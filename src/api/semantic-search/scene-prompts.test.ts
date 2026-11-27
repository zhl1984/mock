import { expect, it } from "vitest";
import {
  getMultimodalPromptTemplate,
  validateScenePrompts,
} from "./scene-prompts";

it("validates all independent scene values including empty and excessive prompts", () => {
  expect(validateScenePrompts({})).toBe(true);
  expect(validateScenePrompts({ "1": "道路内容", "2": "其他场景内容" })).toBe(
    true,
  );
  for (const value of [
    null,
    [],
    { "1": "" },
    { "1": "  " },
    { "1": "a".repeat(3801) },
    { "0": "bad" },
    { "01": "bad" },
    { abc: "bad" },
    { "1": 5 },
  ])
    expect(validateScenePrompts(value)).toBe(false);
});
it("直接读取随源码发布的本地模板", async () => {
  const template = await getMultimodalPromptTemplate();
  expect(template.prompt.length).toBeGreaterThan(0);
  expect(template.maxLength).toBe(3800);
});
