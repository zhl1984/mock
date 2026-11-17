import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import { i18n } from "@/locales";
import type { ResourceModule } from "@/api/scenario-workbench/types";
import ResourcePage from "./ResourcePage.vue";
import ScenarioList from "../../index.vue";
import AppTable from "@/components/Table/index.vue";

useMockFileStorage();
vi.mock("vue-router", () => ({
  useRoute: () => ({ query: {}, fullPath: "/scenario-config/1/projects" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
let cleanup = () => {};
beforeEach(() => {
  // jsdom不支持伪元素测量；真实表格与抽屉仍运行，仅让测量使用普通元素样式。
  const getStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) =>
    getStyle(element),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 使用真实公共表格检查可见列及名称跳转，不对模板源码或CSS做断言。 */
async function mountPage(module: ResourceModule | "sceneList") {
  const container = document.createElement("div");
  document.body.append(container);
  const app =
    module === "sceneList"
      ? createApp(ScenarioList)
      : createApp(ResourcePage, { module, sceneId: 1, seeded: true });
  app.component("DmAppTable", AppTable);
  app.use(Antd).use(i18n).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() =>
    expect(
      container.querySelector(
        module === "sceneList"
          ? ".scp-name"
          : ["assets", "models", "workflows"].includes(module)
            ? ".wrc-card"
            : ".wrp-name-link",
      ),
    ).not.toBeNull(),
  );
  return container;
}

describe("场景项目与任务列表精简", () => {
  it("场景列表移除生成模型，保留其他统计和操作", async () => {
    const container = await mountPage("sceneList");
    const headings = [...container.querySelectorAll("th")].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(headings).toEqual([
      "场景名称",
      "数据资产",
      "场景项目",
      "生成任务",
      "描述",
      "操作",
    ]);
    expect(container.textContent).toContain("自动驾驶");
  });

  it.each(["projects", "tasks"] as const)(
    "%s概览不显示辅助文案，保留五项数值",
    async (module) => {
      const container = await mountPage(module);
      expect(
        container.querySelectorAll(".workbench-metric-grid small"),
      ).toHaveLength(0);
      expect(
        container.querySelectorAll(".workbench-metric-grid .ant-statistic"),
      ).toHaveLength(5);
    },
  );

  it("任务类型统一审核且筛选和详情使用新字段名", async () => {
    const container = await mountPage("tasks");
    const headings = [...container.querySelectorAll("th")].map((cell) =>
      cell.textContent?.trim(),
    );
    expect(headings).toContain("操作员");
    expect(headings).toContain("样本数");
    const rows = [
      ...container.querySelectorAll(".ant-table-body tbody tr.ant-table-row"),
    ];
    expect(
      rows.map((row) => row.querySelectorAll("td")[1]?.textContent),
    ).toEqual(["标注", "审核", "审核", "审核", "审核"]);
    const filter = [...container.querySelectorAll("th")]
      .find((cell) => cell.textContent?.trim() === "类型")!
      .querySelector<HTMLElement>(".ant-table-filter-trigger")!;
    filter.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(".ant-checkbox-wrapper")?.textContent,
      ).toBeTruthy(),
    );
    const option = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-checkbox-wrapper"),
    ].find((item) => item.textContent === "审核")!;
    expect(option).toBeDefined();
    option.querySelector<HTMLInputElement>("input")!.click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".wrp-name-link")).toHaveLength(4),
    );
    container.querySelector<HTMLButtonElement>(".wrp-name-link")!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
        "操作员",
      ),
    );
    expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
      "样本数",
    );
  });
  it("任务的标注、质检、返工统一展示进行中，原始类别在筛选中可区分", async () => {
    const container = await mountPage("tasks");
    const tags = [
      ...container.querySelectorAll(".ant-table-body .ant-tag"),
    ].map((tag) => tag.textContent);
    expect(tags).toEqual(["进行中", "进行中", "进行中", "已完成", "待开始"]);
    expect(
      container.querySelectorAll(".ant-table-body .ant-tag-processing"),
    ).toHaveLength(3);
    const link = container.querySelector<HTMLButtonElement>(".wrp-name-link")!;
    link.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer")).not.toBeNull(),
    );
    const status = [
      ...document.body.querySelectorAll(".ant-descriptions-row"),
    ].find(
      (row) =>
        row.querySelector(".ant-descriptions-item-label")?.textContent ===
        "状态",
    );
    expect(
      status?.querySelector(".ant-descriptions-item-content")?.textContent,
    ).toBe("进行中");
    const filter = [...container.querySelectorAll("th")]
      .find((cell) => cell.textContent?.includes("状态"))!
      .querySelector<HTMLElement>(".ant-table-filter-trigger")!;
    filter.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("进行中（返工）"),
    );
    const label = [
      ...document.body.querySelectorAll<HTMLElement>(".ant-checkbox-wrapper"),
    ].find((item) => item.textContent === "进行中（返工）")!;
    label.querySelector<HTMLInputElement>("input")!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".wrp-name-link")).toHaveLength(1),
    );
    expect(container.querySelector(".wrp-name-link")?.textContent).toContain(
      "夜雨场景",
    );
  });
  it("数据资产概览、卡片及详情删除指定说明和字段", async () => {
    const container = await mountPage("assets");
    const metrics = container.querySelector(".workbench-metric-grid")!;
    expect(metrics.textContent).toContain("待处理");
    for (const text of [
      "较上月",
      "覆盖 4 类",
      "占全部数据集",
      "预计今日完成",
      "缺少标定或时序信息",
      "警告",
    ])
      expect(metrics.textContent).not.toContain(text);
    const cards = [...container.querySelectorAll(".wrc-card")];
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.textContent).not.toContain("完整度");
      expect(card.querySelectorAll(".wrc-stats > div")).toHaveLength(2);
      expect(card.textContent).toContain("存储规模");
      expect(card.textContent).toContain("样本数");
      expect(card.textContent).not.toContain("样本帧数");
    }
    container.querySelector<HTMLButtonElement>(".wrc-actions button")!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(".ant-drawer .ant-descriptions"),
      ).not.toBeNull(),
    );
    const labels = [
      ...document.body.querySelectorAll(
        ".ant-drawer .ant-descriptions-item-label",
      ),
    ].map((item) => item.textContent);
    for (const label of ["数据模态", "传感器数", "完整度", "状态"])
      expect(labels).not.toContain(label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "描述",
        "样本数",
        "存储规模",
        "关联项目",
        "创建时间",
        "更新时间",
      ]),
    );
  });
  it.each(["projects", "tasks"] as const)(
    "%s进度统一用百分比展示，完成时无勾选图标",
    async (module) => {
      const container = await mountPage(module);
      const progress = [...container.querySelectorAll(".ant-progress")];
      expect(progress.length).toBeGreaterThan(0);
      expect(
        progress.map(
          (item) => item.querySelector(".ant-progress-text")?.textContent,
        ),
      ).toContain("100%");
      expect(
        progress.some((item) =>
          item.querySelector('[data-icon="check-circle"]'),
        ),
      ).toBe(false);
    },
  );

  it("数据资产仅保留搜索和卡片查看，移除筛选设置导入", async () => {
    const container = await mountPage("assets");
    expect(
      container.querySelectorAll(".wrp-module-toolbar .ant-select"),
    ).toHaveLength(0);
    expect(container.textContent).not.toContain("导入数据");
    expect(
      container.querySelector(
        '.wrp-module-toolbar button[aria-label="新建数据资产"]',
      ),
    ).toBeNull();
    const toolbarButtons = [
      ...container.querySelectorAll(".wrp-module-toolbar button"),
    ];
    expect(toolbarButtons).toHaveLength(0);
    expect(container.querySelectorAll(".wrc-card")).toHaveLength(4);
    const search =
      container.querySelector<HTMLInputElement>(".wrp-search input")!;
    search.value = "BEV Occupancy";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".wrc-card")).toHaveLength(1),
    );
    container.querySelector<HTMLButtonElement>(".wrc-actions button")!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
        "BEV Occupancy",
      ),
    );
  });
  it("项目移除指定列和新建入口，保留字段管理与名称详情", async () => {
    const container = await mountPage("projects");
    const headings = [...container.querySelectorAll("th")].map((cell) =>
      cell.textContent?.trim(),
    );
    for (const name of [
      "数据生产方案",
      "数据规模",
      "关联工作流",
      "质量分",
      "操作",
    ])
      expect(headings).not.toContain(name);
    expect(container.textContent).not.toContain("新建项目");
    expect(headings).toEqual(
      expect.arrayContaining([
        "项目名称",
        "项目创建人",
        "进度",
        "状态",
        "更新时间",
      ]),
    );
    expect(
      container.querySelector('button[aria-label="字段管理"]'),
    ).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('button[aria-label="字段管理"]')!
      .click();
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(".ant-popover .ant-tree"),
      ).not.toBeNull(),
    );
    const fieldChoices =
      document.body.querySelector(".ant-popover")?.textContent;
    expect(fieldChoices).toContain("项目创建人");
    expect(fieldChoices).not.toContain("数据生产方案");
    container.querySelector<HTMLButtonElement>(".wrp-name-link")!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer")).not.toBeNull(),
    );
    expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
      "项目创建人",
    );
  });

  it("任务移除策略及操作列，保留名称链接、搜索与字段管理", async () => {
    const container = await mountPage("tasks");
    expect(container.textContent).not.toContain("任务分配策略");
    expect(
      [...container.querySelectorAll("th")].map((cell) =>
        cell.textContent?.trim(),
      ),
    ).not.toContain("操作");
    expect(
      [...container.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "分配",
      ),
    ).toBe(false);
    expect(
      container.querySelector('button[aria-label="字段管理"]'),
    ).not.toBeNull();
    expect(container.querySelector(".wrp-search input")).not.toBeNull();
    const search =
      container.querySelector<HTMLInputElement>(".wrp-search input")!;
    search.value = "夜雨场景低置信度样本返修";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".wrp-name-link")).toHaveLength(1),
    );
    const name = container.querySelector<HTMLButtonElement>(".wrp-name-link")!;
    name.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-drawer")?.textContent).toContain(
        "资源详情",
      ),
    );
  });

  it("模型评测仍保留查看操作和评测入口", async () => {
    const container = await mountPage("evaluations");
    expect(
      [...container.querySelectorAll("th")].map((cell) =>
        cell.textContent?.trim(),
      ),
    ).toContain("操作");
    expect(
      [...container.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "查看详情",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("发起评测");
  });

  it("模型仓库仍保留类型、状态筛选及注册入口", async () => {
    const container = await mountPage("models");
    expect(
      container.querySelectorAll(".wrp-module-toolbar .ant-select"),
    ).toHaveLength(2);
    expect(container.querySelectorAll(".wrc-card")).toHaveLength(4);
    expect(
      container.querySelector(".workbench-metric-grid small"),
    ).not.toBeNull();
    expect(
      container.querySelector(".wrp-module-toolbar")?.textContent,
    ).toContain("注册模型");
  });
});
