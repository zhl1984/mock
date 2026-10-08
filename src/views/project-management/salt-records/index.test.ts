import { createApp, defineComponent, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import SaltRecordsPage from "./index.vue";

vi.mock("@/views/project-details/components/ModelIterationPanel.vue", () => ({
  default: defineComponent({
    props: { iterations: { type: Array, default: () => [] } },
    setup(props, { slots }) {
      return () =>
        h("section", { class: "model-iteration-panel" }, [
          h("h2", "SALT 自主学习记录"),
          h("div", "人机协同"),
          h("div", "迭代趋势"),
          slots.extra?.(),
          ...(props.iterations as Array<{ roundNo: number }>).map((row) =>
            h("div", { class: "mip-row" }, `第 ${row.roundNo} 轮`),
          ),
        ]);
    },
  }),
}));

const route = {
  params: { id: "PJ202609230001" },
  fullPath: "/project-management/PJ202609230001/salt-records",
};
const breadcrumb = vi.fn();
const resolve = vi.fn(() => ({
  href: "/project-management/PJ202609230001/salt-visualization?from=records",
}));

vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => ({ resolve }),
}));

let dispose = () => {};
afterEach(() => dispose());

describe("SALT 学习记录页", () => {
  it("展示学习记录，并在新标签页打开向量可视化", async () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const app = createApp(SaltRecordsPage);
    app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();

    const resolveBreadcrumb = breadcrumb.mock.calls[0]?.[0] as () => Array<{
      path: string;
      title: string;
    }>;
    expect(resolveBreadcrumb()).toEqual([
      { path: "/project-management", title: "项目管理" },
      {
        path: "/project-management/PJ202609230001/salt-records",
        title: "记录",
      },
    ]);
    expect(container.textContent).toContain("SALT 自主学习记录");
    expect(container.textContent).toContain("人机协同");
    expect(container.textContent).toContain("迭代趋势");
    expect(container.textContent).toContain("第 1 轮");
    expect(container.textContent).toContain("第 10 轮");
    expect(container.querySelectorAll(".mip-row")).toHaveLength(10);
    expect(container.textContent).not.toContain("任务记录");
    expect(container.textContent).not.toContain("PJ202609230001");
    expect(container.textContent).not.toContain("返回列表");
    expect(container.querySelector(".salt-records-header")).toBeNull();
    expect(container.querySelector(".salt-record-statistics")).toBeNull();
    const visualizationButton = Array.from(
      container.querySelectorAll("button"),
    ).find((button) => button.textContent?.includes("向量可视化"));
    expect(visualizationButton).toBeTruthy();
    visualizationButton?.click();
    expect(resolve).toHaveBeenCalledWith({
      name: "project-salt-visualization",
      params: { id: "PJ202609230001" },
      query: { from: "records" },
    });
    expect(open).toHaveBeenCalledWith(
      "/project-management/PJ202609230001/salt-visualization?from=records",
      "_blank",
      "noopener,noreferrer",
    );
  });
});
