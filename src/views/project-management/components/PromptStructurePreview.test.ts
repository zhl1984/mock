import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/locales";
import PromptStructurePreview from "./PromptStructurePreview.vue";

let dispose = () => {};
afterEach(() => dispose());

/** 响应描述只是测试用的模型接口样例，不作为运行时生成结果。 */
function mountPreview() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(PromptStructurePreview, {
        busy: false,
        stale: false,
        failed: false,
        result: {
          source: "model",
          systemConfigVersion: 2,
          outputType: "array",
          rules: ["人脸独立框选"],
          sections: [
            {
              title: "人体",
              path: "$[]",
              fields: [
                {
                  name: "性别",
                  type: "string",
                  enumValues: ["男性", "女性", "未知"],
                },
                {
                  name: "是否吸烟",
                  type: "string",
                  enumValues: ["吸烟", "未吸烟"],
                },
              ],
            },
            {
              title: "用户自定义输出",
              fields: [
                {
                  name: "customResult",
                  path: "$[].customResult",
                  type: "object",
                  children: [{ name: "备注", type: "string" }],
                },
              ],
            },
          ],
          issues: [
            {
              severity: "warning",
              message: "是否吸烟枚举缺少未知，与通用规则冲突",
            },
          ],
        },
      }),
  });
  app.use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

describe("模型动态结构预览", () => {
  it("展示模型给出的类别、规则及问题，不补入固定道路字段", () => {
    const page = mountPreview();
    expect(page.textContent).toContain("人体");
    expect(page.textContent).toContain("用户自定义输出");
    expect(page.textContent).toContain("人脸独立框选");
    expect(page.textContent).toContain("是否吸烟枚举缺少未知");
    expect(page.textContent).not.toContain("图文描述");
    expect(page.textContent).not.toContain("结构化标签");
    expect(page.textContent).not.toContain("caption");
  });
  it("点击属性胶囊展开模型提供的真实枚举，不添加未知值", async () => {
    const page = mountPreview();
    const buttons = [...page.querySelectorAll<HTMLButtonElement>("button")];
    buttons.find((button) => button.textContent?.includes("是否吸烟"))!.click();
    await nextTick();
    const detail = page.querySelector("[data-field-detail]");
    expect(detail?.textContent).toContain("吸烟");
    expect(detail?.textContent).toContain("未吸烟");
    expect(detail?.textContent).not.toContain("未知");
  });
});
