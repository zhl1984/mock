import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import ProjectDetailPage from "./index.vue";
import { saveProjectDetailDesignChanges } from "@/api/project-detail-design";
import { getProjectDesignRows } from "@/api/project-design";
import projectDesignFixture from "../../../mock/data/project-design-v1.json";
vi.mock("@/api/project-detail-design", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/project-detail-design")>()),
  saveProjectDetailDesignChanges: vi.fn().mockResolvedValue(undefined),
}));
const { routeState, push, initialize, setLayoutPath } = vi.hoisted(() => ({
  routeState: { params: { id: "PJ202609230001" } },
  push: vi.fn(),
  initialize: vi.fn().mockResolvedValue(undefined),
  setLayoutPath: vi.fn(),
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => routeState,
  useRouter: () => ({ push }),
}));
vi.mock(
  "@/views/project-management/project-detail-mock",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@/views/project-management/project-detail-mock")
      >();
    return { getLocalProjectDetail: vi.fn(actual.getLocalProjectDetail) };
  },
);
// 空候选列表覆盖历史数据已不在当前列表中的回显场景。
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({ datasets: [], status: "initialized" }),
}));
vi.mock("@/stores/member", () => ({
  useMemberStore: () => ({ tree: [], initialize }),
}));
vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({
    qualityPlans: [],
    status: "initialized",
    initialize,
  }),
}));
let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(saveProjectDetailDesignChanges).mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
  routeState.params.id = "PJ202609230001";
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((media: string) => ({
      matches: false,
      media,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());
/** 挂载真实表单控件，验证禁用状态而不是模板字符串。 */
async function mountPage(): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectDetailPage);
  app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, setLayoutPath);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  await vi.waitFor(() =>
    expect(
      container.querySelector(".project-create-page, .ant-result"),
    ).not.toBeNull(),
  );
  return container;
}
/** 等待表单异步校验与保存链结束。 */
async function confirm(page: HTMLElement): Promise<void> {
  page.querySelector<HTMLButtonElement>(".afp-actions button")!.click();
  await new Promise((resolve) => setTimeout(resolve, 60));
  await nextTick();
}
describe("项目详情复用新建表单", () => {
  it("OCC 演示项目可从列表找到，详情在新标签打开静态工作台", async () => {
    await writeTestMockRecord("project-design-v1", projectDesignFixture);
    const rows = await getProjectDesignRows();
    expect(rows.filter((row) => row.projectCode === "PJDEMO-OCC")).toHaveLength(
      1,
    );
    routeState.params.id = "PJDEMO-OCC";

    const page = await mountPage();
    const link = [...page.querySelectorAll("a")].find(
      (item) => item.textContent?.trim() === "进入工作台",
    );
    expect(link?.getAttribute("href")).toBe(
      "/designs/occ-workbench/workbench.html",
    );
    expect(link?.target).toBe("_blank");
  });

  it("完整回显六区块及已保存控件值，不依赖当前候选列表", async () => {
    const page = await mountPage();
    const titles = [...page.querySelectorAll("h2")].map((node) =>
      node.textContent?.trim(),
    );
    expect(titles).toEqual([
      "1. 基础配置",
      "2. 数据来源",
      "3. 标签模板",
      "4. 质检方案",
      "5. 团队成员",
      "6. 模型服务",
    ]);
    expect(
      [...page.querySelectorAll<HTMLInputElement>("input")].some(
        (input) => input.value === "医学影像项目",
      ),
    ).toBe(true);
    expect(page.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "医学影像目标检测任务",
    );
    expect(
      [
        ...page.querySelectorAll<HTMLInputElement>(".ant-picker-input input"),
      ].map((input) => input.value),
    ).toEqual(["2026-09-01", "2026-10-08"]);
    expect(page.textContent).toContain("医学影像样本集 · 1200 样本");
    expect(page.textContent).toContain("医学影像标签模板-已匹配模型标签");
    expect(page.textContent).toContain("默认质检方案");
    expect(page.textContent).toContain("林玥");
    expect(page.textContent).toContain("张三");
    expect(
      page.querySelector('.project-type-card[aria-pressed="true"]')
        ?.textContent,
    ).toContain("CT医学影像");
    expect(
      page.querySelectorAll('.ant-switch[aria-checked="true"]'),
    ).toHaveLength(2);
    expect(initialize).toHaveBeenCalled();
  });
  it("只放开日期、描述和成员，类型卡片、页签与开关仍禁用", async () => {
    const page = await mountPage();
    const inputs = [
      ...page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input, textarea",
      ),
    ];
    expect(inputs.length).toBeGreaterThan(5);
    // 树组件自带隐藏搜索输入不属于业务表单字段。
    const editableInputs = inputs.filter(
      (input) => !input.disabled && !input.closest(".ant-tree"),
    );
    expect(editableInputs).toHaveLength(3);
    expect(
      editableInputs.every(
        (input) =>
          input.tagName === "TEXTAREA" || !!input.closest(".ant-picker"),
      ),
    ).toBe(true);
    const typeButtons = [
      ...page.querySelectorAll<HTMLButtonElement>(
        ".project-type-tab, .project-type-card",
      ),
    ];
    expect(typeButtons.every((button) => button.disabled)).toBe(true);
    typeButtons.forEach((button) => button.click());
    const switches = [
      ...page.querySelectorAll<HTMLButtonElement>(".ant-switch"),
    ];
    expect(switches.every((button) => button.disabled)).toBe(true);
    switches.forEach((button) => button.click());
    await nextTick();
    expect(
      page
        .querySelector('.project-type-tab[aria-selected="true"]')
        ?.textContent?.trim(),
    ).toBe("图像");
    expect(
      page.querySelector('.project-type-card[aria-pressed="true"]')
        ?.textContent,
    ).toContain("CT医学影像");
    expect(
      page.querySelectorAll('.ant-switch[aria-checked="true"]'),
    ).toHaveLength(2);
    expect(
      page.querySelectorAll(
        ".ant-tree-checkbox:not(.ant-tree-checkbox-disabled)",
      ),
    ).not.toHaveLength(0);
    expect(page.querySelectorAll(".afp-actions button")).toHaveLength(2);
    expect(push).not.toHaveBeenCalled();
  });
  it("多审项目保留所有审核节点，关闭自主学习时隐藏数值配置", async () => {
    routeState.params.id = "PJ202609230002";
    const page = await mountPage();
    expect(page.textContent).toContain("两级质检方案");
    expect(page.textContent).toContain("二审审核员");
    expect(page.textContent).toContain("李四");
    expect(page.querySelectorAll(".pmc-role-tree")).toHaveLength(3);
    expect(page.querySelectorAll(".ant-tree-checkbox-checked")).toHaveLength(3);
    expect(
      page.querySelectorAll('.ant-switch[aria-checked="true"]'),
    ).toHaveLength(0);
    expect(page.textContent).not.toContain("达标覆盖率");
    expect(page.textContent).not.toContain("轮数上限");
  });
  it("同一角色的多位成员全部回显，缺失的名称使用成员编号", async () => {
    const snapshot = (await getLocalProjectDetail("PJ202609230001"))!;
    snapshot.annotatorUserIds = [1001, 1010];
    snapshot.qualityUserIds = { second: [1020], first: [1002, 1030] };
    vi.mocked(getLocalProjectDetail).mockResolvedValueOnce(snapshot);
    const page = await mountPage();
    expect(page.textContent).toContain("#1010");
    expect(page.textContent).toContain("#1020");
    expect(page.textContent).toContain("#1030");
    expect(page.querySelectorAll(".ant-tree-checkbox-checked")).toHaveLength(5);
    await confirm(page);
    expect(saveProjectDetailDesignChanges).toHaveBeenCalledWith(
      snapshot.projectCode,
      expect.objectContaining({
        annotatorUserIds: [1001, 1010],
        qualityUserIds: { second: [1020], first: [1002, 1030] },
      }),
    );
  });
  it("修改描述及成员后只保存白名单字段，取消不保存", async () => {
    const page = await mountPage();
    const textarea = page.querySelector<HTMLTextAreaElement>("textarea")!;
    textarea.value = "更新的项目描述";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    const annotatorTree = page.querySelector(".pmc-role-tree")!;
    const member = [
      ...annotatorTree.querySelectorAll(".ant-tree-treenode"),
    ].find((node) => node.textContent?.includes("张三"))!;
    member.querySelector<HTMLElement>(".ant-tree-checkbox")!.click();
    await nextTick();
    await confirm(page);
    const changes = vi.mocked(saveProjectDetailDesignChanges).mock.calls[0][1];
    expect(changes.projectDesc).toBe("更新的项目描述");
    expect(changes.annotatorUserIds).toEqual([1001, 1002]);
    expect(Object.keys(changes).sort()).toEqual(
      [
        "startDate",
        "deadline",
        "projectDesc",
        "annotatorUserIds",
        "qualityUserIds",
        "memberNames",
      ].sort(),
    );
    vi.mocked(saveProjectDetailDesignChanges).mockClear();
    const cancel = page.querySelectorAll<HTMLButtonElement>(
      ".afp-actions button",
    )[1];
    cancel.click();
    expect(push).toHaveBeenCalledWith({ name: "project-management" });
    expect(saveProjectDetailDesignChanges).not.toHaveBeenCalled();
  });
  it("取消所有角色成员后阻止保存，允许重新勾选历史成员", async () => {
    const page = await mountPage();
    const checked = [
      ...page.querySelectorAll<HTMLElement>(".ant-tree-checkbox-checked"),
    ];
    checked.forEach((node) => node.click());
    await nextTick();
    await confirm(page);
    expect(saveProjectDetailDesignChanges).not.toHaveBeenCalled();
    expect(page.textContent).toContain("请至少选择一名项目成员");
    page.querySelector<HTMLElement>(".ant-tree-checkbox")!.click();
    await nextTick();
    await confirm(page);
    expect(saveProjectDetailDesignChanges).toHaveBeenCalledTimes(1);
  });
  it("缺失起始日期时阻止确认，保存失败保留已修改描述", async () => {
    const snapshot = (await getLocalProjectDetail("PJ202609230001"))!;
    delete snapshot.startDate;
    vi.mocked(getLocalProjectDetail).mockResolvedValueOnce(snapshot);
    let page = await mountPage();
    await confirm(page);
    expect(saveProjectDetailDesignChanges).not.toHaveBeenCalled();
    dispose();
    page = await mountPage();
    const textarea = page.querySelector<HTMLTextAreaElement>("textarea")!;
    textarea.value = "保存失败保留草稿";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    vi.mocked(saveProjectDetailDesignChanges).mockRejectedValueOnce(
      new Error("保存失败"),
    );
    await confirm(page);
    expect(textarea.value).toBe("保存失败保留草稿");
    expect(push).not.toHaveBeenCalled();
  });
  it("缺失配置不填入默认日期、模板或方案", async () => {
    const snapshot = (await getLocalProjectDetail("PJ202609230001"))!;
    delete snapshot.startDate;
    delete snapshot.labelTemplate;
    delete snapshot.qualityPlan;
    delete snapshot.preAnnotationEnabled;
    vi.mocked(getLocalProjectDetail).mockResolvedValueOnce(snapshot);
    const page = await mountPage();
    expect(
      [
        ...page.querySelectorAll<HTMLInputElement>(".ant-picker-input input"),
      ].map((input) => input.value),
    ).toEqual(["", "2026-10-08"]);
    expect(page.textContent).not.toContain("默认质检方案");
    expect(page.textContent).not.toContain("医学影像标签模板");
    expect(page.textContent).toContain("暂无");
    expect(page.querySelectorAll(".ant-switch")).toHaveLength(1);
  });
  it("详情面包屑不被共用表单覆盖，未知项目保留失败返回入口", async () => {
    routeState.params.id = "missing";
    const page = await mountPage();
    expect(page.textContent).toContain("返回列表");
    expect(setLayoutPath).toHaveBeenCalledTimes(1);
    expect(setLayoutPath.mock.calls[0][0]()).toEqual([
      { path: "/project-management", title: "项目管理" },
      { path: "/project-management/missing", title: "项目详情" },
    ]);
    page.querySelector<HTMLButtonElement>("button")!.click();
    expect(push).toHaveBeenCalledWith({ name: "project-management" });
  });
});
