import { expect, it } from "vitest";
import templates from "@/mock/fixtures/prompt-templates-v1-single-merchant-2b3d1a4f.json";
import { resolvePromptSystemVariables } from "./prompt-variables";
import {
  extractLocalPromptStructure,
  readCategorySections,
  readTrialSchema,
  resolvePromptStructure,
} from "./trial-structure";

it("keeps the road template's category, object attributes and global option values", () => {
  const prompt = resolvePromptSystemVariables("输出格式：\n{schema}", {
    imageName: "road.jpg",
    width: 756,
    height: 420,
  });
  const fields = readTrialSchema(prompt);
  const objects = fields.find(({ name }) => name === "objects")?.children;
  expect(objects?.find(({ name }) => name === "label")?.enumValues).toContain(
    "小轿车",
  );
  const attributes = objects?.find(
    ({ name }) => name === "attributes",
  )?.children;
  expect(
    attributes?.find(({ name }) => name === "openDoors")?.enumValues?.length,
  ).toBeGreaterThan(0);
  expect(
    fields
      .find(({ name }) => name === "tags")
      ?.children?.find(({ name }) => name === "weather")?.enumValues?.length,
  ).toBeGreaterThan(0);
});

it("keeps every category and its own option values from the prose template", () => {
  const prompt = templates.templates.find(
    ({ name }) => name === "治安防控提示词",
  )!.prompt;
  const sections = readCategorySections(prompt);
  expect(sections.map(({ title }) => title)).toEqual([
    "人体",
    "人脸",
    "非机动车",
    "机动车",
  ]);
  expect(sections[0]?.fields).toHaveLength(17);
  expect(
    sections[1]?.fields.find(({ name }) => name === "性别")?.enumValues,
  ).toEqual(["男性", "女性", "未知"]);
  expect(
    sections[3]?.fields.find(({ name }) => name === "车门状态")?.enumValues,
  ).toEqual(["关闭", "打开", "未知"]);
});

it("extracts compiled Markdown category headings and compact slash options", () => {
  const compiledPrompt = [
    "## 一、角色与输入声明",
    "输入图像：{image}",
    "## 二、检测目标类别与 `objects[].attributes` 属性枚举清单",
    "### 类别 1：人体（`label` = `人体`）",
    "- 性别：男性/女性/未知",
    "- 是否吸烟：吸烟 / 未吸烟",
    "### 类别 2：机动车（`label` = `机动车`）",
    "- 车门状态：关闭/打开/未知",
    "## 三、整图全局标签 `tags` 与 `caption` 定义",
    "场景说明：字符串",
  ].join("\n");

  const sections = readCategorySections(compiledPrompt);
  expect(sections.map(({ title }) => title)).toEqual(["人体", "机动车"]);
  expect(sections[0]?.fields).toEqual([
    { name: "性别", type: "string", enumValues: ["男性", "女性", "未知"] },
    { name: "是否吸烟", type: "string", enumValues: ["吸烟", "未吸烟"] },
  ]);
  expect(sections[1]?.fields).toEqual([
    { name: "车门状态", type: "string", enumValues: ["关闭", "打开", "未知"] },
  ]);
});

it("extracts {schema} synchronously via extractLocalPromptStructure before image upload", () => {
  const result = extractLocalPromptStructure("请按以下结构输出：\n{schema}");
  expect(result?.outputType).toBe("object");
  expect(result?.sections.some(({ title }) => title === "小轿车")).toBe(true);
  expect(result?.sections.some(({ title }) => title === "objects")).toBe(true);
});

it("returns undefined locally for plain prose and falls back via resolvePromptStructure", async () => {
  const prose =
    '请描述道路画面中的天气与行人，并输出 JSON："weather": "", "caption": ""';
  expect(extractLocalPromptStructure(prose)).toBeUndefined();
  const resolved = await resolvePromptStructure(prose);
  expect(resolved.outputType).toBe("object");
  expect(resolved.sections[0]?.fields.map(({ name }) => name)).toEqual([
    "weather",
    "caption",
  ]);
});
