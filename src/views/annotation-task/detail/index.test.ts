import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick, type PropType } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DmTableColumn } from "@/components/Table/types";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
const infoMessage = vi.hoisted(() => vi.fn());
const routeState = vi.hoisted(() => ({
  fullPath: "/task-management/PJ202609220001/tasks/project-task-1/annotation",
  name: "project-task-annotation-detail",
  params: {
    projectId: "PJ202609220001",
    taskId: "project-task-1",
  },
  meta: {} as Record<string, unknown>,
}));
const routerPush = vi.hoisted(() => vi.fn());
const routerResolve = vi.hoisted(() =>
  vi.fn(() => ({ href: "/resolved-2d-workbench" })),
);
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => ({ push: routerPush, resolve: routerResolve }),
  };
});
vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return {
    ...actual,
    message: { ...actual.message, info: infoMessage },
  };
});
vi.mock("@/api/annotation-task", () => ({
  ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE: 30,
  completeIterativeAnnotationTaskApi: vi.fn(),
  getAnnotationTaskDetailApi: vi.fn(),
  getAnnotationTaskQualityRecordsApi: vi.fn(),
  getAnnotationTaskValidationRecordsApi: vi.fn(),
  submitAnnotationTaskQualityApi: vi.fn(),
}));
vi.mock("@/components/Table/index.vue", () => ({
  default: defineComponent({
    name: "DmAppTable",
    props: {
      columns: {
        type: Array as PropType<DmTableColumn<Record<string, unknown>>[]>,
        default: () => [],
      },
      dataSource: {
        type: Array as PropType<Array<Record<string, unknown>>>,
        default: () => [],
      },
    },
    setup(props) {
      return () =>
        h("div", { class: "detail-table-stub" }, [
          props.columns.map((column) => h("span", String(column.title))),
          props.dataSource.map((record) => h("span", String(record.id))),
        ]);
    },
  }),
}));
vi.mock("../components/SampleCard.vue", () => ({
  default: defineComponent({
    name: "SampleCard",
    props: { sample: { type: Object, required: true } },
    emits: ["open"],
    setup(props) {
      return () =>
        h(
          "div",
          { class: "annotation-sample-card-stub" },
          `${props.sample.code} ${props.sample.name} 无需修改`,
        );
    },
  }),
}));
import AnnotationTaskDetail from "./index.vue";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { getProjectTaskMockRows } from "@/views/task-management/project-task-mock";
import * as llmProjectApi from "@/api/llm-image-project";
import { createLlmWorkbenchContext } from "@/views/llm-image-annotation-workbench/llmWorkbenchFixtures";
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
  infoMessage.mockReset();
  routerPush.mockReset();
  routerResolve.mockClear();
  vi.restoreAllMocks();
  routeState.fullPath =
    "/task-management/PJ202609220001/tasks/project-task-1/annotation";
  routeState.name = "project-task-annotation-detail";
  routeState.params = {
    projectId: "PJ202609220001",
    taskId: "project-task-1",
  };
  routeState.meta = {};
  sessionStorage.clear();
  localStorage.clear();
});
describe("project annotation task detail", () => {
  it("还原三级标注任务详情页的 Mock 内容和双层面包屑", async () => {
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(callback([], { fullPath: routeState.fullPath }));
    });
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.component(
      "DmAppTable",
      defineComponent({
        props: {
          columns: {
            type: Array as PropType<DmTableColumn<Record<string, unknown>>[]>,
            default: () => [],
          },
          dataSource: {
            type: Array as PropType<Array<Record<string, unknown>>>,
            default: () => [],
          },
        },
        setup(props) {
          return () =>
            h("div", { class: "detail-table-stub" }, [
              props.columns.map((column) => h("span", String(column.title))),
              props.dataSource.map((record) => h("span", String(record.id))),
            ]);
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    expect(container.textContent).toContain("医学影像标注任务");
    expect(container.textContent).toContain("标注中");
    expect(container.textContent).toContain("PJ202609220001");
    expect(container.textContent).toContain("第 1 批");
    expect(container.textContent).toContain("标注员A");
    expect(container.textContent).toContain("样本数量6 个");
    expect(container.textContent).toContain("样本 005");
    expect(container.textContent).not.toContain("必须修改");
    expect(container.textContent).not.toContain("建议修改");
    expect(container.textContent).not.toContain("规则校验记录");
    expect(container.textContent).not.toContain("校验时间");
    expect(container.querySelector(".annotation-task-records")).toBeNull();
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(6);
    expect(
      container.querySelector(".project-task-sample-card")?.textContent,
    ).toContain("人工 1");
    expect(container.textContent).toContain("AI标注");
    expect(container.textContent).toContain("待返修");
    expect(container.textContent).toContain("未提交");
    expect(container.textContent).not.toContain("未标注");
    expect(container.textContent).not.toContain("进入标注");
    expect(
      [
        ...container.querySelectorAll(
          ".annotation-task-sample-filters > button",
        ),
      ].map((button) => button.textContent?.trim()),
    ).toEqual(["全部", "已提交", "未提交/待返修", "AI标注"]);
    expect(
      container.querySelector(".annotation-task-sample-search"),
    ).not.toBeNull();
    const reviewRecordsButton = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "审核记录");
    expect(reviewRecordsButton).not.toBeUndefined();
    reviewRecordsButton?.click();
    await nextTick();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-task-review-records",
      params: { projectId: "PJ202609220001", taskId: "project-task-1" },
    });
    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/task-management", title: "任务管理" },
      {
        path: "/task-management/PJ202609220001/tasks",
        title: "项目任务",
      },
      {
        path: routeState.fullPath,
        title: "标注任务详情",
      },
    ]);
  });
  it("车道线任务展示两张样本，进入工作台从当前详情页打开新标签", async () => {
    routeState.name = "project-management-task-annotation-detail";
    routeState.params = {
      projectId: "PJ202611210001",
      taskId: "lane-line-task-1",
    };
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelectorAll(".project-task-sample-card"),
      ).toHaveLength(2),
    );
    expect(container.textContent).toContain("车道线标注项目·第1批标注任务");
    expect(container.textContent).toContain("20240314_115839_i.jpg");
    expect(container.textContent).toContain("merged_1148293069913718784_i.jpg");
    expect(open).not.toHaveBeenCalled();
    container
      .querySelector<HTMLButtonElement>(".annotation-task-workbench-button")!
      .click();
    expect(routerResolve).toHaveBeenLastCalledWith({
      name: "lane-line-designer",
      query: {
        projectId: "PJ202611210001",
        taskId: "lane-line-task-1",
        itemId: "20240314_115839_i",
      },
    });
    expect(open).toHaveBeenCalledExactlyOnceWith(
      "/resolved-2d-workbench",
      "_blank",
      "noopener,noreferrer",
    );
    container
      .querySelector<HTMLElement>(
        '[aria-label="merged_1148293069913718784_i.jpg"]',
      )!
      .click();
    expect(routerResolve).toHaveBeenLastCalledWith({
      name: "lane-line-designer",
      query: {
        projectId: "PJ202611210001",
        taskId: "lane-line-task-1",
        itemId: "merged_1148293069913718784_i",
      },
    });
    expect(open).toHaveBeenCalledTimes(2);
    expect(routerPush).not.toHaveBeenCalled();
  });

  it.each([
    ["project-task-annotation-detail", "image-annotation-workbench"],
    ["project-management-task-annotation-detail", "image-annotation-workbench"],
  ])("%s 的工作台按钮在新标签页打开 %s", async (routeName, designerName) => {
    routeState.name = routeName;
    routeState.params.projectId = "PJ202609230001";
    const basePath =
      routeName === "project-management-task-annotation-detail"
        ? "project-management"
        : "task-management";
    routeState.fullPath = `/${basePath}/PJ202609230001/tasks/project-task-1/annotation`;
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];
    buttons
      .find((button) => button.textContent?.includes("进入工作台"))
      ?.click();
    expect(routerResolve).toHaveBeenCalledWith({
      name: designerName,
      query: {
        projectId: "PJ202609230001",
        taskId: "project-task-1",
        itemId: "project-sample-1",
      },
    });
    expect(open).toHaveBeenCalledWith(
      "/resolved-2d-workbench",
      "_blank",
      "noopener,noreferrer",
    );
    expect(routerPush).not.toHaveBeenCalled();
    expect(infoMessage).not.toHaveBeenCalled();
  });
  it.each([
    ["project-management", "project-management-task-annotation-detail"],
    ["task-management", "project-task-annotation-detail"],
  ])(
    "%s 的 OCC 标注任务在新标签页打开静态工作台",
    async (basePath, routeName) => {
      routeState.name = routeName;
      routeState.fullPath = `/${basePath}/PJDEMO-OCC/tasks/project-task-1/annotation`;
      routeState.params = { projectId: "PJDEMO-OCC", taskId: "project-task-1" };
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      const container = document.createElement("div");
      const app = createApp(AnnotationTaskDetail).use(i18n);
      app.mount(container);
      mountedApps.push(() => app.unmount());

      const button = await vi.waitFor(() => {
        const button = [...container.querySelectorAll("button")].find((item) =>
          item.textContent?.includes("进入工作台"),
        );
        expect(button).toBeDefined();
        return button!;
      });
      button.click();

      expect(open).toHaveBeenCalledWith(
        "/designs/occ-workbench/workbench.html",
        "_blank",
        "noopener,noreferrer",
      );
      expect(infoMessage).not.toHaveBeenCalled();
      expect(routerPush).not.toHaveBeenCalled();
    },
  );
  it.each([
    "project-task-annotation-detail",
    "project-management-task-annotation-detail",
  ])("%s 显示点云任务详情并以当前样本打开 3D 工作台", async (routeName) => {
    routeState.name = routeName;
    routeState.params = {
      projectId: "PJ202609230002",
      taskId: "point-cloud-task-3",
    };
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("路口点云标注任务"),
    );
    expect(container.textContent).not.toContain("医学影像");
    expect(container.textContent).toContain("样本数量160 个");
    expect(container.textContent).toContain("2026-10-12");
    expect(container.textContent).toContain("道路点云 001.pcd");
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("进入工作台"))
      ?.click();
    expect(routerResolve).toHaveBeenLastCalledWith({
      name: "point-cloud-designer",
      query: {
        projectId: "PJ202609230002",
        taskId: "point-cloud-task-3",
        itemId: "point-cloud-task-3-sample-1",
      },
    });
    container
      .querySelector<HTMLElement>('[aria-label="道路点云 002.pcd"]')
      ?.click();
    expect(routerResolve).toHaveBeenLastCalledWith({
      name: "point-cloud-designer",
      query: {
        projectId: "PJ202609230002",
        taskId: "point-cloud-task-3",
        itemId: "point-cloud-task-3-sample-2",
      },
    });
    expect(open).toHaveBeenCalledWith(
      "/resolved-2d-workbench",
      "_blank",
      "noopener,noreferrer",
    );
    expect(infoMessage).not.toHaveBeenCalled();
  });

  it.each([
    "project-task-annotation-detail",
    "project-management-task-annotation-detail",
  ])(
    "%s 的医疗任务及样本入口在新标签页打开独立医疗工作台",
    async (routeName) => {
      routeState.name = routeName;
      routeState.params = {
        projectId: "PJ202610210001",
        taskId: "medical-task-3",
      };
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      const container = document.createElement("div");
      const app = createApp(AnnotationTaskDetail).use(i18n);
      app.mount(container);
      mountedApps.push(() => app.unmount());
      await vi.waitFor(() =>
        expect(container.textContent).toContain("肺部CT影像标注任务"),
      );
      expect(container.textContent).toContain("样本数量160 个");
      expect(container.textContent).toContain("胸部CT检查 001");
      expect(
        container.querySelectorAll(".project-task-sample-card"),
      ).toHaveLength(30);
      [...container.querySelectorAll<HTMLButtonElement>("button")]
        .find((button) => button.textContent?.includes("进入工作台"))
        ?.click();
      expect(routerResolve).toHaveBeenLastCalledWith({
        name: "medical-annotation-workbench",
        query: {
          projectId: "PJ202610210001",
          taskId: "medical-task-3",
          itemId: "medical-task-3-sample-1",
        },
      });
      container
        .querySelector<HTMLElement>('[aria-label="胸部CT检查 002"]')
        ?.click();
      expect(routerResolve).toHaveBeenLastCalledWith({
        name: "medical-annotation-workbench",
        query: {
          projectId: "PJ202610210001",
          taskId: "medical-task-3",
          itemId: "medical-task-3-sample-2",
        },
      });
      expect(infoMessage).not.toHaveBeenCalled();
      expect(open).toHaveBeenCalledTimes(2);
      expect(open).toHaveBeenLastCalledWith(
        "/resolved-2d-workbench",
        "_blank",
        "noopener,noreferrer",
      );
    },
  );

  it("医疗项目无效任务显示错误而不回填道路任务", async () => {
    routeState.params = {
      projectId: "PJ202610210001",
      taskId: "project-task-1",
    };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("任务详情不存在或加载失败"),
    );
    expect(container.textContent).not.toContain("进入工作台");
  });

  it("点云样本先对全部样本筛选和搜索，再以30条分页", async () => {
    routeState.params = {
      projectId: "PJ202609230002",
      taskId: "point-cloud-task-3",
    };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("路口点云标注任务"),
    );
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(30);
    [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".annotation-task-sample-filters button",
      ),
    ]
      .find((button) => button.textContent === "未提交/待返修")
      ?.click();
    await nextTick();
    expect(container.textContent).toContain("道路点云 081.pcd");
    expect(container.textContent).not.toContain("道路点云 001.pcd");
    const search = container.querySelector<HTMLInputElement>(
      ".annotation-task-sample-search input",
    )!;
    search.value = "160";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(1);
    expect(container.textContent).toContain("道路点云 160.pcd");
  });

  it("点云审核详情保持独立状态及项目管理面包屑", async () => {
    routeState.name = "project-management-task-review-detail";
    routeState.params = {
      projectId: "PJ202609230002",
      taskId: "point-cloud-task-4",
    };
    const breadcrumbs = vi.fn();
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.provide(MAIN_LAYOUT_BREADCRUMB, (callback: () => unknown) =>
      breadcrumbs(callback()),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("路口点云审核任务"),
    );
    expect(container.textContent).toContain("待开始");
    expect(container.textContent).not.toContain("医学影像");
    expect(container.textContent).not.toContain("进入工作台");
    expect(breadcrumbs.mock.lastCall?.[0][1].path).toBe(
      "/project-management/PJ202609230002/tasks",
    );
  });

  it("点云任务错误编号显示加载失败，不借用医学影像详情", async () => {
    routeState.params = { projectId: "PJ202609230002", taskId: "missing" };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("任务详情不存在或加载失败"),
    );
    expect(container.textContent).not.toContain("医学影像");
    expect(container.textContent).not.toContain("进入工作台");
  });

  it("没有审核记录时审核记录按钮置灰", async () => {
    routeState.params.taskId = "project-task-no-record";
    const rows = await getProjectTaskMockRows(routeState.params.projectId);
    await writeTestMockRecord(
      `project-task-mocks:${routeState.params.projectId}`,
      [
        ...rows,
        {
          ...rows[0]!,
          id: "project-task-no-record",
          taskName: "无记录标注任务",
        },
      ],
    );
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    const button = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((item) => item.textContent?.trim() === "审核记录");
    expect(button?.disabled).toBe(true);
  });
  it("标注任务点击提交后完成任务并返回项目任务页", async () => {
    const { applyProjectTaskReviewDecision } = await import(
      "@/views/task-management/project-task-mock"
    );
    await applyProjectTaskReviewDecision(
      "PJ202609220001",
      "project-task-2",
      "reject",
    );
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("提交"))
      ?.click();
    await nextTick();
    await vi.waitFor(() => expect(routerPush).toHaveBeenCalled());
    const saved = JSON.stringify(
      await readTestMockRecord("project-task-mocks:PJ202609220001"),
    );
    expect(saved).toContain(
      '"id":"project-task-1","taskName":"医学影像标注任务","type":"annotation","status":"completed"',
    );
    expect(saved).toContain(
      '"id":"project-task-2","taskName":"医学影像审核任务","type":"review","status":"running"',
    );
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-tasks",
      params: { id: "PJ202609220001" },
    });
  });
  it("审核任务三级页复用标注详情布局并使用审核面包屑", async () => {
    routeState.fullPath =
      "/task-management/PJ202609220001/tasks/project-task-2/review";
    routeState.name = "project-task-review-detail";
    routeState.params.taskId = "project-task-2";
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(callback([], { fullPath: routeState.fullPath }));
    });
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    expect(container.textContent).toContain("医学影像审核任务");
    expect(container.textContent).toContain("审核中");
    expect(container.textContent).toContain("样本列表");
    expect(container.textContent).toContain("审核驳回");
    expect(container.textContent).toContain("审核通过");
    expect(container.textContent).not.toContain("进入工作台");
    expect(container.textContent).not.toContain("提交");
    expect(
      [
        ...container.querySelectorAll(
          ".annotation-task-sample-filters > button",
        ),
      ].map((button) => button.textContent?.trim()),
    ).toEqual(["全部", "已审核", "未审核/复审"]);
    const sampleStatuses = [
      ...container.querySelectorAll(
        ".project-task-sample-card .project-task-sample-tags .ant-tag:first-child",
      ),
    ].map((tag) => tag.textContent?.trim());
    expect(sampleStatuses).toEqual([
      "已审核",
      "已审核",
      "未审核",
      "未审核",
      "未审核",
      "已审核",
    ]);
    expect(container.textContent).toContain("问题 3");
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(6);
    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/task-management", title: "任务管理" },
      {
        path: "/task-management/PJ202609220001/tasks",
        title: "项目任务",
      },
      {
        path: routeState.fullPath,
        title: "审核任务详情",
      },
    ]);
  });
  it("审核通过后完成审核任务并返回项目任务页", async () => {
    routeState.fullPath =
      "/task-management/PJ202609220001/tasks/project-task-2/review";
    routeState.name = "project-task-review-detail";
    routeState.params.taskId = "project-task-2";
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("审核通过"))
      ?.click();
    await nextTick();
    await vi.waitFor(() => expect(routerPush).toHaveBeenCalled());
    expect(
      JSON.stringify(
        await readTestMockRecord("project-task-mocks:PJ202609220001"),
      ),
    ).toContain(
      '"id":"project-task-2","taskName":"医学影像审核任务","type":"review","status":"completed"',
    );
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-tasks",
      params: { id: "PJ202609220001" },
    });
  });
  it("审核驳回后保持审核任务进行中并恢复对应标注任务", async () => {
    routeState.fullPath =
      "/task-management/PJ202609220001/tasks/project-task-2/review";
    routeState.name = "project-task-review-detail";
    routeState.params.taskId = "project-task-2";
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("审核驳回"))
      ?.click();
    await nextTick();
    await vi.waitFor(() => expect(routerPush).toHaveBeenCalled());
    const saved = JSON.stringify(
      await readTestMockRecord("project-task-mocks:PJ202609220001"),
    );
    expect(saved).toContain(
      '"id":"project-task-1","taskName":"医学影像标注任务","type":"annotation","status":"running"',
    );
    expect(saved).toContain(
      '"id":"project-task-2","taskName":"医学影像审核任务","type":"review","status":"running"',
    );
  });
});
describe("具身智能任务详情名称", () => {
  it.each([
    [
      "project-task-1",
      "annotation",
      "机器人抓取动作标注任务",
      "project-management",
    ],
    [
      "project-task-2",
      "review",
      "机器人抓取动作审核任务",
      "project-management",
    ],
    ["project-task-3", "annotation", "机器人运动轨迹标注任务", "project"],
    ["project-task-4", "review", "机器人运动轨迹审核任务", "project"],
    [
      "project-task-5",
      "annotation",
      "机器人交互意图标注任务",
      "project-management",
    ],
    [
      "project-task-6",
      "review",
      "机器人交互意图审核任务",
      "project-management",
    ],
  ])("%s 详情显示列表对应名称 %s", async (id, type, name, entry) => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试具身智能",
      sceneName: "具身智能",
    });
    const basePath =
      entry === "project" ? "task-management" : "project-management";
    routeState.name = `${entry}-task-${type}-detail`;
    routeState.fullPath = `/${basePath}/${project.projectCode}/tasks/${id}/${type}`;
    routeState.params = { projectId: project.projectCode, taskId: id };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    expect(container.textContent).toContain(name);
    expect(container.textContent).not.toContain("医学影像人工标注");
    expect(routeState.meta.title).toBe(name);
  });
});
describe("新建普通项目任务详情名称", () => {
  it.each([
    ["project-task-1", "annotation"],
    ["project-task-2", "review"],
    ["project-task-3", "annotation"],
    ["project-task-4", "review"],
    ["project-task-5", "annotation"],
    ["project-task-6", "review"],
  ])("%s 顶部与项目任务列表对应记录同名", async (taskId, type) => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试VLA",
    });
    const row = (await getProjectTaskMockRows(project.projectCode)).find(
      (item) => item.id === taskId,
    )!;
    routeState.name = `project-management-task-${type}-detail`;
    routeState.params = { projectId: project.projectCode, taskId };
    routeState.fullPath = `/project-management/${project.projectCode}/tasks/${taskId}/${type}`;
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title")?.textContent,
      ).toBe(row.taskName),
    );
    expect(routeState.meta.title).toBe(row.taskName);
  });
});

describe("内置项目的标注与审核详情任务名", () => {
  it.each([
    [
      "PJ202609230002",
      "annotation",
      "project-task-1",
      "城市点云项目·第1批标注任务",
    ],
    [
      "PJ202609230002",
      "review",
      "project-task-2",
      "城市点云项目·第1批审核任务",
    ],
    [
      "PJ202609230003",
      "annotation",
      "project-task-3",
      "客服文本项目·第2批标注任务",
    ],
    [
      "PJ202609230003",
      "review",
      "project-task-4",
      "客服文本项目·第2批审核任务",
    ],
    [
      "PJ202609230004",
      "annotation",
      "project-task-5",
      "大模型评测项目·第3批标注任务",
    ],
    [
      "PJ202609230004",
      "review",
      "project-task-6",
      "大模型评测项目·第3批审核任务",
    ],
    [
      "PJ202609230005",
      "annotation",
      "project-task-1",
      "视频分析项目·第1批标注任务",
    ],
    [
      "PJ202609230005",
      "review",
      "project-task-2",
      "视频分析项目·第1批审核任务",
    ],
    [
      "PJ202609230006",
      "annotation",
      "project-task-3",
      "图片采集项目·第2批标注任务",
    ],
    [
      "PJ202609230006",
      "review",
      "project-task-4",
      "图片采集项目·第2批审核任务",
    ],
    [
      "PJ202609230007",
      "annotation",
      "project-task-5",
      "智能问答项目·第3批标注任务",
    ],
    [
      "PJ202609230007",
      "review",
      "project-task-6",
      "智能问答项目·第3批审核任务",
    ],
  ])(
    "%s %s 详情标题与面包屑使用所属任务名",
    async (projectId, type, taskId, expected) => {
      routeState.name = `project-management-task-${type}-detail`;
      routeState.params = { projectId, taskId };
      routeState.fullPath = `/project-management/${projectId}/tasks/${taskId}/${type}`;
      const container = document.createElement("div");
      const app = createApp(AnnotationTaskDetail);
      app.use(i18n);
      app.mount(container);
      mountedApps.push(() => app.unmount());
      await vi.waitFor(() =>
        expect(
          container.querySelector(".annotation-task-detail-title"),
        ).not.toBeNull(),
      );
      expect(
        container.querySelector(".annotation-task-detail-title")?.textContent,
      ).toBe(expected);
      expect(routeState.meta.title).toBe(expected);
    },
  );
});

describe("任务管理列表项目名在标注和审核详情中回显", () => {
  it.each([
    ["annotation", "project-task-1", "客服文本项目·第1批标注任务"],
    ["review", "project-task-2", "客服文本项目·第1批审核任务"],
  ])("%s 详情标题保持列表项目名", async (type, taskId, expectedName) => {
    routeState.name = `project-task-${type}-detail`;
    routeState.params.projectId = "PJ202609220003";
    routeState.params.taskId = taskId;
    routeState.fullPath = `/task-management/PJ202609220003/tasks/${taskId}/${type}`;
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title")?.textContent,
      ).toBe(expectedName),
    );
    expect(routeState.meta.title).toBe(expectedName);
  });
});

describe("具身智能工作台新标签页入口", () => {
  it("具身审核任务进入同一工作台并携带审核模式", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试具身智能",
      sceneName: "具身智能",
    });
    routeState.params = {
      projectId: project.projectCode,
      taskId: "project-task-4",
    };
    routeState.name = "project-management-task-review-detail";
    routeState.fullPath = `/project-management/${project.projectCode}/tasks/project-task-4/review`;
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-workbench-button"),
      ).not.toBeNull(),
    );
    container
      .querySelector<HTMLButtonElement>(".annotation-task-workbench-button")!
      .click();
    const url = new URL(String(open.mock.calls[0]?.[0]), "http://localhost");
    expect(url.pathname).toBe("/uitool/embodied-annotation");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      taskId: "project-task-4",
      mode: "review",
      itemId: "project-sample-1",
    });
    open.mockRestore();
  });

  it("按任务素材清单展示具身样本并点击对应样本打开工作台", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试具身智能",
      sceneName: "具身智能",
    });
    await writeTestMockRecord(
      `embodied-task-media:${project.projectCode}:project-task-3`,
      [
        {
          itemId: "robot-sample-7",
          mediaId: "robot-demo",
          url: "/media/robot.mp4",
          durationMs: 12000,
          fps: 24,
          width: 1280,
          height: 720,
        },
      ],
    );
    routeState.params = {
      projectId: project.projectCode,
      taskId: "project-task-3",
    };
    routeState.name = "project-management-task-annotation-detail";
    routeState.fullPath = `/project-management/${project.projectCode}/tasks/project-task-3/annotation`;
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    const cards = container.querySelectorAll<HTMLElement>(
      ".project-task-sample-card",
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]?.textContent).toContain("未提交");
    cards[0]?.click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(
      new URL(
        String(open.mock.calls[0]?.[0]),
        "http://localhost",
      ).searchParams.get("itemId"),
    ).toBe("robot-sample-7");
  });

  it("测试VLA项目顶部工作台入口在新标签页打开驾驶VLA设计稿并携带任务上下文", async () => {
    routeState.params = {
      projectId: "PJLOCAL9009",
      taskId: "project-task-1",
    };
    routeState.name = "project-management-task-annotation-detail";
    routeState.fullPath =
      "/project-management/PJLOCAL9009/tasks/project-task-1/annotation";
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    if (routeState.params.projectId === "PJLOCAL9009") {
      const { default: seed } = await import(
        "../../../../mock/data/vla-annotation%3APJLOCAL9009%3Aproject-task-1.json"
      );
      await writeTestMockRecord(
        "vla-annotation:PJLOCAL9009:project-task-1",
        seed,
      );
    }
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("进入工作台"))
      ?.click();

    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("/uitool/vla-annotation?"),
      "_blank",
      "noopener,noreferrer",
    );
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(2);
    expect(container.textContent).toContain("标注中 · 80%");
    expect(container.textContent).toContain("标注完成 · 100%");
    const url = new URL(String(open.mock.calls[0]?.[0]), "http://localhost");
    expect(url.pathname).toBe("/uitool/vla-annotation");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      projectId: "PJLOCAL9009",
      taskId: "project-task-1",
      itemId: "project-sample-1",
    });
    expect(routerPush).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("具身标注任务点击工作台打开首个样本并保留当前详情", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试具身智能",
      sceneName: "具身智能",
    });
    routeState.params = {
      projectId: project.projectCode,
      taskId: "project-task-3",
    };
    routeState.name = "project-management-task-annotation-detail";
    routeState.fullPath = `/project-management/${project.projectCode}/tasks/project-task-3/annotation`;
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    await nextTick();
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("进入工作台"))
      ?.click();
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("/uitool/embodied-annotation?"),
      "_blank",
      "noopener,noreferrer",
    );
    const url = new URL(String(open.mock.calls[0]?.[0]), "http://localhost");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      projectId: project.projectCode,
      taskId: "project-task-3",
      itemId: "project-sample-1",
      entry: "project-management",
    });
    expect(routerPush).not.toHaveBeenCalled();
    open.mockRestore();
  });
});

describe("大模型任务样本筛选", () => {
  it.each([
    "project-task-annotation-detail",
    "project-management-task-annotation-detail",
    "project-task-review-detail",
    "project-management-task-review-detail",
  ])(
    "%s将返修或复审与未处理合并，排除已处理且保留卡片状态",
    async (routeName) => {
      const context = createLlmWorkbenchContext();
      const review = routeName.includes("review");
      context.reviewLevel = review ? 1 : undefined;
      const completed = context.sample;
      const rejected = {
        ...completed,
        id: "rejected-sample",
        name: "待处理返修图片",
      };
      const waiting = {
        ...completed,
        id: "waiting-sample",
        name: "待处理初次图片",
        status: "waiting" as const,
        result: undefined,
      };
      context.task.samples = [completed, rejected, waiting];
      context.task.reviewedSampleIds = [completed.id];
      context.task.rejectedSampleIds = [rejected.id];
      vi.spyOn(llmProjectApi, "getLlmProject").mockResolvedValue(
        context.project,
      );
      vi.spyOn(llmProjectApi, "getLlmWorkbenchContext").mockResolvedValue(
        context,
      );
      routeState.name = routeName;
      routeState.params = {
        projectId: context.project.projectCode,
        taskId: review
          ? context.task.reviewTaskIds[0]!
          : context.task.annotationTaskId,
      };
      const container = document.createElement("div");
      const app = createApp(AnnotationTaskDetail).use(i18n);
      app.mount(container);
      mountedApps.push(() => app.unmount());
      await vi.waitFor(() =>
        expect(
          container.querySelectorAll(".project-task-sample-card"),
        ).toHaveLength(3),
      );
      const filters = [
        ...container.querySelectorAll<HTMLButtonElement>(
          ".annotation-task-sample-filters > button",
        ),
      ];
      expect(filters.map((button) => button.textContent?.trim())).toEqual(
        review
          ? ["全部", "已审核", "未审核/复审"]
          : ["全部", "已提交", "未提交/待返修", "AI标注"],
      );
      filters[2]!.click();
      await nextTick();
      const cards = [
        ...container.querySelectorAll(".project-task-sample-card"),
      ];
      expect(
        cards.map((card) => card.querySelector("strong")?.textContent),
      ).toEqual([rejected.name, waiting.name]);
      expect(cards[0]!.textContent).toContain(review ? "复审" : "待返修");
      expect(cards[1]!.textContent).toContain(review ? "未审核" : "未提交");
      filters[1]!.click();
      await nextTick();
      expect(
        [...container.querySelectorAll(".project-task-sample-card strong")].map(
          (item) => item.textContent,
        ),
      ).toEqual([completed.name]);
      // 返修仍是模型生成来源，AI标签与提交状态不是互斥分类。
      if (!review) {
        filters[3]!.click();
        await nextTick();
        expect(
          container.querySelectorAll(".project-task-sample-card"),
        ).toHaveLength(2);
      }
      filters[2]!.click();
      const search = container.querySelector<HTMLInputElement>(
        ".annotation-task-sample-search input",
      )!;
      search.value = "返修";
      search.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      expect(
        container.querySelectorAll(".project-task-sample-card"),
      ).toHaveLength(1);
      expect(
        container.querySelector(".project-task-sample-card strong")
          ?.textContent,
      ).toBe(rejected.name);
    },
  );

  it("AI筛选显示生成结果，待处理合并失败与返修样本，搜索空态位于样本区内", async () => {
    const context = createLlmWorkbenchContext();
    context.reviewLevel = undefined;
    const generated = context.task.samples[0]!;
    context.task.samples = [
      generated,
      {
        ...generated,
        id: "failed-sample",
        name: "失败样本",
        status: "failed",
        result: undefined,
      },
      {
        ...generated,
        id: "waiting-sample",
        name: "待生成样本",
        status: "waiting",
        result: undefined,
      },
    ];
    context.task.rejectedSampleIds = [generated.id];
    vi.spyOn(llmProjectApi, "getLlmProject").mockResolvedValue(context.project);
    vi.spyOn(llmProjectApi, "getLlmWorkbenchContext").mockResolvedValue(
      context,
    );
    routeState.params = {
      projectId: context.project.projectCode,
      taskId: context.task.annotationTaskId,
    };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelectorAll(".project-task-sample-card"),
      ).toHaveLength(3),
    );
    const filters = [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".annotation-task-sample-filters button",
      ),
    ];
    filters.find((button) => button.textContent?.trim() === "AI标注")?.click();
    await nextTick();
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(1);
    expect(
      container.querySelector(".project-task-sample-card")?.textContent,
    ).toContain(generated.name);
    const search = container.querySelector<HTMLInputElement>(
      ".annotation-task-sample-search input",
    )!;
    search.value = "不存在的样本";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(
      container.querySelector(".annotation-task-samples-scroll .ant-empty"),
    ).not.toBeNull();
    expect(container.querySelector(".project-task-sample-grid")).toBeNull();
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    filters
      .find((button) => button.textContent?.trim() === "未提交/待返修")
      ?.click();
    await nextTick();
    expect(
      container.querySelectorAll(".project-task-sample-card"),
    ).toHaveLength(3);
    expect(container.querySelector(".ant-empty")).toBeNull();
  });
});

describe("任务详情不展示样本追溯", () => {
  it.each([
    "project-task-annotation-detail",
    "project-task-review-detail",
    "project-management-task-annotation-detail",
    "project-management-task-review-detail",
  ])("%s移除追溯入口并保留样本记录和原任务操作", async (routeName) => {
    const context = createLlmWorkbenchContext();
    const isReview = routeName.includes("review");
    if (!isReview) context.reviewLevel = undefined;
    context.sample.result!.history = [
      {
        actor: "样本修改人",
        at: "2026-11-16T09:00:00Z",
        before: { caption: "原描述" },
        after: { caption: "修订描述" },
      },
    ];
    const originalResult = structuredClone(context.sample.result);
    vi.spyOn(llmProjectApi, "getLlmProject").mockResolvedValue(context.project);
    vi.spyOn(llmProjectApi, "getLlmWorkbenchContext").mockResolvedValue(
      context,
    );
    const save = vi.spyOn(llmProjectApi, "saveLlmSampleResult");
    const decide = vi.spyOn(llmProjectApi, "decideLlmTask");
    routeState.name = routeName;
    routeState.params = {
      projectId: context.project.projectCode,
      taskId: isReview
        ? context.task.reviewTaskIds[0]!
        : context.task.annotationTaskId,
    };
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(".annotation-task-detail-title"),
      ).not.toBeNull(),
    );
    expect(container.textContent).not.toContain("原始输出与修改记录");
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(
      container.querySelector(".annotation-task-workbench-button"),
    ).not.toBeNull();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    container
      .querySelector<HTMLButtonElement>(".annotation-task-workbench-button")!
      .click();
    expect(routerResolve).toHaveBeenLastCalledWith({
      name: "llm-image-annotation-workbench",
      query: {
        projectId: context.project.projectCode,
        taskId: routeState.params.taskId,
        itemId: context.sample.id,
      },
    });
    container.querySelector<HTMLElement>(".project-task-sample-card")!.click();
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenLastCalledWith(
      "/resolved-2d-workbench",
      "_blank",
      "noopener,noreferrer",
    );
    expect(routerPush).not.toHaveBeenCalled();
    const submit = container.querySelector<HTMLButtonElement>(
      ".annotation-task-submit-button",
    );
    if (isReview) {
      expect(submit).toBeNull();
      expect(
        container.querySelector(".annotation-task-review-pass-button"),
      ).not.toBeNull();
    } else {
      expect(submit?.disabled).toBe(true);
      submit?.click();
      await nextTick();
      expect(routerPush).not.toHaveBeenCalled();
    }
    expect(context.sample.result).toEqual(originalResult);
    expect(save).not.toHaveBeenCalled();
    expect(decide).not.toHaveBeenCalled();
  });
});
