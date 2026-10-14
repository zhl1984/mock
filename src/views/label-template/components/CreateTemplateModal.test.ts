import { createApp, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelTemplateTypeGroup } from "@/api/label-template";
import FormHeader from "@/components/Form/FormHeader.vue";
import { i18n } from "@/locales";
import CreateTemplateModal from "./CreateTemplateModal.vue";

const { create, getTypes, error } = vi.hoisted(() => ({
  create: vi.fn(),
  getTypes: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/api/label-template", () => ({
  createLabelTemplateApi: create,
  getLabelTemplateTypesApi: getTypes,
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { userName: "当前用户" } }),
}));
vi.mock("ant-design-vue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ant-design-vue")>()),
  message: { error, success: vi.fn() },
}));

const cleanups: Array<() => void> = [];
const groups: LabelTemplateTypeGroup[] = [
  {
    id: "image",
    name: "图像",
    types: [{ id: "box", name: "目标检测", description: "矩形框" }],
  },
  {
    id: "text",
    name: "文本",
    types: [{ id: "entity", name: "实体识别", description: "文本实体" }],
  },
];

/** 等待表单与类型请求的可观察状态更新。 */
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 挂载真实弹窗，保留外层开关以验证取消与重新打开行为。 */
async function mountModal() {
  const open = ref(true);
  const saved = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(CreateTemplateModal, {
        open: open.value,
        "onUpdate:open": (value: boolean) => {
          open.value = value;
        },
        onSaved: saved,
      }),
  });
  app.use(i18n);
  app.component("DmAppFormHeader", FormHeader);
  app.mount(host);
  cleanups.push(() => app.unmount());
  await settle();
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain("目标检测"),
  );
  return { open, saved };
}

/** 通过可见文案操作按钮，避免耦合组件内部实现。 */
function clickButton(text: string) {
  const button = [...document.body.querySelectorAll("button")].find(
    (element) => element.textContent?.replace(/\s/g, "") === text,
  );
  expect(button).toBeDefined();
  button?.click();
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
  it("超过 50 字的名称阻止创建，50 字名称和 200 字描述可提交", async () => {
    await mountModal();
    await fillName("名".repeat(51));
    clickButton("目标检测矩形框");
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
  it("切分类清理旧类型，取消后丢弃输入，必填错误不会创建", async () => {
    const { open } = await mountModal();
    await fillName("临时输入");
    clickButton("目标检测矩形框");
    const textTab = [
      ...document.querySelectorAll<HTMLElement>('[role="tab"]'),
    ].find((element) => element.textContent === "文本");
    textTab?.click();
    await settle();
    clickButton("创建");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("请选择模板类型"),
    );
    expect(create).not.toHaveBeenCalled();
    clickButton("取消");
    await settle();
    expect(open.value).toBe(false);
    open.value = true;
    await settle();
    expect(document.querySelector<HTMLInputElement>("input")?.value).toBe("");
  });

  it("保存期间阻止重复创建与关闭，使用真实用户姓名并成功通知父页", async () => {
    let finish!: (value: { id: string }) => void;
    create.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { open, saved } = await mountModal();
    await fillName(" 新模板 ");
    clickButton("目标检测矩形框");
    await settle();
    clickButton("创建");
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(
      { name: "新模板", typeId: "box", description: "" },
      "当前用户",
    );
    clickButton("取消");
    expect(open.value).toBe(true);
    finish({ id: "0011" });
    await vi.waitFor(() => expect(open.value).toBe(false));
    expect(saved).toHaveBeenCalledWith({ id: "0011" });
  });

  it("创建失败保留草稿，并允许重试提交", async () => {
    create.mockRejectedValueOnce(new Error("服务异常"));
    const { open } = await mountModal();
    await fillName("保留草稿");
    clickButton("目标检测矩形框");
    await settle();
    clickButton("创建");
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith("服务异常"));
    expect(open.value).toBe(true);
    expect(document.querySelector<HTMLInputElement>("input")?.value).toBe(
      "保留草稿",
    );
    clickButton("创建");
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(2));
  });
});
