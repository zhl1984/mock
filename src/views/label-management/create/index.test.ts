import { useMockFileStorage } from "@/test/mock-file-storage";
import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbCallback,
} from "@/constants/inject";
import { getLabelTemplateMocks } from "../mock-data";
import LabelTemplateCreatePage from "./index.vue";

const push = vi.hoisted(() => vi.fn());
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ push }),
}));
useMockFileStorage();

const cleanups: Array<() => void> = [];
const breadcrumb = vi.fn();

beforeEach(() => {
  // Ant Design 的响应式表单使用浏览器媒体查询，jsdom 不提供该 API。
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  sessionStorage.clear();
  localStorage.clear();
  push.mockReset();
  breadcrumb.mockReset();
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

/** 挂载真实二级表单和 Ant Design 控件，路由仅记录返回行为。 */
async function mountPage() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(LabelTemplateCreatePage);
  app.use(i18n).use(Antd).provide(MAIN_LAYOUT_BREADCRUMB, breadcrumb);
  app.mount(container);
  cleanups.push(() => {
    app.unmount();
    container.remove();
  });
  // 等待真实输入控件完成内部 ref 初始化后再模拟用户输入。
  await nextTick();
  return container;
}

/** 通过可见操作文案定位按钮，避免绑定组件内部实现。 */
function button(container: HTMLElement, text: string) {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === text,
  )!;
}

/** 模拟输入事件，让 Vue 按真实交互同步字段值。 */
function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("label template create page", () => {
  it("shows a clean form and complete breadcrumb without a dialog", async () => {
    const container = await mountPage();
    const callback = breadcrumb.mock
      .calls[0][0] as MainLayoutBreadcrumbCallback;
    expect(
      callback([], {} as Parameters<MainLayoutBreadcrumbCallback>[1]),
    ).toEqual([
      { path: "/label-management", title: "标签模板" },
      { path: "/label-management/create", title: "新增标签模板" },
    ]);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector<HTMLInputElement>("input")?.value).toBe("");
    expect(button(container, "确认")).toBeDefined();
    expect(button(container, "取消")).toBeDefined();
  });

  it("validates required fields before saving once and returning", async () => {
    const container = await mountPage();
    const confirm = button(container, "确认");
    confirm.click();
    await nextTick();
    expect(container.textContent).toContain("请输入标签模板名称");
    expect(container.textContent).toContain("请选择数据类型");
    expect(push).not.toHaveBeenCalled();
    expect(await getLabelTemplateMocks()).toHaveLength(6);

    // 无效提交不写入；补齐字段后沿用现有创建协议。
    input(
      container.querySelector<HTMLInputElement>("input")!,
      "  新增图像模板  ",
    );
    container
      .querySelector<HTMLButtonElement>('[data-template-type="image-2d"]')!
      .click();
    input(
      container.querySelector<HTMLTextAreaElement>("textarea")!,
      " 描述内容 ",
    );
    await nextTick();
    confirm.click();
    confirm.click();
    await nextTick();
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(await getLabelTemplateMocks()).toHaveLength(7);
    expect((await getLabelTemplateMocks()).at(-1)).toMatchObject({
      id: "0007",
      name: "新增图像模板",
      category: "image",
      dataType: "image-2d",
      description: "描述内容",
      modelMatch: "no",
      createdBy: "系统管理员",
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith({ name: "label-management" });
  });

  it("存储失败保留表单并允许修复后重试", async () => {
    const container = await mountPage();
    input(container.querySelector<HTMLInputElement>("input")!, "失败后重试");
    container
      .querySelector<HTMLButtonElement>('[data-template-type="image-2d"]')!
      .click();
    await nextTick();
    const write = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("disk unavailable"));
    button(container, "确认").click();
    await nextTick();
    expect(push).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLInputElement>("input")!.value).toBe(
      "失败后重试",
    );
    await vi.waitFor(() =>
      expect(container.querySelector(".ant-btn-loading")).toBeNull(),
    );
    write.mockRestore();
    button(container, "确认").click();
    await nextTick();
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect((await getLabelTemplateMocks()).at(-1)?.name).toBe("失败后重试");
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("switches categories without retaining the previous selected type", async () => {
    const container = await mountPage();
    input(container.querySelector<HTMLInputElement>("input")!, "点云模板");
    container
      .querySelector<HTMLButtonElement>('[data-template-type="image-2d"]')!
      .click();
    button(container, "点云").click();
    await nextTick();
    button(container, "确认").click();
    await nextTick();
    expect(container.textContent).toContain("请选择数据类型");
    expect(push).not.toHaveBeenCalled();
    // 在点云中选择 BEV 类型后，模板应保存对应的分类与类型。
    const bevCard = container.querySelector<HTMLButtonElement>(
      '[data-template-type="bev-lane-line"]',
    );
    expect(bevCard?.textContent).toContain("BEV车道线");
    expect(bevCard?.textContent).toContain(
      "支持BEV视角车道线、中心线标注，支持建立上下游拓扑关系",
    );
    bevCard!.click();
    button(container, "确认").click();
    await nextTick();
    await vi.waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect((await getLabelTemplateMocks()).at(-1)).toMatchObject({
      category: "point-cloud",
      dataType: "bev-lane-line",
    });
  });

  it("cancels without saving and starts clean on re-entry", async () => {
    const container = await mountPage();
    input(container.querySelector<HTMLInputElement>("input")!, "未保存草稿");
    button(container, "取消").click();
    await nextTick();
    expect(push).toHaveBeenCalledWith({ name: "label-management" });
    expect(await getLabelTemplateMocks()).toHaveLength(6);
    // 路由重新挂载不恢复已经取消的草稿。
    const next = await mountPage();
    expect(next.querySelector<HTMLInputElement>("input")?.value).toBe("");
  });
});
