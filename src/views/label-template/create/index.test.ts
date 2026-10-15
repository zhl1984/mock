import { createApp, h, nextTick } from "vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProjectTypeCategory } from "@/api/project";
import { i18n } from "@/locales";
import CreateTemplatePage from "./index.vue";

const { create, getTypes, error } = vi.hoisted(() => ({
  create: vi.fn(),
  getTypes: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/api/label-template", () => ({
  createLabelTemplateApi: create,
}));
vi.mock("@/api/project", () => ({ getProjectTypeOptionsApi: getTypes }));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { userName: "当前用户" } }),
}));
vi.mock("ant-design-vue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ant-design-vue")>()),
  message: { error, success: vi.fn() },
}));

const cleanups: Array<() => void> = [];
const groups: ProjectTypeCategory[] = [
  {
    categoryCode: "image",
    categoryName: "图像",
    options: [
      {
        id: 1,
        typeCode: "IMAGE_2D",
        typeName: "目标检测",
        description: "矩形框",
        status: 1,
        designerId: 1,
      },
    ],
  },
  {
    categoryCode: "text",
    categoryName: "文本",
    options: [
      {
        id: 11,
        typeCode: "TEXT_ENTITY_RECOGNITION",
        typeName: "实体识别",
        description: "文本实体",
        status: 1,
        designerId: 1,
      },
    ],
  },
];

/** 等待表单与类型请求的可观察状态更新。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 挂载真实二级路由，验证返回列表、重进清空及提交中的离开保护。 */
async function mountPage(waitForTypes = true) {
  const saved = vi.fn();
  const breadcrumb = vi.fn();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/label-template",
        name: "label-template",
        component: { template: "<div>模板列表</div>" },
      },
      {
        path: "/label-template/create",
        name: "label-template-create",
        component: CreateTemplatePage,
      },
    ],
  });
  await router.push({ name: "label-template-create" });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(RouterView, { onCreated: saved }) });
  app.use(i18n);
  app.use(createPinia());
  app.use(router);
  app.provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
  app.mount(host);
  cleanups.push(() => app.unmount());
  await settle();
  if (waitForTypes)
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("目标检测"),
    );
  return { router, saved, breadcrumb };
}

/** 通过可见文案操作按钮，避免耦合组件内部实现。 */
function clickButton(text: string) {
  const button = [...document.body.querySelectorAll("button")].find(
    (element) => element.textContent?.replace(/\s/g, "") === text,
  );
  expect(button).toBeDefined();
  button?.click();
}

/** 操作公共组件的可见卡片，验证选中事件与父表单协作。 */
function clickCard(text: string) {
  const card = [
    ...document.body.querySelectorAll<HTMLElement>(".pts-card"),
  ].find((element) => element.textContent?.includes(text));
  expect(card).toBeDefined();
  card?.click();
}

/** 切换公共组件分类，不主动重置父表单已选值。 */
async function selectTab(text: string) {
  const tab = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (element) => element.textContent === text,
  );
  expect(tab).toBeDefined();
  tab?.click();
  await settle();
}

/** 以真实输入事件同步表单值。 */
async function fillName(value: string) {
  const input = document.body.querySelector<HTMLInputElement>(
    'input[placeholder="请输入模板名称"]',
  );
  expect(input).not.toBeNull();
  if (!input) return;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

beforeEach(() => {
  vi.clearAllMocks();
  // Ant 表单的响应式栅格依赖浏览器媒体查询，jsdom 未提供此能力。
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  getTypes.mockResolvedValue(groups);
  create.mockResolvedValue({ id: "0011", name: "模板" });
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("新增标签模板", () => {
  it("直接进入展示包含上级列表的完整面包屑", async () => {
    const { breadcrumb } = await mountPage();
    expect(breadcrumb).toHaveBeenCalledOnce();
    expect(breadcrumb.mock.calls[0]![0]()).toEqual([
      { path: "/label-template", title: "标签模板" },
      { path: "/label-template/create", title: "新增标签模板" },
    ]);
  });

  it("超过 50 字的名称阻止创建，50 字名称和 200 字描述可提交", async () => {
    await mountPage();
    await fillName("名".repeat(51));
    clickCard("目标检测");
    await settle();
    clickButton("创建");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("模板名称不能超过 50 字"),
    );
    expect(create).not.toHaveBeenCalled();
    await fillName("名".repeat(50));
    const description =
      document.body.querySelector<HTMLTextAreaElement>("textarea")!;
    description.value = "述".repeat(200);
    description.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0]![0]).toMatchObject({
      name: "名".repeat(50),
      description: "述".repeat(200),
    });
  });
  it("默认不选类型，选择后清除必填错误，切分类仍提交原选中 ID", async () => {
    await mountPage();
    await fillName("跨分类选择");
    clickButton("创建");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("请选择模板类型"),
    );
    expect(create).not.toHaveBeenCalled();
    clickCard("目标检测");
    await vi.waitFor(() =>
      expect(document.body.textContent).not.toContain("请选择模板类型"),
    );
    await selectTab("文本");
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0]![0]).toMatchObject({ typeId: "1" });
  });

  it("取消返回列表后重新进入会清空名称和已选类型", async () => {
    const { router } = await mountPage();
    await fillName("临时输入");
    clickCard("目标检测");
    await settle();
    clickButton("取消");
    await settle();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("label-template"),
    );
    await router.push({ name: "label-template-create" });
    await settle();
    expect(document.querySelector<HTMLInputElement>("input")?.value).toBe("");
    expect(getTypes).toHaveBeenCalledOnce();
    await fillName("重新创建");
    clickButton("创建");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("请选择模板类型"),
    );
    expect(create).not.toHaveBeenCalled();
  });

  it("保存期间阻止重复创建与路由离开，成功返回列表并通知父页", async () => {
    let finish!: (value: { id: string }) => void;
    create.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { router, saved } = await mountPage();
    await fillName(" 新模板 ");
    clickCard("目标检测");
    await settle();
    clickButton("创建");
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(
      { name: "新模板", typeId: "1", description: "" },
      "当前用户",
    );
    clickButton("取消");
    await router.push({ name: "label-template" });
    expect(router.currentRoute.value.name).toBe("label-template-create");
    await selectTab("文本");
    clickCard("实体识别");
    await settle();
    await selectTab("图像");
    expect(
      document.querySelector(".pts-card--selected")?.textContent,
    ).toContain("目标检测");
    finish({ id: "0011" });
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("label-template"),
    );
    expect(saved).toHaveBeenCalledOnce();
  });

  it("使用公共组件自动加载，加载失败后重新挂载重试并可提交", async () => {
    getTypes.mockRejectedValueOnce(new Error("类型加载失败"));
    await mountPage(false);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("项目类型加载失败"),
    );
    await fillName("重试类型");
    clickButton("创建");
    expect(create).not.toHaveBeenCalled();
    clickButton("重试");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("目标检测"),
    );
    expect(getTypes).toHaveBeenCalledTimes(2);
    clickCard("目标检测");
    await settle();
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0]![0]).toMatchObject({ typeId: "1" });
  });

  it("创建失败保留草稿，并允许重试提交", async () => {
    create.mockRejectedValueOnce(new Error("服务异常"));
    const { router } = await mountPage();
    await fillName("保留草稿");
    clickCard("目标检测");
    await settle();
    clickButton("创建");
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith("服务异常"));
    expect(router.currentRoute.value.name).toBe("label-template-create");
    expect(document.querySelector<HTMLInputElement>("input")?.value).toBe(
      "保留草稿",
    );
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });
});
