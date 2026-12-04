import { useMockFileStorage } from "@/test/mock-file-storage";
/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  routerResolve,
  successMessage,
} = vi.hoisted(() => ({
  clipboardWriteText: vi.fn().mockResolvedValue(undefined),
  confirmModal: vi.fn(),
  deleteProjectApi: vi.fn(),
  errorMessage: vi.fn(),
  getProjectListApi: vi.fn(),
  getProjectStatisticsApi: vi.fn(),
  infoMessage: vi.fn(),
  routerPush: vi.fn(),
  routerResolve: vi.fn(() => ({ href: "/resolved-workbench" })),
  successMessage: vi.fn(),
}));
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRouter: () => ({ push: routerPush, resolve: routerResolve }),
  };
});
vi.mock("@/api/project", () => ({
  deleteProjectApi,
  getProjectListApi,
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

useMockFileStorage();
const mountedApps: Array<() => void> = [];
describe("ProjectManagement", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    confirmModal.mockReset();
    clipboardWriteText.mockReset();
    clipboardWriteText.mockResolvedValue(undefined);
    deleteProjectApi.mockReset();
    errorMessage.mockReset();
    getProjectListApi.mockReset();
    getProjectStatisticsApi.mockReset();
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
    routerResolve.mockClear();
    successMessage.mockReset();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: clipboardWriteText },
    });
  });
  afterEach(() => {
    mountedApps.splice(0).forEach((unmount) => unmount());
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("医疗项目详情进入任务列表，其他项目详情保留原路由", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const container = document.createElement("div");
    const app = createApp(ProjectManagement).use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJ202610210001",
      ),
    );
    const codes = container
      .querySelector(".project-codes")!
      .textContent!.split(",");
    const actions = container.querySelectorAll(".cell-actions");
    const medicalActions = actions[codes.indexOf("PJ202610210001")]!;
    const medicalDetail = [...medicalActions.querySelectorAll("button")].find(
      (button) => button.textContent?.includes("详情"),
    );
    expect(medicalDetail).toBeDefined();
    medicalDetail!.click();
    expect(infoMessage).not.toHaveBeenCalled();
    expect(routerResolve).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-management-tasks",
      params: { id: "PJ202610210001" },
    });

    // 道路项目“详情”仍打开任务列表，不受医疗入口变更影响。
    const roadActions = actions[codes.indexOf("PJ202609230001")]!;
    [...roadActions.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("详情"))!
      .click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-management-tasks",
      params: { id: "PJ202609230001" },
    });
    expect(open).not.toHaveBeenCalled();

    // 医疗项目“编辑”仍可访问原有项目配置。
    [...medicalActions.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("编辑"))!
      .click();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "project-detail",
      params: { id: "PJ202610210001" },
    });
  });

  it("loads statistics once while pagination only refreshes the project list", async () => {
    vi.stubEnv("DEV", false);
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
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

  it("开发环境直接展示本地项目 Mock 且不调用查询接口", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    expect(getProjectListApi).not.toHaveBeenCalled();
    expect(getProjectStatisticsApi).not.toHaveBeenCalled();

    expect(container.querySelector(".project-codes")?.textContent).toContain(
      "PJ202609230001",
    );
    expect(container.textContent).toContain("道路2D项目");
    expect(
      container.querySelector(".project-codes")?.textContent?.split(","),
    ).toHaveLength(10);
    expect(container.textContent).toContain("医学影像项目");
    expect(container.textContent).toContain("城市点云项目");
    expect(container.textContent).toContain("车道线标注项目");
    expect(container.textContent).toContain("客服文本项目");
    expect(container.textContent).toContain("大模型评测项目");
    expect(container.textContent).toContain("视频分析项目");
    expect(container.textContent).toContain("图片采集项目");
    expect(container.textContent).toContain("智能问答项目");
    expect(container.textContent).toContain("图像");
    expect(container.textContent).toContain("点云");
    expect(container.textContent).toContain("文本");
    expect(container.textContent).toContain("大模型");
    expect(container.textContent).toContain("音视频");
    expect(container.textContent).toContain("数据采集");
    expect(container.textContent).toContain("系统处理中");
    expect(container.textContent).toContain("进行中");
    expect(container.textContent).toContain("已完成");
    expect(container.textContent).toContain("异常");
  });

  it("开发环境统计卡片始终基于本地项目 Mock 数据", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    expect(
      container.querySelector(".project-codes")?.textContent?.split(","),
    ).toHaveLength(10);
    expect(container.textContent).toContain("全部项目10");
    expect(container.textContent).toContain("系统处理中2");
    expect(container.textContent).toContain("进行中5");
    expect(container.textContent).toContain("已完成2");
    expect(container.textContent).toContain("异常1");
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
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    const actionButtons = container.querySelectorAll<HTMLButtonElement>(
      ".table-actions button",
    );
    [...actionButtons]
      .find((button) => button.textContent?.trim() === "删除")
      ?.click();
    const onOk = confirmModal.mock.calls[0]?.[0]?.onOk;
    expect(onOk).toBeTypeOf("function");
    await onOk();
    await nextTick();

    expect(deleteProjectApi).not.toHaveBeenCalled();
    expect(
      container.querySelector(".project-codes")?.textContent?.split(","),
    ).toHaveLength(9);
  });

  it("copies the project name and project ID from their list cells", async () => {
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
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    const copyButtons = container.querySelectorAll<HTMLButtonElement>(
      ".project-copy-button",
    );
    expect(copyButtons).toHaveLength(20);
    copyButtons[4]?.click();
    await Promise.resolve();
    expect(clipboardWriteText).toHaveBeenCalledWith("道路2D项目");
    expect(successMessage).toHaveBeenCalledTimes(1);

    copyButtons[5]?.click();
    await Promise.resolve();
    expect(clipboardWriteText).toHaveBeenLastCalledWith("PJ202609230001");
    expect(successMessage).toHaveBeenCalledTimes(2);
  });

  it("编辑与详情按钮更名后保留原有项目配置和任务页跳转", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    const codes = container
      .querySelector(".project-codes")!
      .textContent!.split(",");
    const roadActions =
      container.querySelectorAll(".cell-actions")[
        codes.indexOf("PJ202609230001")
      ]!;
    const roadButtons = [
      ...roadActions.querySelectorAll<HTMLButtonElement>("button"),
    ];
    expect(
      roadButtons.slice(0, 3).map((button) => button.textContent?.trim()),
    ).toEqual(["编辑", "详情", "记录"]);

    roadButtons[0]?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-detail",
      params: { id: "PJ202609230001" },
    });

    roadButtons[1]?.click();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "project-management-tasks",
      params: { id: "PJ202609230001" },
    });
  });

  it("具身 Mock 项目操作列展示导出文字按钮并导出标准 JSON 文件", async () => {
    const createObjectUrl = vi.fn(() => "blob:mock-export");
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectUrl,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectUrl,
    });
    const linkClick = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9012",
      ),
    );
    await nextTick();

    const codes = container
      .querySelector(".project-codes")!
      .textContent!.split(",");
    const openActions =
      container.querySelectorAll(".cell-actions")[
        codes.indexOf("PJLOCAL9012")
      ]!;
    const exportBtn = [
      ...openActions.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "导出");
    expect(exportBtn).toBeDefined();

    exportBtn!.click();
    await vi.waitFor(() => expect(linkClick).toHaveBeenCalledTimes(1));
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:mock-export");
    expect(successMessage).toHaveBeenCalledWith(
      "已导出项目标准标注 PJLOCAL9012.annotations.standard.json",
    );
  });

  it("SALT 开启的项目显示学习记录入口", async () => {
    const container = document.createElement("div");
    const app = createApp(ProjectManagement);
    app.use(i18n);
    app.mount(container);
    mountedApps.push(() => app.unmount());
    await nextTick();
    await Promise.resolve();
    await vi.waitFor(() =>
      expect(container.querySelector(".project-codes")?.textContent).toContain(
        "PJLOCAL9008",
      ),
    );
    await nextTick();

    const recordButton = [
      ...container.querySelectorAll<HTMLButtonElement>(".table-actions button"),
    ].find((button) => button.textContent?.trim() === "记录");
    expect(recordButton).toBeDefined();
    recordButton?.click();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "project-salt-records",
      params: { id: "PJ202609230001" },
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

    expect(getProjectListApi).not.toHaveBeenCalled();
    expect(container.querySelector(".project-codes")?.textContent).toBe("");
  });
});
