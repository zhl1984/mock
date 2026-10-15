/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick, type PropType } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DmTableColumn } from "@/components/Table/types";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import { applyProjectTaskReviewDecision } from "../project-task-mock";

const infoMessage = vi.hoisted(() => vi.fn());
const confirmModal = vi.hoisted(() => vi.fn());
const routerPush = vi.hoisted(() => vi.fn());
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
    props: { option: { type: Object, required: true } },
    setup() {
      return () => h("div");
    },
  }),
}));

import ProjectTasksPage from "./index.vue";
import ProjectTaskStatistics from "./components/ProjectTaskStatistics.vue";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  infoMessage.mockReset();
  confirmModal.mockReset();
  routerPush.mockReset();
  routeState.fullPath = "/task-management/PJ202609220001/tasks";
  routeState.name = "project-tasks";
  routeState.params.id = "PJ202609220001";
  sessionStorage.clear();
});

describe("project tasks page", () => {
  it("项目管理入口按项目回显类型、审核层级及模型服务关闭状态", async () => {
    routeState.name = "project-management-tasks";
    routeState.params.id = "PJ202609230002";
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    expect(
      [...container.querySelectorAll(".project-task-basic-info dd")].map(
        (node) => node.textContent?.trim(),
      ),
    ).toEqual([
      "城市点云项目",
      "自动驾驶",
      "3D点云",
      "系统处理中",
      "2026-09-01",
      "2026-10-12",
      "城市道路点云标注模版",
      "2",
      "未开启",
      "未开启",
    ]);
  });

  it("未知项目显示缺失值，不混入默认医学影像项目配置", async () => {
    routeState.params.id = "missing-project";
    const container = document.createElement("div");
    const app = createApp(ProjectTasksPage);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    expect(
      [...container.querySelectorAll(".project-task-basic-info dd")].map(
        (node) => node.textContent?.trim(),
      ),
    ).toEqual(Array(10).fill("暂无"));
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
      container.querySelector(".pts-data-section")?.textContent,
    ).not.toContain("%");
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
    await nextTick();

    const basicInfoCard = container.querySelector(".project-task-basic-info");
    const taskListCard = container.querySelector(".project-task-content");
    expect(basicInfoCard).not.toBeNull();
    expect(
      basicInfoCard?.compareDocumentPosition(taskListCard!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(basicInfoCard?.textContent).toContain("基本信息");
    expect(basicInfoCard?.textContent).toContain("名称");
    expect(basicInfoCard?.textContent).toContain("医学影像项目");
    expect(basicInfoCard?.textContent).toContain("项目状态");
    expect(basicInfoCard?.textContent).toContain("进行中");
    expect(
      [...basicInfoCard!.querySelectorAll("dt")].map((node) =>
        node.textContent?.trim(),
      ),
    ).toEqual([
      "名称",
      "场景类型",
      "项目类型",
      "项目状态",
      "开始时间",
      "截止时间",
      "标签模板",
      "质检层级",
      "模型预标注",
      "SALT自主学习",
    ]);
    expect(
      [...basicInfoCard!.querySelectorAll("dd")].map((node) =>
        node.textContent?.trim(),
      ),
    ).toEqual([
      "医学影像项目",
      "医学影像",
      "CT医学影像",
      "进行中",
      "2026-09-01",
      "2026-10-08",
      "医学影像标签模版",
      "1",
      "已开启",
      "已开启",
    ]);
    expect(basicInfoCard?.textContent).not.toContain("标注类型");
    expect(basicInfoCard?.textContent).not.toContain("项目负责人");
    expect(basicInfoCard?.textContent).toContain("截止时间");
    expect(basicInfoCard?.textContent).toContain("2026-10-08");
    expect(basicInfoCard?.textContent).not.toContain("项目描述");
    expect(
      container.querySelector(".project-task-statistics")?.textContent,
    ).toContain("任务总数");
    expect(
      [...container.querySelectorAll("[data-project-statistic] dd")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["240", "760", "320", "180", "640"]);
    expect(container.querySelector(".pts-data-total")?.textContent).toBe(
      "2140",
    );
    expect(
      container
        .querySelector('[data-project-statistic="annotation"]')
        ?.getAttribute("title"),
    ).toContain("760");
    expect(
      container
        .querySelector('[data-project-statistic="annotation"]')
        ?.getAttribute("title"),
    ).not.toContain("760.0");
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
      container.querySelector(".pts-data-section")?.textContent,
    ).not.toContain("%");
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
      onOk: () => void;
    };
    expect(confirmConfig.content).toBe(
      "是否确认领取该任务，领取任务后，该任务无法被其他人领取？",
    );
    confirmConfig.onOk();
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
    applyProjectTaskReviewDecision(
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
