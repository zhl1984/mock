import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import Antd from "ant-design-vue";
import LabelForm from "./LabelForm.vue";

let host: HTMLDivElement | undefined;

afterEach(() => {
  host?.remove();
  host = undefined;
});

describe("LabelForm 分组展开", () => {
  it("当前标签被折叠后，expandToken 再次把它展开", async () => {
    const state = reactive({
      items: [
        { id: 1, label: "结节" },
        { id: 2, label: "钙化" },
      ],
      multiple: true,
      active: 1,
      expandToken: 0,
    });
    host = document.createElement("div");
    document.body.append(host);
    const app = createApp({
      setup() {
        return () => h(LabelForm, state);
      },
    });
    app.use(Antd).mount(host);
    await nextTick();

    const headers = [...host.querySelectorAll<HTMLElement>(".ant-collapse-header")];
    expect(headers).toHaveLength(2);
    expect(host.querySelectorAll(".ant-collapse-item-active")).toHaveLength(1);

    headers[0]?.click();
    await nextTick();
    expect(host.querySelectorAll(".ant-collapse-item-active")).toHaveLength(0);

    state.expandToken += 1;
    await nextTick();
    const open = host.querySelectorAll(".ant-collapse-item-active");
    expect(open).toHaveLength(1);
    expect(open[0]?.textContent).toContain("结节");
    app.unmount();
  });
});
