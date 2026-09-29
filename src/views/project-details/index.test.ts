import { createApp, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectDetailPage from "./index.vue";

const apiMocks = vi.hoisted(() => ({
  getAnnotationTaskListApi: vi.fn(),
  getProjectDetailApi: vi.fn(),
  getProjectIterationsApi: vi.fn(),
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => ({ params: { id: "PJ202609210001" } }),
    useRouter: () => ({ push: vi.fn() }),
  };
});
vi.mock("@/api/project", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/project")>();
  return { ...actual, ...apiMocks };
});
vi.mock("@/api/annotation-task", () => ({
  getAnnotationTaskListApi: apiMocks.getAnnotationTaskListApi,
}));
vi.mock("./components/ReassignModal.vue", () => ({ default: {} }));
vi.mock("./components/ModelIterationPanel.vue", () => ({ default: {} }));

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.clearAllMocks();
  sessionStorage.clear();
});

describe("project detail page", () => {
  it("开发环境设计会话使用本地项目详情且保持只读", async () => {
    sessionStorage.setItem("local-design-admin-session", "1");
    const container = document.createElement("div");
    const app = createApp(ProjectDetailPage);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    expect(apiMocks.getProjectDetailApi).not.toHaveBeenCalled();
    expect(container.textContent).toContain("医学影像项目");
    expect(container.textContent).toContain("医学影像");
    expect(container.querySelectorAll("input")).toHaveLength(0);
    expect(container.querySelectorAll("textarea")).toHaveLength(0);
  });

  it("只加载项目详情并展示新建项目的六个只读区块", async () => {
    vi.stubEnv("DEV", false);
    apiMocks.getProjectDetailApi.mockResolvedValue({
      projectId: 1,
      projectCode: "PJ202609210001",
      projectName: "医学影像项目",
      projectDesc: "项目说明",
      annotationTypeId: 1,
      deadline: "2026-09-30",
      dataCount: 100,
      batchSize: 10,
      projectStatus: "PROCESSING",
      iterationEnabled: true,
      ownerUserId: 1,
      datasetId: 2,
      dataType: "IMAGE",
      sceneId: 3,
      annotatorUserIds: [11, 12],
      qualityUserIds: { first: [13] },
      iterationConfig: { targetAccuracy: 95, maxRounds: 3 },
    });
    apiMocks.getAnnotationTaskListApi.mockResolvedValue({
      list: [],
      total: 0,
    });
    apiMocks.getProjectIterationsApi.mockResolvedValue([]);

    const container = document.createElement("div");
    const app = createApp(ProjectDetailPage);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    expect(apiMocks.getProjectDetailApi).toHaveBeenCalledWith("PJ202609210001");
    expect(apiMocks.getAnnotationTaskListApi).not.toHaveBeenCalled();
    expect(apiMocks.getProjectIterationsApi).not.toHaveBeenCalled();
    for (const title of [
      "基础配置",
      "数据来源",
      "标签模版",
      "团队成员",
      "质检方案",
      "模型服务",
    ]) {
      expect(container.textContent).toContain(title);
    }
    expect(container.textContent).toContain("医学影像项目");
    expect(container.textContent?.match(/医学影像项目/g) ?? []).toHaveLength(1);
    expect(container.textContent?.match(/PJ202609210001/g) ?? []).toHaveLength(
      1,
    );
    expect(container.textContent).not.toContain("返回列表");
    expect(container.textContent).not.toContain("搜索任务");
  });

  it("使用所属一级页面构造项目管理到项目详情的完整面包屑", async () => {
    vi.stubEnv("DEV", false);
    apiMocks.getProjectDetailApi.mockResolvedValue({
      projectId: 1,
      projectCode: "PJ202609210001",
      projectName: "医学影像项目",
      projectDesc: "",
      annotationTypeId: 1,
      deadline: "2026-09-30",
      dataCount: 0,
      batchSize: 10,
      projectStatus: "PROCESSING",
      iterationEnabled: false,
      ownerUserId: 1,
      datasetId: 2,
      dataType: "IMAGE",
      sceneId: 3,
    });
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(
        callback(
          [
            {
              path: "/project-management/PJ202609210001",
              title: "项目详情",
            },
          ],
          { fullPath: "/project-management/PJ202609210001" },
        ),
      );
    });

    const container = document.createElement("div");
    const app = createApp(ProjectDetailPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/project-management", title: "项目管理" },
      {
        path: "/project-management/PJ202609210001",
        title: "项目详情",
      },
    ]);
  });
});
