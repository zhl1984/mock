import { expect, it, vi } from "vitest";
import { runPromptTextReview } from "./llm-image-project/prompt-model-service";
import { reviewPromptTemplate } from "./prompt-template-review";

vi.mock("./llm-image-project/prompt-model-service", () => ({
  runPromptTextReview: vi.fn(),
}));

const compiled = [
  "【角色与输入声明】输入 {image}，尺寸 {image_width} × {image_height}",
  "【检测目标与属性清单】行人",
  "【全局标签与描述定义】总人数",
  "【业务边界与判定规则】排除玩偶",
  '【输出模板与自检红线】{"objects":[],"tags":{},"caption":""}',
].join("\n\n");

it("passes the full Markdown input to the compiler and returns its text verbatim", async () => {
  vi.mocked(runPromptTextReview).mockResolvedValue(compiled);
  const input =
    "# 检测规则\n" + "目标属性\n".repeat(900) + '{"遮挡":"无法判断"}';
  await expect(reviewPromptTemplate(input)).resolves.toBe(compiled);
  expect(runPromptTextReview).toHaveBeenLastCalledWith(
    expect.stringContaining("3500 字符以内"),
    input,
  );
  const revised = compiled.replace("排除玩偶", "排除玩偶及人形立牌");
  vi.mocked(runPromptTextReview).mockResolvedValue(revised);
  await expect(reviewPromptTemplate(compiled)).resolves.toBe(revised);
  expect(runPromptTextReview).toHaveBeenLastCalledWith(
    expect.any(String),
    compiled,
  );
});

it.each([
  "",
  '{"decision":"PASS"}',
  "[]",
  compiled.split("\n\n").slice(0, 4).join("\n\n"),
  "【角色与输入声明】只输出说明，没有 JSON 模板",
])(
  "rejects incomplete, legacy JSON, and protocol-missing replies",
  async (reply) => {
    vi.mocked(runPromptTextReview).mockResolvedValue(reply);
    await expect(reviewPromptTemplate("框出行人")).rejects.toThrow();
  },
);

it("accepts varied headings and unwraps outer markdown code fences", async () => {
  const markdownCompiled = [
    "```markdown",
    "## 一、角色与输入声明",
    "输入 {image} ({image_width}x{image_height})",
    "## 二、检测目标类别与objects属性枚举清单",
    "### 类别1：人体",
    "## 三、整图全局标签tags与caption定义",
    "## 四、业务边界与难负样本判定规则",
    "## 五、最终JSON输出结构模板与自检红线",
    '{"objects":[{"label":"人体","labelName":"人体1","bbox":[1,2,3,4],"score":null,"attributes":{}}],"tags":{"总人数":1},"caption":"车内"}',
    "```",
  ].join("\n");
  vi.mocked(runPromptTextReview).mockResolvedValue(markdownCompiled);
  const result = await reviewPromptTemplate("框出人体");
  expect(result.startsWith("```")).toBe(false);
  expect(result).toContain('"objects"');
  expect(result).toContain('"tags"');
  expect(result).toContain('"caption"');
});

it("accepts non-detection caption-only or partial protocol keys in compiled output", async () => {
  const captionCompiled = [
    "【角色与输入声明】输入 {image} 完成自动驾驶图片中文描述",
    "【检测目标与属性清单】本任务无需目标检测",
    "【全局标签与描述定义】用 2-4 句话客观描述道路、天气、光照与主体状态",
    "【业务边界与判定规则】只写画面确认依据",
    '【输出模板与自检红线】{"objects":[],"caption":"道路晴朗，前方行驶两辆小轿车"}',
  ].join("\n\n");
  vi.mocked(runPromptTextReview).mockResolvedValue(captionCompiled);
  await expect(reviewPromptTemplate("请用2-4句话描述画面")).resolves.toBe(
    captionCompiled,
  );
});

it("strips leading <think> reasoning tags before unwrapping compiled output", async () => {
  const withThink = `<think>\n先分析一下如何组织结构...\n</think>\n\n\`\`\`markdown\n${compiled}\n\`\`\``;
  vi.mocked(runPromptTextReview).mockResolvedValue(withThink);
  await expect(reviewPromptTemplate("框出行人")).resolves.toBe(compiled);
});
