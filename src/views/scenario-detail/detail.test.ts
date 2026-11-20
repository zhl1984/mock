import { createApp, h, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ScenarioDetail from "./index.vue";

const api = vi.hoisted(() => ({
  overview: vi.fn(),
  datasets: vi.fn(),
  projects: vi.fn(),
  tasks: vi.fn(),
}));
vi.mock("@/api/scenario", () => ({
  getScenarioOverviewApi: api.overview,
  getScenarioDatasetsApi: api.datasets,
  getScenarioProjectsApi: api.projects,
  getScenarioTasksApi: api.tasks,
}));

afterEach(() => {
  document.body.innerHTML = "";
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** Verify that each tab requests the current scene's real detail API. */
it("loads scene detail tabs from their APIs", async () => {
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
  api.overview.mockResolvedValue({
    storageBytes: 2e12,
    projectCount: 3,
    taskCount: 5,
    iterationModelCount: 1,
  });
  api.datasets.mockResolvedValue({
    statistics: {
      storageBytes: 3.5e12,
      datasetCount: 1,
      availableCount: 1,
      parsingCount: 0,
      pendingCount: 0,
    },
    page: {
      pageNo: 1,
      pageSize: 10,
      total: 1,
      list: [
        {
          id: 4,
          name: "真实数据集",
          description: null,
          storageBytes: 2e12,
          itemCount: 12,
          projectReferenceCount: 0,
          createdAt: "2026-10-15T10:00:00",
          updatedAt: "2026-10-16T11:15:30",
        },
      ],
    },
  });
  api.projects.mockResolvedValue({
    statistics: {
      projectCount: 1,
      runningCount: 1,
      reviewingCount: 0,
      completedCount: 0,
      completionRate: 40,
    },
    page: {
      pageNo: 1,
      pageSize: 20,
      total: 1,
      list: [
        {
          id: 5,
          projectCode: "P5",
          projectName: "真实项目",
          projectTypeCategory: "数据标注",
          dataCount: 0,
          createdBy: null,
          creatorName: "甲",
          progressPercent: 40,
          projectStatus: "RUNNING",
          createdAt: "2026-11-01",
          updatedAt: "2026-10-15T10:10:10",
        },
      ],
    },
  });
  api.tasks.mockResolvedValue({
    statistics: {
      taskCount: 1,
      pendingCount: 0,
      runningCount: 1,
      todayCompletedCount: 0,
      riskCount: 0,
    },
    page: {
      pageNo: 1,
      pageSize: 20,
      total: 1,
      list: [
        {
          id: 6,
          taskName: "真实任务",
          taskType: "ANNOTATION",
          projectName: "真实项目",
          assigneeId: null,
          assigneeName: null,
          sampleTotal: 12,
          progressPercent: 40,
          status: "IN_PROGRESS",
          endAt: "2026-11-18T09:30:45",
          createdAt: "2026-11-01",
          updatedAt: "2026-11-20",
        },
      ],
    },
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/scenario-config/:id", component: ScenarioDetail }],
  });
  await router.push("/scenario-config/7");
  await router.isReady();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(RouterView) });
  app.use(router);
  app.use(i18n);
  app.provide(MAIN_LAYOUT_BREADCRUMB, async () => undefined);
  app.mount(host);
  try {
    await vi.waitFor(() => expect(host.textContent).toContain("1862.65"));
    expect(api.overview).toHaveBeenCalledWith(7);
    const tabs = Array.from(host.querySelectorAll<HTMLElement>('[role="tab"]'));
    tabs[1]!.click();
    await vi.waitFor(() => expect(host.textContent).toContain("真实数据集"));
    const datasetPanel = host.querySelector(".scenario-datasets")!;
    expect(datasetPanel.textContent).toContain("3259.63");
    expect(datasetPanel.textContent).toContain("1862.65 TB");
    datasetPanel.querySelector<HTMLButtonElement>(".sd-view")!.click();
    await vi.waitFor(() => {
      const drawer = document.body.querySelector(".ant-drawer-open");
      expect(drawer?.textContent).toContain("描述-");
      expect(drawer?.textContent).toContain("关联项目0");
      expect(drawer?.textContent).toContain("2026-10-15 10:00:00");
      expect(drawer?.textContent).toContain("2026-10-16 11:15:30");
    });
    document.body
      .querySelector<HTMLButtonElement>(".ant-drawer-close")!
      .click();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer-open")).toBeNull(),
    );
    expect(api.datasets).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ pageNo: 1 }),
    );
    tabs[2]!.click();
    await vi.waitFor(() => expect(host.textContent).toContain("真实项目"));
    host.querySelector<HTMLButtonElement>(".sp-name")!.click();
    await vi.waitFor(() => {
      const drawer = document.body.querySelector(
        ".ant-drawer-open .sp-detail-fields",
      );
      expect(drawer?.textContent).toContain(
        "项目列表真实项目项目类型数据标注数据规模(样本数)0项目创建人甲进度40%",
      );
      expect(drawer?.textContent).toContain("更新时间2026-10-15 10:10:10");
    });
    document.body
      .querySelector(".sp-detail-fields")!
      .closest(".ant-drawer")!
      .querySelector<HTMLButtonElement>(".ant-drawer-close")!
      .click();
    expect(api.projects).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ pageNo: 1 }),
    );
    tabs[3]!.click();
    await vi.waitFor(() => expect(host.textContent).toContain("真实任务"));
    host.querySelector<HTMLButtonElement>(".st-name")!.click();
    await vi.waitFor(() => {
      const drawer = document.body.querySelector(
        ".ant-drawer-open .st-detail-fields",
      );
      expect(drawer?.textContent).toContain("进度40%");
      expect(drawer?.textContent).toContain(
        "截止时间2026-11-18 09:30:45创建时间2026-11-01 00:00:00",
      );
    });
    expect(api.tasks).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ pageNo: 1 }),
    );
    await router.push("/scenario-config/8");
    await nextTick();
    await vi.waitFor(() => expect(api.overview).toHaveBeenCalledWith(8));
  } finally {
    app.unmount();
  }
});
