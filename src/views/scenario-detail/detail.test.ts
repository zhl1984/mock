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

  // 项目页必须挂载真实列表；搜索更新结果，清空后恢复，防止仍渲染占位模块。
  tabs[2]!.click();
  await nextTick();
  const projectsPanel = host.querySelector(
    `#${tabs[2]!.getAttribute("aria-controls")}`,
  );
  expect(projectsPanel?.textContent).toContain("项目概览");
  expect(projectsPanel?.textContent).toContain("武汉城区 3D 感知数据项目");
  // 点击首条记录校验详情与零值，避免错误地使用其他项目的数据。
  projectsPanel!.querySelector<HTMLButtonElement>(".sp-name")!.click();
  await nextTick();
  await vi.waitFor(() =>
    expect(document.body.querySelector(".ant-drawer-open")).not.toBeNull(),
  );
  const projectDrawer = document.body.querySelector(".ant-drawer-open")!;
  expect(projectDrawer.textContent).toContain("持久化验收项目-1019");
  expect(projectDrawer.textContent).toContain("4D Tracking");
  expect(projectDrawer.textContent).toContain("待开始");
  expect(
    Array.from(
      projectDrawer.querySelectorAll(".ant-descriptions-item-content"),
    ).map((item) => item.textContent?.trim()),
  ).toEqual([
    "持久化验收项目-1019",
    "4D Tracking",
    "赵敏",
    "0",
    "-",
    "0",
    "0",
    "待开始",
    "2026/10/19 18:41:23",
  ]);
  projectDrawer.querySelector<HTMLButtonElement>(".ant-drawer-close")!.click();
  await nextTick();
  const projectSearch =
    projectsPanel!.querySelector<HTMLInputElement>("input")!;
  projectSearch.value = "Occupancy";
  projectSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(projectsPanel?.textContent).toContain("Occupancy 长尾场景数据项目");
  expect(projectsPanel?.textContent).not.toContain("武汉城区 3D 感知数据项目");
  // 搜索后的详情必须对应当前记录，关闭后保留关键词。
  projectsPanel!.querySelector<HTMLButtonElement>(".sp-name")!.click();
  await nextTick();
  await vi.waitFor(() =>
    expect(document.body.querySelector(".ant-drawer-open")).not.toBeNull(),
  );
  const filteredDrawer = document.body.querySelector(".ant-drawer-open")!;
  expect(filteredDrawer.textContent).toContain("Occupancy 长尾场景数据项目");
  expect(filteredDrawer.textContent).toContain("21480");
  filteredDrawer.querySelector<HTMLButtonElement>(".ant-drawer-close")!.click();
  await nextTick();
  expect(projectSearch.value).toBe("Occupancy");
  expect(document.body.querySelector(".ant-drawer-open")).toBeNull();
  projectSearch.value = "不存在的项目";
  projectSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(projectsPanel?.textContent).toContain("没有匹配的项目");
  projectSearch.value = "";
  projectSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(projectsPanel?.textContent).toContain("武汉城区 3D 感知数据项目");

  // 任务标签展示真实静态列表，搜索覆盖关联项目、类型和空结果。
  tabs[3]!.click();
  await nextTick();
  const taskPanel = host.querySelector(
    `#${tabs[3]!.getAttribute("aria-controls")}`,
  )!;
  expect(taskPanel.textContent).toContain("任务概览");
  expect(taskPanel.textContent).toContain("江汉路口 Clip-032 批次 3D 框标注");
  // 首条详情必须展示截图字段，类型和状态不能泄露原始编码。
  taskPanel.querySelector<HTMLButtonElement>(".st-name")!.click();
  await vi.waitFor(() =>
    expect(document.body.querySelector(".ant-drawer-open")).not.toBeNull(),
  );
  const taskDrawer = document.body.querySelector(".ant-drawer-open")!;
  expect(
    Array.from(
      taskDrawer.querySelectorAll(".ant-descriptions-item-content"),
    ).map((item) => item.textContent?.trim()),
  ).toEqual([
    "江汉路口 Clip-032 批次 3D 框标注",
    "标注",
    "武汉城区 3D 感知数据项目",
    "点云一组",
    "3200",
    "72",
    "进行中",
    "09-05 18:00",
    "09-01 09:20",
  ]);
  taskDrawer.querySelector<HTMLButtonElement>(".ant-drawer-close")!.click();
  await nextTick();
  const taskSearch = taskPanel.querySelector<HTMLInputElement>("input")!;
  taskSearch.value = "Occupancy";
  taskSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(taskPanel.textContent).toContain("BEV 可行驶区域语义分割复核");
  expect(taskPanel.textContent).not.toContain(
    "江汉路口 Clip-032 批次 3D 框标注",
  );
  // 搜索后打开另一任务，确保详情随所选记录更新，关闭不清空搜索。
  taskPanel.querySelector<HTMLButtonElement>(".st-name")!.click();
  await vi.waitFor(() =>
    expect(document.body.querySelector(".ant-drawer-open")).not.toBeNull(),
  );
  const nextTaskDrawer = document.body.querySelector(".ant-drawer-open")!;
  expect(nextTaskDrawer.textContent).toContain("BEV 可行驶区域语义分割复核");
  expect(nextTaskDrawer.textContent).toContain("5400");
  expect(nextTaskDrawer.textContent).toContain("已完成");
  nextTaskDrawer.querySelector<HTMLButtonElement>(".ant-drawer-close")!.click();
  await nextTick();
  expect(taskSearch.value).toBe("Occupancy");
  expect(document.body.querySelector(".ant-drawer-open")).toBeNull();
  taskSearch.value = "标注";
  taskSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(taskPanel.textContent).toContain("江汉路口 Clip-032 批次 3D 框标注");
  expect(taskPanel.textContent).not.toContain("BEV 可行驶区域语义分割复核");
  taskSearch.value = "无匹配任务";
  taskSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(taskPanel.textContent).toContain("没有匹配的任务");
  taskSearch.value = "";
  taskSearch.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  await nextTick();
  expect(taskPanel.textContent).toContain("高速匝道目标轨迹一致性质检");

  await router.push({ name: "scenario-detail", params: { id: 8 } });
  await nextTick();
  expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
});
