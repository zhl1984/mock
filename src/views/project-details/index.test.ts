import { createApp, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectDetailPage from "./index.vue";

const apiMocks = vi.hoisted(() => ({
  getAnnotationTaskListApi: vi.fn(),
  getProjectDetailApi: vi.fn(),
  getProjectIterationsApi: vi.fn(),
  getSaltIterationsApi: vi.fn().mockResolvedValue([]),
  getSaltVisualizationApi: vi.fn().mockResolvedValue(null),
}));
const routeState = vi.hoisted(() => ({ params: { id: "PJ202609210001" } }));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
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
vi.mock("@/api/salt-visualization", () => ({
  getSaltIterationsApi: apiMocks.getSaltIterationsApi,
  getSaltVisualizationApi: apiMocks.getSaltVisualizationApi,
}));
vi.mock("./components/ReassignModal.vue", () => ({ default: {} }));
vi.mock("./components/ModelIterationPanel.vue", () => ({ default: {} }));

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  routeState.params.id = "PJ202609210001";
  sessionStorage.clear();
});

describe("project detail page", () => {
  it("开发环境设计会话使用本地项目详情且保持只读", async () => {
    sessionStorage.setItem("local-design-admin-session", "1");
    const container = document.createElement("div");
    const app = createApp(ProjectDetailPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    expect(apiMocks.getProjectDetailApi).not.toHaveBeenCalled();
    expect(container.textContent).toContain("医学影像项目");
    expect(container.textContent).toContain("医学影像");
    expect(container.textContent).toContain("图像 / CT医学影像");
    expect(container.textContent).toContain("2026-09-01 ～ 2026-10-08");
    expect(container.textContent).toContain("医学影像样本集");
    expect(container.textContent).toContain("医学影像标签模版");
    expect(container.textContent).not.toContain("匹配模型标签");
    expect(container.textContent).toContain("默认质检方案");
    const fields = Object.fromEntries(
      [...container.querySelectorAll("dt")].map((label) => [
        label.textContent?.trim(),
        label.nextElementSibling?.textContent?.trim(),
      ]),
    );
    expect(fields["标注员"]).toBe("林玥");
    expect(fields["数据集"]).toContain("医学影像样本集");
    expect(fields["标签模版"]).toBe("医学影像标签模版");
    expect(fields["质检方案"]).toBe("默认质检方案");
    expect(container.textContent).not.toContain("选择数据集");
    expect(container.textContent).not.toContain("选择标签模版");
    expect(container.textContent).not.toContain("选择质检方案");
    expect(fields["一审审核员"]).toBe("张三");
    expect(fields["模型预标注"]).toBe("已开启");
    expect(fields["SALT自主学习"]).toBe("已开启");
    expect(container.querySelectorAll("input")).toHaveLength(0);
    expect(container.querySelectorAll("textarea")).toHaveLength(0);
    expect(container.textContent).not.toContain("SALT 自主学习概览");
    expect(container.textContent).not.toContain("查看实时可视化");
    expect(apiMocks.getSaltIterationsApi).not.toHaveBeenCalled();
    expect(apiMocks.getSaltVisualizationApi).not.toHaveBeenCalled();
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
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    expect(apiMocks.getProjectDetailApi).toHaveBeenCalledWith("PJ202609210001");
    expect(apiMocks.getAnnotationTaskListApi).not.toHaveBeenCalled();
    expect(apiMocks.getProjectIterationsApi).not.toHaveBeenCalled();
    expect(apiMocks.getSaltIterationsApi).not.toHaveBeenCalled();
    expect(apiMocks.getSaltVisualizationApi).not.toHaveBeenCalled();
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
    expect(container.textContent).not.toContain("PJ202609210001");
    expect(container.textContent).toContain("#11、#12");
    expect(container.textContent).toContain("#13");
    const missingFields = Object.fromEntries(
      [...container.querySelectorAll("dt")].map((label) => [
        label.textContent?.trim(),
        label.nextElementSibling?.textContent?.trim(),
      ]),
    );
    expect(missingFields["模型预标注"]).toBe("暂无");
    expect(missingFields["起止日期"]).toBe("暂无 ～ 2026-09-30");
    expect(missingFields["标签模版"]).toBe("暂无");
    expect(missingFields["质检方案"]).toBe("暂无");
    expect(container.textContent).not.toContain("返回列表");
    expect(container.textContent).not.toContain("搜索任务");
  });

  it("多审项目按节点展示成员，关闭迭代不展示准确度和轮数", async () => {
    routeState.params.id = "PJ202609230002";
    const container = document.createElement("div");
    const app = createApp(ProjectDetailPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    const fields = Object.fromEntries(
      [...container.querySelectorAll("dt")].map((label) => [
        label.textContent?.trim(),
        label.nextElementSibling?.textContent?.trim(),
      ]),
    );
    expect(fields["项目类型"]).toBe("点云 / 3D点云");
    expect(fields["一审审核员"]).toBe("张三");
    expect(fields["二审审核员"]).toBe("李四");
    expect(fields["模型预标注"]).toBe("未开启");
    expect(fields["SALT自主学习"]).toBe("未开启");
    expect(container.textContent).not.toContain("达标准确度");
    expect(container.textContent).not.toContain("轮数上限");
    expect(
      container.querySelectorAll("input, textarea, select, button"),
    ).toHaveLength(0);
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
