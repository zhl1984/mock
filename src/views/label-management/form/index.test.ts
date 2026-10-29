import { useMockFileStorage } from "@/test/mock-file-storage";
import { createApp, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";

const routeState = vi.hoisted(() => ({
  fullPath: "/label-management/0001",
  name: "label-management-detail",
  params: { id: "0001" },
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => ({ push: vi.fn() }),
  };
});

import LabelTemplateFormPage from "./index.vue";

useMockFileStorage();

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  sessionStorage.clear();
  localStorage.clear();
  routeState.fullPath = "/label-management/0001";
  routeState.name = "label-management-detail";
  routeState.params.id = "0001";
});

describe("label template secondary page", () => {
  it("查看页不重复展示标题并保留模版信息和完整面包屑", async () => {
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(callback([], { fullPath: routeState.fullPath }));
    });
    const container = document.createElement("div");
    const app = createApp(LabelTemplateFormPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("机动车标签模版"),
    );

    expect(container.textContent).not.toContain("查看模版");
    expect(container.textContent).toContain("0001");
    expect(container.textContent).toContain("机动车标签模版");
    expect(container.textContent).toContain("图像");
    expect(container.textContent).toContain("建设中");
    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/label-management", title: "标签模版" },
      { path: "/label-management/0001", title: "查看模版" },
    ]);
  });

  it("编辑页展示当前模版信息和编辑面包屑", async () => {
    routeState.fullPath = "/label-management/0001/edit";
    routeState.name = "label-management-edit";
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(callback([], { fullPath: routeState.fullPath }));
    });
    const container = document.createElement("div");
    const app = createApp(LabelTemplateFormPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector<HTMLInputElement>("[data-template-name]")
          ?.value,
      ).toBe("机动车标签模版"),
    );

    expect(
      container.querySelector<HTMLInputElement>("[data-template-name]")?.value,
    ).toBe("机动车标签模版");
    expect(container.textContent).not.toContain("设置标签");
    expect(container.textContent).toContain("模版名称");
    expect(
      container.querySelector('[aria-label="导出模版 JSON"]'),
    ).not.toBeNull();
    expect(container.textContent).not.toContain("重命名");
    expect(container.textContent).not.toContain("创建副本");
    expect(container.textContent).toContain("小轿车");
    expect(container.textContent).toContain("suv");
    expect(container.textContent).toContain("公交车");
    expect(container.textContent).toContain("卡车");
    container
      .querySelector<HTMLButtonElement>('[data-label-group-tab="global"]')
      ?.click();
    await nextTick();
    expect(container.textContent).toContain("车头");
    expect(
      container.querySelector<HTMLInputElement>(
        ".label-editor-attribute-display-name",
      )?.value,
    ).toBe("是否是车头");
    expect(container.textContent).toContain("基本信息");
    expect(container.textContent).toContain("属性信息");
    expect(container.textContent).not.toContain("关键点属性信息");
    expect(container.textContent).not.toContain("高级选项");
    expect(container.textContent).not.toContain("建设中");
    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/label-management", title: "标签模版" },
      { path: "/label-management/0001/edit", title: "编辑模版" },
    ]);
  });
});
