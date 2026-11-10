import { expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("./remote", () => ({ remoteRequest: api.request }));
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
it("reads the deployed template through the API boundary and rejects malformed responses", async () => {
  api.request.mockResolvedValue({
    prompt: "默认内容 {image_width}",
    maxLength: 3800,
  });
  await expect(getMultimodalPromptTemplate()).resolves.toEqual({
    prompt: "默认内容 {image_width}",
    maxLength: 3800,
  });
  expect(api.request).toHaveBeenCalledWith(
    "GET",
    "/multimodal/prompt-template",
  );
  api.request.mockResolvedValue({ prompt: "", maxLength: 3800 });
  await expect(getMultimodalPromptTemplate()).rejects.toThrow();
});
