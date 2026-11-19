import { createApp, h, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { getRoutes } from "@/router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ScenarioDetail from "./index.vue";

let cleanup = () => undefined as void;
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** 从真实权限配置取得路由，验证详情可被授权且可通过完整地址直接进入。 */
it("场景权限包含详情路由，四个标签切换且切换场景回到总览", async () => {
  // jsdom 未提供媒体查询；描述列表依赖此浏览器能力监听断点。
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  const routes = getRoutes([
    {
      id: 1,
      parentId: 0,
      menuName: "场景配置",
      menuType: 2,
      permissionKey: "scenario-config",
      children: [],
    },
  ]);
  const detail = routes.find((route) => route.name === "scenario-detail");
  expect(detail).toBeDefined();
  expect(detail!.meta).toMatchObject({
    layout: "main",
    menu: false,
    requiresAuth: true,
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: detail!.path,
        name: detail!.name,
        meta: detail!.meta,
        component: ScenarioDetail,
      },
    ],
  });
  await router.push("/scenario-config/7");
  await router.isReady();
  expect(router.currentRoute.value.name).toBe("scenario-detail");
  expect(router.currentRoute.value.params.id).toBe("7");

  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(RouterView) });
  app.use(i18n);
  app.use(router);
  app.provide(MAIN_LAYOUT_BREADCRUMB, async () => undefined);
  cleanup = () => {
    app.unmount();
    host.remove();
  };
  app.mount(host);
  await nextTick();

  const tabs = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'));
  expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
    "场景总览",
    "数据资产",
    "项目管理",
    "任务管理",
  ]);
  expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
  expect(host.textContent).toContain("场景经营概览");

  tabs[1]!.click();
  await nextTick();
  expect(tabs[1]!.getAttribute("aria-selected")).toBe("true");
  const datasetPanel = host.querySelector(
    `#${tabs[1]!.getAttribute("aria-controls")}`,
  );
  expect(datasetPanel?.textContent).toContain("数据资产概览");
  expect(datasetPanel?.textContent).toContain("武汉城区多传感器路测数据集");
  const search = datasetPanel?.querySelector<HTMLInputElement>("input");
  expect(search).toBeDefined();
  search!.value = "BEV";
  search!.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(datasetPanel?.textContent).toContain("1 项场景关联记录");
  expect(datasetPanel?.textContent).not.toContain("武汉城区多传感器路测数据集");
  datasetPanel?.querySelector<HTMLButtonElement>(".sd-view")?.click();
  await nextTick();
  expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
    "BEV Occupancy 稀疏场景样本库",
  );

  expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
    "21480",
  );
  expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
    "2026-08-18",
  );
  document.body.querySelector<HTMLButtonElement>(".ant-drawer-close")?.click();
  await nextTick();
  expect(document.body.querySelector(".ant-drawer-open")).toBeNull();
  expect(search!.value).toBe("BEV");

  for (const tab of tabs.slice(2)) {
    tab.click();
    await nextTick();
    expect(tab.getAttribute("aria-selected")).toBe("true");
    const panel = host.querySelector(`#${tab.getAttribute("aria-controls")}`);
    expect(panel?.textContent).toContain(tab.textContent!.trim());
    expect(panel?.textContent).toContain("功能建设中");
  }

  await router.push({ name: "scenario-detail", params: { id: 8 } });
  await nextTick();
  expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
});
