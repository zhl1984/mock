import { createApp, h, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, expect, it } from "vitest";
import { i18n } from "@/locales";
import { getRoutes } from "@/router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ScenarioDetail from "./index.vue";

let cleanup = () => undefined as void;
afterEach(() => cleanup());

/** 从真实权限配置取得路由，验证详情可被授权且可通过完整地址直接进入。 */
it("场景权限包含详情路由，四个标签切换且切换场景回到总览", async () => {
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

  for (const tab of tabs.slice(1)) {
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
