import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import VlaWorkbench from "./index.vue";

describe("VLA工作台承载页", () => {
  it("在子路径部署下传递已编码参数和锚点，并随当前路由更新", async () => {
    vi.stubEnv("BASE_URL", "/review/");
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/uitool/vla-annotation", component: VlaWorkbench }],
    });
    const path =
      "/uitool/vla-annotation?projectId=PJLOCAL9009&taskId=project-task-1&itemId=sample%2F1&entry=a%26b#timeline";
    await router.push(path);
    const app = createApp(VlaWorkbench);
    app.use(router);
    app.use(i18n);
    const container = document.createElement("div");
    try {
      app.mount(container);
      const iframe = container.querySelector("iframe");
      expect(iframe?.getAttribute("src")).toBe(
        `/review/designs/vla-workbench-v2/workbench.html${path.slice(path.indexOf("?"))}`,
      );
      expect(iframe?.title).toBe("驾驶 VLA · 数据标注工作台");
      await router.push("/uitool/vla-annotation?itemId=sample-2");
      await nextTick();
      expect(iframe?.getAttribute("src")).toBe(
        "/review/designs/vla-workbench-v2/workbench.html?itemId=sample-2",
      );
    } finally {
      app.unmount();
      vi.unstubAllEnvs();
    }
  });
});
