import { useMockFileStorage } from "@/test/mock-file-storage";
/* eslint-disable vue/one-component-per-file */
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  reactive,
  type PropType,
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getProjectDailyProductionMock } from "@/api/project-task-statistics";

import type { DmTableColumn } from "@/components/Table/types";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import { applyProjectTaskReviewDecision } from "../project-task-mock";

const infoMessage = vi.hoisted(() => vi.fn());
const confirmModal = vi.hoisted(() => vi.fn());
const routerPush = vi.hoisted(() => vi.fn());
const chartDispatchAction = vi.hoisted(() => vi.fn());
const routeState = vi.hoisted(() => ({
  fullPath: "/task-management/PJ202609220001/tasks",
  name: "project-tasks",
  params: { id: "PJ202609220001" },
}));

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
    Modal: { ...actual.Modal, confirm: confirmModal },
  };
});

vi.mock("@/components/Table/index.vue", () => ({
  default: defineComponent({
    name: "DmAppTable",
    props: {
      tableTitle: { type: String, default: "" },
      columns: {
        type: Array as PropType<DmTableColumn<Record<string, unknown>>[]>,
        default: () => [],
      },
      dataSource: {
        type: Array as PropType<Array<Record<string, unknown>>>,
        default: () => [],
      },
    },
    setup(props, { slots }) {
      return () =>
        h("section", [
          h("div", { class: "project-task-table-title" }, props.tableTitle),
          h(
            "div",
            { class: "project-task-table-headers" },
            props.columns.map((column) =>
              h(
                "span",
                {
                  "data-column-key": String(column.key),
                  "data-filter-options":
                    column.dmFilter?.options
                      ?.map((option) => option.label)
                      .join(",") ?? "",
                },
                String(column.title),
              ),
            ),
          ),
          h(
            "div",
            { class: "project-task-localized-cells" },
            props.dataSource.flatMap((record) =>
              ["type", "status", "actions"].map((columnKey) =>
                h(
                  "span",
                  { "data-rendered-cell": `${record.id}-${columnKey}` },
                  slots.bodyCell?.({
                    column: props.columns.find(
                      (column) => column.key === columnKey,
                    ),
                    record,
                  }),
                ),
              ),
            ),
          ),
          h("div", {
            class: "project-task-rows",
            "data-row-count": String(props.dataSource.length),
          }),
        ]);
    },
  }),
}));

vi.mock("@/components/Charts/index.vue", () => ({
  default: defineComponent({
    props: {
      option: {
        type: Object as PropType<{
          xAxis?: { data?: string[] };
          series?: Array<{
            name?: string;
            data?: Array<number | string | number[]>;
          }>;
          dataZoom?: Array<{ startValue?: number; endValue?: number }>;
        }>,
        required: true,
      },
      showEmpty: Boolean,
    },
    setup(props, { expose }) {
      let start: number | undefined;
      const instance = {
        getOption: () => ({
          dataZoom: [
            { startValue: start ?? props.option.dataZoom?.[0]?.startValue },
          ],
        }),
        dispatchAction: (action: { startValue: number; endValue: number }) => {
          start = action.startValue;
          chartDispatchAction(action);
        },
      };
      expose({ getInstance: () => instance });
      return () =>
        h("div", {
          "data-chart-dates": JSON.stringify(props.option.xAxis?.data ?? []),
          "data-chart-values": JSON.stringify(
            props.option.series?.[0]?.data ?? [],
          ),
          "data-chart-series": JSON.stringify(props.option.series ?? []),
          "data-chart-window": JSON.stringify(props.option.dataZoom ?? []),
          "data-chart-empty": String(props.showEmpty),
        });
    },
  }),
}));

import ProjectTasksPage from "./index.vue";
import ProjectTaskStatistics from "./components/ProjectTaskStatistics.vue";
import ProjectDailyProduction from "./components/ProjectDailyProduction.vue";

const mountedApps: Array<() => void> = [];

useMockFileStorage();

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  infoMessage.mockReset();
  confirmModal.mockReset();
  routerPush.mockReset();
  chartDispatchAction.mockReset();
  routeState.fullPath = "/task-management/PJ202609220001/tasks";
  routeState.name = "project-tasks";
  routeState.params.id = "PJ202609220001";
  sessionStorage.clear();
});

describe("project tasks page", () => {
  it("项目管理入口移除项目信息并显示日生产量", async () => {
    routeState.name = "project-management-tasks";
    routeState.params.id = "PJ202609230002";
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(container.querySelector(".project-task-overview")).toBeNull();
    expect(
      container.querySelector(".project-daily-production")?.textContent,
    ).toContain("日生产量");
  });

  it("点云项目查看使用独立任务编号和当前项目上下文", async () => {
    routeState.name = "project-management-tasks";
    routeState.params.id = "PJ202609230002";
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(
        container.querySelector(
          '[data-rendered-cell="point-cloud-task-3-actions"]',
        ),
      ).not.toBeNull(),
    );
    container
      .querySelector<HTMLButtonElement>(
        '[data-rendered-cell="point-cloud-task-3-actions"] button',
      )
      ?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-management-task-annotation-detail",
      params: { projectId: "PJ202609230002", taskId: "point-cloud-task-3" },
    });
  });

  it("日生产量提供近30天单系列并默认显示末七天，切换项目后刷新", async () => {
    const container = document.createElement("div");
    const props = reactive({
      projectCode: "PJ202609230001",
    });
    const app = createApp({ render: () => h(ProjectDailyProduction, props) });
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    const chart = container.querySelector("[data-chart-dates]")!;
    const series = JSON.parse(
      chart.getAttribute("data-chart-series")!,
    ) as Array<{
      name: string;
      data: number[];
    }>;
    expect(series.map((item) => item.name)).toEqual(["日生产量"]);
    expect(series[0]?.data).toEqual(
      getProjectDailyProductionMock(props.projectCode).map(
        (row) => row.samples,
      ),
    );
    expect(JSON.parse(chart.getAttribute("data-chart-dates")!)).toEqual(
      getProjectDailyProductionMock(props.projectCode).map((row) => row.date),
    );
    const values = series.flatMap((item) => item.data);
    expect(values).toHaveLength(30);
    expect(JSON.parse(chart.getAttribute("data-chart-window")!)).toEqual([
      expect.objectContaining({ startValue: 23, endValue: 29 }),
    ]);
    expect(values.every((value) => Number.isInteger(value) && value > 0)).toBe(
      true,
    );
    expect(container.querySelector('[role="radiogroup"]')).toBeNull();
    props.projectCode = "PJ202609230002";
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(JSON.parse(chart.getAttribute("data-chart-series")!)).not.toEqual(
      series,
    );
    props.projectCode = "";
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(chart.getAttribute("data-chart-empty")).toBe("true");
    expect(JSON.parse(chart.getAttribute("data-chart-dates")!)).toEqual([]);
  });

  it("日生产量横纵滚轮每次只移动一天，固定七天窗口且不超出边界", () => {
    const container = document.createElement("div");
    const app = createApp(ProjectDailyProduction, {
      projectCode: "PJ202609230001",
    });
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    const canvas = container.querySelector(".pdp-canvas")!;
    const wheel = (deltaX: number, deltaY = 0) =>
      canvas.dispatchEvent(
        new WheelEvent("wheel", {
          deltaX,
          deltaY,
          bubbles: true,
          cancelable: true,
        }),
      );
    const lastRange = () =>
      chartDispatchAction.mock.lastCall?.[0] as {
        startValue: number;
        endValue: number;
      };
    wheel(-2);
    expect(lastRange()).toMatchObject({ startValue: 22, endValue: 28 });
    wheel(0, -120);
    expect(lastRange()).toMatchObject({ startValue: 21, endValue: 27 });
    wheel(-99999);
    expect(lastRange()).toMatchObject({ startValue: 20, endValue: 26 });
    // 再大的滚动幅度仍只移动一天，重复滚动也不能超出30天范围。
    for (let index = 0; index < 30; index++) wheel(-120);
    expect(lastRange()).toMatchObject({ startValue: 0, endValue: 6 });
    for (let index = 0; index < 30; index++) wheel(120);
    expect(lastRange()).toMatchObject({ startValue: 23, endValue: 29 });
  });

  it("无项目编号时日生产量展示空态", () => {
    const container = document.createElement("div");
    const app = createApp(ProjectDailyProduction, { projectCode: "" });
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    expect(container.querySelector('[data-chart-empty="true"]')).not.toBeNull();
  });

  it("空统计保留全部状态并显示零数量和零占比", () => {
    const container = document.createElement("div");
    const emptyProps = {
      rows: [],
      data: { pending: 0, annotation: 0, review: 0, rework: 0, completed: 0 },
    };
    const app = createApp(ProjectTaskStatistics, emptyProps);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());

    expect(container.querySelector(".pts-center strong")?.textContent).toBe(
      "0",
    );
    expect(
      [...container.querySelectorAll(".pts-status-row b")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0", "0", "0"]);
    expect(
      [...container.querySelectorAll(".pts-status-row em")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0.0%", "0.0%", "0.0%"]);
    expect(
      [...container.querySelectorAll("[data-project-statistic] dd")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0", "0", "0", "0", "0"]);
    expect(
      [...container.querySelectorAll(".pts-data-percentages span")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0.0%", "0.0%"]);
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuenow"),
    ).toBe("0");
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuetext"),
    ).toBe("0 / 0");
  });

  it("未完成为三阶段之和，返修归入标注且数量变化保留两段进度", async () => {
    const data = reactive({
      pending: 240,
      annotation: 760,
      review: 320,
      rework: 180,
      completed: 640,
    });
    const container = document.createElement("div");
    const app = createApp({
      render: () => h(ProjectTaskStatistics, { rows: [], data }),
    });
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    const value = (key: string) =>
      Number(
        container.querySelector(`[data-project-statistic="${key}"] dd`)
          ?.textContent,
      );
    expect(value("annotation")).toBe(940);
    expect(value("incomplete")).toBe(
      value("pending") + value("annotation") + value("review"),
    );
    expect(container.querySelectorAll('[role="progressbar"] i')).toHaveLength(
      2,
    );
    data.rework = 280;
    data.review = 420;
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(value("annotation")).toBe(1040);
    expect(value("incomplete")).toBe(1700);
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuetext"),
    ).toBe("640 / 2340");
    expect(data.annotation).toBe(760);
    expect(data.rework).toBe(280);
  });

  it("完成构成随数据变化，并正确展示全未完成和全完成", async () => {
    const data = reactive({
      pending: 200,
      annotation: 0,
      review: 0,
      rework: 0,
      completed: 0,
    });
    const container = document.createElement("div");
    const app = createApp({
      render: () => h(ProjectTaskStatistics, { rows: [], data }),
    });
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    expect(
      [...container.querySelectorAll(".pts-data-percentages span")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0.0%", "100.0%"]);
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuetext"),
    ).toBe("0 / 200");

    data.pending = 0;
    data.completed = 200;
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(
      [...container.querySelectorAll("[data-project-statistic] dd")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["200", "0", "0", "0", "0"]);
    expect(
      [...container.querySelectorAll(".pts-data-percentages span")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["100.0%", "0.0%"]);
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuenow"),
    ).toBe("100");
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuetext"),
    ).toBe("200 / 200");
  });

  it("展示项目任务字段并按类型和状态控制操作", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n);
    app.component(
      "AButton",
      defineComponent({
        props: { disabled: Boolean },
        emits: ["click"],
        setup(props, { emit, slots }) {
          return () =>
            h(
              "button",
              {
                type: "button",
                disabled: props.disabled,
                onClick: () => emit("click"),
              },
              slots.default?.(),
            );
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();

    expect(container.querySelector(".project-task-overview")).toBeNull();
    expect(container.querySelector(".project-task-basic-info")).toBeNull();
    expect(
      container.querySelector(".project-daily-production")?.textContent,
    ).toContain("日生产量");
    expect(
      container.querySelector(".project-task-statistics")?.textContent,
    ).toContain("任务总数");
    expect(
      [...container.querySelectorAll("[data-project-statistic] dd")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["640", "240", "940", "320", "1500"]);
    expect(
      [...container.querySelectorAll("[data-project-statistic] dt")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["已完成", "待开始", "标注中", "质检中", "未完成"]);
    expect(
      container
        .querySelector('[role="progressbar"]')
        ?.getAttribute("aria-valuetext"),
    ).toBe("640 / 2140");
    expect(
      container
        .querySelector('[data-project-statistic="incomplete"]')
        ?.getAttribute("title"),
    ).toContain("1500");
    expect(
      container
        .querySelector('[data-project-statistic="incomplete"]')
        ?.getAttribute("title"),
    ).not.toContain("1500.0");
    expect(
      container.querySelector('.pts-legend [aria-label="待开始: 2"]'),
    ).not.toBeNull();
    expect(
      [...container.querySelectorAll(".pts-status-row b")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["2", "2", "2"]);
    expect(
      [...container.querySelectorAll(".pts-status-row em")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["33.3%", "33.3%", "33.3%"]);
    expect(
      [...container.querySelectorAll(".pts-data-percentages span")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["29.9%", "70.1%"]);
    expect(
      container.querySelector(".project-task-table-title")?.textContent,
    ).toBe("任务列表");
    expect(
      [...container.querySelectorAll<HTMLElement>("[data-column-key]")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["任务名称", "类型", "状态", "样本总数", "已提交", "操作"]);
    expect(
      container
        .querySelector('[data-column-key="type"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("标注,审核");
    expect(
      container
        .querySelector('[data-column-key="status"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("待开始,进行中,已完成");
    expect(
      container
        .querySelector(".project-task-rows")
        ?.getAttribute("data-row-count"),
    ).toBe("6");

    expect(
      [
        ...container.querySelectorAll<HTMLElement>(
          '[data-rendered-cell$="-status"]',
        ),
      ].map((element) => element.textContent),
    ).toEqual(["已完成", "进行中", "进行中", "待开始", "待开始", "已完成"]);

    const actions = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];
    expect(actions.map((button) => button.textContent?.trim())).toEqual([
      "标注",
      "审核",
      "标注",
      "待领取",
      "待领取",
      "审核",
    ]);
    expect(actions[0]?.disabled).toBe(true);
    expect(actions[1]?.disabled).toBe(false);
    expect(actions[2]?.disabled).toBe(false);
    expect(actions[3]?.disabled).toBe(false);
    expect(actions[4]?.disabled).toBe(false);
    expect(actions[5]?.disabled).toBe(true);
    actions[1]?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-task-review-detail",
      params: {
        projectId: "PJ202609220001",
        taskId: "project-task-2",
      },
    });

    actions[3]?.click();
    expect(confirmModal).toHaveBeenCalledTimes(1);
    const confirmConfig = confirmModal.mock.calls[0]?.[0] as {
      content: string;
      onOk: () => Promise<void>;
    };
    expect(confirmConfig.content).toBe(
      "是否确认领取该任务，领取任务后，该任务无法被其他人领取？",
    );
    await confirmConfig.onOk();
    await nextTick();
    expect(
      container.querySelector('.pts-legend [aria-label="待开始: 1"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('.pts-legend [aria-label="进行中: 3"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-rendered-cell="project-task-4-status"]')
        ?.textContent,
    ).toBe("进行中");
    expect(
      container.querySelector(
        '[data-rendered-cell="project-task-4-actions"] button',
      )?.textContent,
    ).toBe("审核");
  });

  it("审核驳回后恢复的标注任务可进入三级标注任务详情页", async () => {
    await applyProjectTaskReviewDecision(
      "PJ202609220001",
      "project-task-2",
      "reject",
    );
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n);
    app.component(
      "AButton",
      defineComponent({
        props: { disabled: Boolean },
        emits: ["click"],
        setup(props, { emit, slots }) {
          return () =>
            h(
              "button",
              {
                type: "button",
                disabled: props.disabled,
                onClick: () => emit("click"),
              },
              slots.default?.(),
            );
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();

    const annotationButton = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "标注");
    annotationButton?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-task-annotation-detail",
      params: {
        projectId: "PJ202609220001",
        taskId: "project-task-1",
      },
    });
  });

  it("从项目管理入口为标注任务显示重新指派，操作员入口不显示", async () => {
    routeState.fullPath = "/project-management/PJ202609210001/tasks";
    routeState.name = "project-management-tasks";
    routeState.params.id = "PJ202609210001";
    const managerContainer = document.createElement("div");
    const managerApp = createApp(ProjectTasksPage);
    managerApp.use(i18n);
    managerApp.component(
      "AButton",
      defineComponent({
        props: { disabled: Boolean },
        emits: ["click"],
        setup(props, { emit, slots }) {
          return () =>
            h(
              "button",
              {
                type: "button",
                disabled: props.disabled,
                onClick: () => emit("click"),
              },
              slots.default?.(),
            );
        },
      }),
    );
    managerApp.mount(managerContainer);
    mountedApps.push(() => managerApp.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();

    expect(
      [...managerContainer.querySelectorAll("button")].map((button) =>
        button.textContent?.trim(),
      ),
    ).toContain("重新指派");
    expect(i18n.global.t("projectManagement.detail.reassign.subtitle")).toBe(
      "项目标注员成员",
    );
    expect(
      [
        ...managerContainer.querySelectorAll<HTMLElement>(
          '[data-rendered-cell$="-actions"]',
        ),
      ].map((cell) => cell.textContent?.replace(/\s+/g, "").trim()),
    ).toEqual([
      "查看重新指派",
      "查看重新指派",
      "查看重新指派",
      "查看重新指派",
      "查看重新指派",
      "查看重新指派",
    ]);
    expect(
      managerContainer.querySelector<HTMLButtonElement>(
        '[data-rendered-cell="project-task-1-actions"] button:nth-child(2)',
      )?.disabled,
    ).toBe(true);
    expect(
      managerContainer.querySelector<HTMLButtonElement>(
        '[data-rendered-cell="project-task-1-actions"] button:first-child',
      )?.disabled,
    ).toBe(false);
    expect(
      managerContainer.querySelector<HTMLButtonElement>(
        '[data-rendered-cell="project-task-2-actions"] button:nth-child(2)',
      )?.disabled,
    ).toBe(false);

    routeState.fullPath = "/task-management/PJ202609220001/tasks";
    routeState.name = "project-tasks";
    routeState.params.id = "PJ202609220001";
    const operatorContainer = document.createElement("div");
    const operatorApp = createApp(ProjectTasksPage);
    operatorApp.use(i18n);
    operatorApp.mount(operatorContainer);
    mountedApps.push(() => operatorApp.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();
    expect(operatorContainer.textContent).not.toContain("重新指派");
  });

  it("固定生成任务管理到项目任务的完整面包屑", async () => {
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(
        callback(
          [
            {
              path: "/task-management/PJ202609220001/tasks",
              title: "项目任务",
            },
          ],
          { fullPath: "/task-management/PJ202609220001/tasks" },
        ),
      );
    });
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();

    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/task-management", title: "任务管理" },
      {
        path: "/task-management/PJ202609220001/tasks",
        title: "项目任务",
      },
    ]);
  });

  it("从项目管理入口固定生成项目管理到项目任务的完整面包屑", async () => {
    routeState.fullPath = "/project-management/PJ202609210001/tasks";
    routeState.name = "project-management-tasks";
    routeState.params.id = "PJ202609210001";
    const breadcrumbResult = vi.fn();
    const setLayoutPath = vi.fn((callback) => {
      breadcrumbResult(
        callback(
          [
            {
              path: "/project-management/PJ202609210001/tasks",
              title: "项目任务",
            },
          ],
          { fullPath: routeState.fullPath },
        ),
      );
    });
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await new Promise((resolve) => setTimeout(resolve, 25));
    await nextTick();

    expect(breadcrumbResult).toHaveBeenCalledWith([
      { path: "/project-management", title: "项目管理" },
      {
        path: "/project-management/PJ202609210001/tasks",
        title: "项目任务",
      },
    ]);
  });
});
