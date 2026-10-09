import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";

import { i18n } from "@/locales";
import FormPageFrame from "./FormPageFrame.vue";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("FormPageFrame", () => {
  it("隐藏重复标题说明并统一可编辑页面操作文案", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(FormPageFrame, {
      title: "新增规则",
      subtitle: "创建规则并填写基础信息",
    });
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    expect(container.textContent).not.toContain("新增规则");
    expect(container.textContent).not.toContain("创建规则并填写基础信息");
    const actionTexts = Array.from(
      container.querySelectorAll<HTMLElement>(".afp-actions .ant-btn"),
    ).map((button) => button.textContent?.replace(/\s/g, ""));
    expect(actionTexts).toEqual(["确认", "取消"]);
  });
});
