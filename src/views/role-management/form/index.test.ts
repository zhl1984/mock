import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";

const routeState = vi.hoisted(() => ({
  fullPath: "/role-management/create",
  name: "role-management-create",
  params: {},
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => ({ push: vi.fn() }),
  };
});

vi.mock("@/api/member-management", () => ({
  getRoleListApi: vi.fn(),
  getRolePermissionsApi: vi.fn(),
}));

import RoleFormPage from "./index.vue";

const mountedApps: Array<() => void> = [];

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("角色功能权限", () => {
  it("生产中心按菜单顺序展示工作台、项目管理、任务管理和数据集管理", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(RoleFormPage);
    app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    const text = container.textContent ?? "";
    const productionStart = text.indexOf("生产中心");
    const configurationStart = text.indexOf("配置管理", productionStart);
    const productionText = text.slice(productionStart, configurationStart);

    expect(productionStart).toBeGreaterThanOrEqual(0);
    expect(productionText).toContain("工作台");
    expect(productionText).toContain("项目管理");
    expect(productionText).toContain("任务管理");
    expect(productionText).toContain("数据集管理");
    expect(productionText.indexOf("工作台")).toBeLessThan(
      productionText.indexOf("项目管理"),
    );
    expect(productionText.indexOf("项目管理")).toBeLessThan(
      productionText.indexOf("任务管理"),
    );
    expect(productionText.indexOf("任务管理")).toBeLessThan(
      productionText.indexOf("数据集管理"),
    );
  });
});
