import { createApp } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import WorkflowBuilder from "./index.vue";

const { route, push } = vi.hoisted(() => ({
  route: { params: { id: "999" } },
  push: vi.fn(),
}));
// 只隔离导航，场景归属校验使用真实 mock API 和页面加载流程。
vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => ({ push }),
  onBeforeRouteLeave: vi.fn(),
}));
let dispose = () => {};
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  push.mockReset();
});
afterEach(() => dispose());

/** 挂载真实编辑器，确保资源加载失败时不会泄露固定的自动驾驶参数。 */
function mountBuilder(): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(WorkflowBuilder);
  app.use(Antd).use(i18n);
  app.provide(MAIN_LAYOUT_BREADCRUMB, () => {});
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

describe("工作流编辑器资源归属", () => {
  it.each(["999", "2"])(
    "场景 %s 不拥有目标流程，显示错误且可返回列表",
    async (id) => {
      route.params.id = id;
      const page = mountBuilder();
      await vi.waitFor(() =>
        expect(page.textContent).toContain("场景或工作流不存在"),
      );
      expect(page.textContent).not.toContain("WH-City Fusion Dataset");
      expect(page.querySelector("input")).toBeNull();
      page.querySelector<HTMLButtonElement>("button")!.click();
      expect(push).toHaveBeenCalledWith({ name: "scenario-config" });
    },
  );
});
