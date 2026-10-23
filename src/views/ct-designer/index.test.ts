import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { describe, expect, it } from "vitest";
import { i18n } from "@/locales";
import { getMedicalWorkbenchQuery } from "@/api/medical-project-task";
import CtDesigner from "./index.vue";

describe("医疗项目工作台入口", () => {
  it("直接进入参考检查的标注模式，并保留原型来源及真实标注身份", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: "/uitool/ct-designer",
          name: "ct-designer",
          component: CtDesigner,
        },
      ],
    });
    await router.push({
      name: "ct-designer",
      query: getMedicalWorkbenchQuery(
        "medical-task-1",
        "medical-task-1-sample-1",
      ),
    });
    const container = document.createElement("div");
    const app = createApp(CtDesigner).use(router).use(i18n);
    app.mount(container);
    try {
      await nextTick();
      const frame = container.querySelector("iframe");
      const url = new URL(frame!.getAttribute("src")!, "http://localhost:3000");
      expect(url.pathname).toBe("/ct-designer/chest-ct");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        projectId: "PJ202610210001",
        sourceTaskId: "medical-task-1",
        sourceItemId: "medical-task-1-sample-1",
        taskId: "53",
        itemId: "134",
        StudyInstanceUIDs:
          "1.3.6.1.4.1.14519.5.2.1.6279.6001.178055839088630125000227320316",
      });

      // 独立入口没有选择检查时仍允许浏览列表，不强制打开参考影像。
      await router.push({ name: "ct-designer" });
      await nextTick();
      expect(frame!.getAttribute("src")).toBe("/ct-designer/");
    } finally {
      app.unmount();
    }
  });
});
