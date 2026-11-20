import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import MetricGrid from "./MetricGrid.vue";

let cleanup = () => {};
afterEach(() => cleanup());

describe("场景指标", () => {
  it("保留零值精度、千分位与资源导航，单位独立展示", async () => {
    const navigate = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(MetricGrid, {
      items: [
        {
          label: "assets",
          value: 0,
          precision: 1,
          suffix: "TB",
          detail: "overviewDetail0",
          path: "assets",
        },
        {
          label: "productionTasks",
          value: 1693,
          detail: "overviewDetail2",
          path: "tasks",
        },
      ],
      clickable: true,
      showDetails: false,
      onNavigate: navigate,
    });
    app.use(i18n).use(Antd).mount(container);
    cleanup = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    const buttons = container.querySelectorAll("button");
    expect(buttons[0]?.textContent).toContain("0.0TB");
    expect(buttons[0]?.querySelector(".sv-unit")?.textContent).toBe("TB");
    expect(buttons[1]?.textContent).toContain("1,693");
    buttons[0]?.click();
    expect(navigate).toHaveBeenCalledWith("assets");
    buttons[1]?.click();
    expect(navigate).toHaveBeenCalledWith("tasks");
  });
});
