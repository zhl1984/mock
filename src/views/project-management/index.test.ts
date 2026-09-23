/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia } from "pinia";
import { i18n } from "@/locales";
import ProjectManagement from "./index.vue";

const {
  clipboardWriteText,
  confirmModal,
  deleteProjectApi,
  errorMessage,
  getProjectListApi,
  getProjectStatisticsApi,
  infoMessage,
  routerPush,
  successMessage,
} = vi.hoisted(() => ({
  clipboardWriteText: vi.fn().mockResolvedValue(undefined),
  confirmModal: vi.fn(),
  deleteProjectApi: vi.fn(),
  errorMessage: vi.fn(),
  getProjectListApi: vi.fn(),
  getProjectSampleStatisticsApi: vi.fn(),
  getProjectStatisticsApi: vi.fn(),
  infoMessage: vi.fn(),
  routerPush: vi.fn(),
  successMessage: vi.fn(),
}));
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return { ...actual, useRouter: () => ({ push: routerPush }) };
});
vi.mock("@/api/project", () => ({
  deleteProjectApi,
  getProjectListApi,
  getProjectSampleStatisticsApi,
  getProjectStatisticsApi,
}));
vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return {
    ...actual,
    message: {
      ...actual.message,
      error: errorMessage,
      info: infoMessage,
      success: successMessage,
    },
    Modal: { ...actual.Modal, confirm: confirmModal },
  };
});
vi.mock("@/api/development-config", () => ({
  getAnnotationTypePageApi: vi.fn().mockResolvedValue({ list: [] }),
}));
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: {
        columns: { type: Array, default: () => [] },
        dataSource: { type: Array, default: () => [] },
      },
      emits: ["filter"],
      setup(props, { emit, slots }) {
        return () =>
          h("div", [
            h("div", { class: "table-tools" }, slots.titleTool?.()),
            h("button", {
              class: "paginate",
              onClick: () =>
                emit("filter", {
                  filters: {},
                  sorter: {},
                  pagination: { current: 2, pageSize: 20 },
                }),
            }),
            h(
              "output",
              { class: "project-codes" },
              (props.dataSource as Array<{ projectCode: string }>)
                .map((item) => item.projectCode)
                .join(","),
            ),
            ...(
              props.dataSource as Array<{
                projectCode: string;
                projectName: string;
              }>
            ).flatMap((record) =>
              (props.columns as Array<{ key: string }>).flatMap((column) =>
                h(
                  "div",
                  { class: `cell-${column.key}` },
                  slots.bodyCell?.({ column, record }) ??
                    String(
                      record[column.key as "projectCode" | "projectName"] ?? "",
                    ),
                ),
              ),
            ),
          ]);
      },
    }),
  };
});
vi.mock("./components/ProjectDailyWorkloadChart.vue", () => {
  return { default: { template: "<div />" } };
});

const mountedApps: Array<() => void> = [];
describe("ProjectManagement", () => {
  beforeEach(() => {
    confirmModal.mockReset();
    clipboardWriteText.mockReset();
    clipboardWriteText.mockResolvedValue(undefined);
    deleteProjectApi.mockReset();
    errorMessage.mockReset();
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 0,
      list: [],
    });
    getProjectStatisticsApi.mockResolvedValue({
      total: 0,
      PROCESSING: 0,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
    });
    infoMessage.mockReset();
    routerPush.mockReset();
    successMessage.mockReset();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: clipboardWriteText },
    });
  });
  afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

  it("loads statistics once while pagination only refreshes the project list", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.use(createPinia());
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectSampleStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(1);

    container.querySelector<HTMLButtonElement>(".paginate")?.click();
    await nextTick();
    await Promise.resolve();
    expect(getProjectStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectSampleStatisticsApi).toHaveBeenCalledTimes(1);
    expect(getProjectListApi).toHaveBeenCalledTimes(2);
    expect(getProjectListApi).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: 20,
    });
  });

  it("deletes a project locally in development without calling the API", async () => {
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 1,
      list: [
        {
          projectId: 1,
          projectCode: "PJ202609210001",
          projectName: "待删除项目",
          projectDesc: null,
          annotationTypeId: 1,
          deadline: "2026-09-30",
          dataCount: 0,
          batchSize: 1,
          projectStatus: "PROCESSING",
          iterationEnabled: false,
        },
      ],
    });
    getProjectStatisticsApi.mockResolvedValue({
      total: 1,
      PROCESSING: 1,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
    });

    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    const actionButtons = container.querySelectorAll<HTMLButtonElement>(
      ".table-actions button",
    );
    actionButtons[actionButtons.length - 1]?.click();
    const onOk = confirmModal.mock.calls[0]?.[0]?.onOk;
    expect(onOk).toBeTypeOf("function");
    await onOk();
    await nextTick();

    expect(deleteProjectApi).not.toHaveBeenCalled();
    expect(container.querySelector(".project-codes")?.textContent).toBe("");
  });

  it("copies the project name and project ID from their list cells", async () => {
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 1,
      list: [
        {
          projectId: 1,
          projectCode: "PJ202609210001",
          projectName: "医学影像项目",
          projectDesc: null,
          annotationTypeId: 1,
          deadline: "2026-09-30",
          dataCount: 0,
          batchSize: 1,
          projectStatus: "PROCESSING",
          iterationEnabled: false,
        },
      ],
    });

    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.component(
      "DmInput",
      defineComponent({
        props: { value: { type: String, default: "" } },
        emits: ["update:value", "pressEnter"],
        setup(props, { emit }) {
          return () =>
            h("input", {
              value: props.value,
              onInput: (event: Event) =>
                emit("update:value", (event.target as HTMLInputElement).value),
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Enter") emit("pressEnter");
              },
            });
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    const copyButtons = container.querySelectorAll<HTMLButtonElement>(
      ".project-copy-button",
    );
    expect(copyButtons).toHaveLength(2);
    copyButtons[0]?.click();
    await Promise.resolve();
    expect(clipboardWriteText).toHaveBeenCalledWith("医学影像项目");
    expect(successMessage).toHaveBeenCalledTimes(1);

    copyButtons[1]?.click();
    await Promise.resolve();
    expect(clipboardWriteText).toHaveBeenLastCalledWith("PJ202609210001");
    expect(successMessage).toHaveBeenCalledTimes(2);
  });

  it("提供详情、任务和删除操作，任务操作进入对应项目任务页", async () => {
    getProjectListApi.mockResolvedValue({
      pageNo: 1,
      pageSize: 10,
      total: 1,
      list: [
        {
          projectId: 1,
          projectCode: "PJ202609210001",
          projectName: "医学影像项目",
          projectDesc: null,
          annotationTypeId: 1,
          deadline: "2026-09-30",
          dataCount: 0,
          batchSize: 1,
          projectStatus: "PROCESSING",
          iterationEnabled: false,
        },
      ],
    });

    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await nextTick();

    const actionButtons = [
      ...container.querySelectorAll<HTMLButtonElement>(".table-actions button"),
    ];
    expect(actionButtons.map((button) => button.textContent?.trim())).toEqual([
      "详情",
      "任务",
      "删除",
    ]);

    actionButtons[0]?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-detail",
      params: { id: "PJ202609210001" },
    });

    actionButtons[1]?.click();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "project-management-tasks",
      params: { id: "PJ202609210001" },
    });
  });

  it("uses the same search keyword for project name and project ID", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.component(
      "DmInput",
      defineComponent({
        props: { value: { type: String, default: "" } },
        emits: ["update:value", "pressEnter"],
        setup(props, { emit }) {
          return () =>
            h("input", {
              class: "search-input",
              value: props.value,
              onInput: (event: Event) =>
                emit("update:value", (event.target as HTMLInputElement).value),
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === "Enter") emit("pressEnter");
              },
            });
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();

    const input = container.querySelector<HTMLInputElement>(".search-input");
    expect(input).not.toBeNull();
    if (!input) return;
    input.value = "PJ202609210001";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }),
    );
    await nextTick();
    await Promise.resolve();

    expect(getProjectListApi).toHaveBeenLastCalledWith({
      keyword: "PJ202609210001",
      pageNo: 1,
      pageSize: 10,
    });
  });
});
