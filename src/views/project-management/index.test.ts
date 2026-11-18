import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectManagement from "./index.vue";

const { getProjectListApi, getProjectStatisticsApi } = vi.hoisted(() => ({
  getProjectListApi: vi.fn(),
  getProjectStatisticsApi: vi.fn(),
}));
vi.mock("@/api/project", () => ({
  getProjectListApi,
  getProjectStatisticsApi,
}));
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent } = await import("vue");
  return {
    default: defineComponent({
      emits: ["filter"],
      template: `<button class="paginate" @click="$emit('filter', { filters: {}, sorter: {}, pagination: { current: 2, pageSize: 20 } })" /><button class="sort-deadline" @click="$emit('filter', { filters: {}, sorter: { field: 'deadline', order: 'ascend' }, pagination: { current: 2, pageSize: 20 } })" /><button class="filter-status" @click="$emit('filter', { filters: { projectStatus: [['RUNNING', 'FAILED']], iterationEnabled: [['true', 'false']] }, sorter: {}, pagination: { current: 3, pageSize: 20 } })" />`,
    }),
  };
});

const mountedApps: Array<() => void> = [];
/** 使用真实嵌套路由验证列表实例保留和直达创建页的加载时机。 */
async function mountPage(path = "/project-management") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/project-management",
        name: "project-management",
        component: ProjectManagement,
        children: [
          {
            path: "create",
            name: "project-create",
            component: { template: "<div>创建页</div>" },
          },
        ],
      },
    ],
  });
  await router.push(path);
  const container = document.createElement("div");
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  mountedApps.push(() => app.unmount());
  await nextTick();
  await Promise.resolve();
  return { container, router };
}
describe("ProjectManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 0,
      list: [],
    });
    getProjectStatisticsApi.mockResolvedValue({
      TOTAL: 0,
      PROCESSING: 0,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
    });
  });
  afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

  it("loads statistics once while pagination only refreshes the project list", async () => {
    const { container } = await mountPage();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(1);

    container.querySelector<HTMLButtonElement>(".paginate")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(2);
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: 20,
    });
  });

  it("preserves all selected statuses and iteration values", async () => {
    const { container } = await mountPage();

    container.querySelector<HTMLButtonElement>(".filter-status")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      status: ["RUNNING", "FAILED"],
      iterationEnabled: [true, false],
      pageNo: 1,
      pageSize: 20,
    });
  });

  it("requests server-side deadline sorting from the first page", async () => {
    const { container } = await mountPage();

    container.querySelector<HTMLButtonElement>(".sort-deadline")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      ascSort: true,
      pageNo: 1,
      pageSize: 20,
      sortField: "deadline",
    });
  });

  it("往返新建页保留列表实例和分页，返回时刷新列表与统计", async () => {
    const { container, router } = await mountPage();
    const paginate = container.querySelector<HTMLButtonElement>(".paginate");
    paginate?.click();
    await nextTick();
    await router.push({ name: "project-create" });
    expect(getProjectListApi).toHaveBeenCalledTimes(2);
    expect(container.querySelector(".paginate")).toBe(paginate);
    expect(
      container.querySelector<HTMLElement>(".project-management-page")?.style
        .display,
    ).toBe("none");
    await router.push({ name: "project-management" });
    await nextTick();
    expect(getProjectListApi).toHaveBeenCalledTimes(3);
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(2);
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: 20,
    });
    expect(container.querySelector(".paginate")).toBe(paginate);
  });

  it("直达新建页不加载隐藏列表，取消返回后加载", async () => {
    const { router } = await mountPage("/project-management/create");
    expect(getProjectListApi).not.toHaveBeenCalled();
    expect(getProjectStatisticsApi).not.toHaveBeenCalled();
    await router.push({ name: "project-management" });
    await nextTick();
    expect(getProjectListApi).toHaveBeenCalledTimes(1);
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
  });
});
