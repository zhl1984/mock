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

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => ({ push: routerPush }),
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
  routeState.fullPath =
    "/task-management/PJ202609220001/tasks/project-task-1/annotation";
  routeState.name = "project-task-annotation-detail";
  routeState.params = {
    projectId: "PJ202609220001",
    taskId: "project-task-1",
  };
  routeState.meta = {};
  sessionStorage.clear();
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
    await nextTick();

    expect(container.textContent).toContain("医学影像人工标注5·第1批常规任务");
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
    expect(container.textContent).toContain("人工标注");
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
    ).toEqual(["全部", "已提交", "未提交", "待返修", "AI标注"]);
    expect(
      container.querySelector(".annotation-task-sample-search"),
    ).not.toBeNull();
    expect(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="审核记录"]',
      ),
    ).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('button[aria-label="审核记录"]')
      ?.click();
    await nextTick();
    expect(document.body.textContent).toContain("审核记录");
    expect(document.body.textContent).toContain("2 条记录");
    expect(
      [...document.body.querySelectorAll<HTMLElement>(".ant-tag")].map((tag) =>
        tag.textContent?.trim(),
      ),
    ).not.toContain("通过");
    expect(document.body.textContent).toContain("未通过");
    const issueHints = [
      ...document.body.querySelectorAll<HTMLElement>(
        ".annotation-task-quality-issue-hint",
      ),
    ];
    expect(issueHints.length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("样本名称：样本3");
    expect(
      issueHints.some((element) =>
        element.getAttribute("title")?.includes("车牌区域未完整框选"),
      ),
    ).toBe(true);
    const qualityRecordCards = document.body.querySelectorAll(
      ".annotation-task-quality-record",
    );
    expect(qualityRecordCards).toHaveLength(2);
    expect(qualityRecordCards[1]?.textContent).toContain("2026-08-04 16:57:57");
    expect(
      qualityRecordCards[1]?.querySelector(
        ".annotation-task-quality-record-head",
      ),
    ).not.toBeNull();
    expect(
      qualityRecordCards[1]?.querySelector(
        ".annotation-task-quality-record-status",
      ),
    ).not.toBeNull();
    expect(
      qualityRecordCards[1]?.querySelector(
        ".annotation-task-quality-record-foot",
      ),
    ).not.toBeNull();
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

  it("三级页的工作台和提交按钮在 Mock 阶段提示建设中", async () => {
    const container = document.createElement("div");
    const app = createApp(AnnotationTaskDetail);
    app.use(i18n);
    app.component(
      "DmAppTable",
      defineComponent({ setup: () => () => h("div") }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();

    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];
    buttons
      .find((button) => button.textContent?.includes("进入工作台"))
      ?.click();
    buttons.find((button) => button.textContent?.includes("提交"))?.click();
    expect(infoMessage).toHaveBeenCalledWith("建设中");
  });

  it("标注任务点击提交后完成任务并返回项目任务页", async () => {
    const { applyProjectTaskReviewDecision } = await import(
      "@/views/task-management/project-task-mock"
    );
    applyProjectTaskReviewDecision(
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
    await nextTick();

    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("提交"))
      ?.click();
    await nextTick();

    const saved = sessionStorage.getItem("project-task-mocks:PJ202609220001");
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
    await nextTick();

    expect(container.textContent).toContain("医学影像人工标注5·第1批审核任务");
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
    ).toEqual(["全部", "已审核", "未审核", "返修审核"]);
    expect(container.textContent).toContain("已质检");
    expect(container.textContent).toContain("未质检");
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
    await nextTick();

    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("审核通过"))
      ?.click();
    await nextTick();

    expect(
      sessionStorage.getItem("project-task-mocks:PJ202609220001"),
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
    await nextTick();

    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("审核驳回"))
      ?.click();
    await nextTick();

    const saved = sessionStorage.getItem("project-task-mocks:PJ202609220001");
    expect(saved).toContain(
      '"id":"project-task-1","taskName":"医学影像标注任务","type":"annotation","status":"running"',
    );
    expect(saved).toContain(
      '"id":"project-task-2","taskName":"医学影像审核任务","type":"review","status":"running"',
    );
  });
});
