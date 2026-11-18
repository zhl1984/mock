import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import TaskManagement from "./index.vue";

const { getParticipatingProjectsApi, getParticipatingProjectStatisticsApi } =
  vi.hoisted(() => ({
    getParticipatingProjectsApi: vi.fn(),
    getParticipatingProjectStatisticsApi: vi.fn(),
  }));
vi.mock("@/api/task", async () => {
  const actual =
    await vi.importActual<typeof import("@/api/task")>("@/api/task");
  return {
    ...actual,
    getParticipatingProjectsApi,
    getParticipatingProjectStatisticsApi,
  };
});
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent } = await import("vue");
  return {
    default: defineComponent({
      emits: ["filter"],
      template: `<button class="filter-status" @click="$emit('filter', { filters: { projectStatus: [['RUNNING', 'FAILED']], projectTypeCategory: [['图像', '文本']] }, sorter: {}, pagination: { current: 4, pageSize: 20 } })" />`,
    }),
  };
});

const mountedApps: Array<() => void> = [];

/** 挂载任务管理列表，验证筛选值能进入参与项目查询。 */
async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/task-management",
        name: "task-management",
        component: TaskManagement,
      },
    ],
  });
  await router.push("/task-management");
  const container = document.createElement("div");
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.mount(container);
  mountedApps.push(() => app.unmount());
  await nextTick();
  await Promise.resolve();
  return container;
}

describe("TaskManagement filters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getParticipatingProjectsApi.mockResolvedValue({ total: 0, list: [] });
    getParticipatingProjectStatisticsApi.mockResolvedValue({
      totalCount: 0,
      runningCount: 0,
      completedCount: 0,
      abnormalCount: 0,
    });
  });
  afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

  it("preserves all selected statuses and categories", async () => {
    const container = await mountPage();
    container.querySelector<HTMLButtonElement>(".filter-status")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getParticipatingProjectsApi).toHaveBeenLastCalledWith({
      status: ["RUNNING", "FAILED"],
      projectTypeCategory: ["图像", "文本"],
      pageNo: 1,
      pageSize: 20,
    });
  });
});
