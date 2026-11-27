import { expect, it } from "vitest";
import { runPromptTemplateTrial } from "./prompt-template-trial";
/** 本地试运行输出完整业务结构且身份明确，不依赖外部推理。 */
it("返回模拟视觉结果并拒绝空提示词及非法图片", async () => {
  const result = await runPromptTemplateTrial(
    "标注车辆",
    "data:image/jpeg;base64,YQ==",
  );
  expect(result.model).toContain("mock");
  expect(JSON.parse(result.output).objects).toHaveLength(1);
  await expect(
    runPromptTemplateTrial("", "data:image/jpeg;base64,YQ=="),
  ).rejects.toThrow();
  await expect(
    runPromptTemplateTrial("描述", "https://remote/image.jpg"),
  ).rejects.toThrow();
});
