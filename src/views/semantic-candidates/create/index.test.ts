import { createApp, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import FormShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  refresh: vi.fn(),
  datasetRefresh: vi.fn(),
  push: vi.fn(),
  breadcrumb: vi.fn(),
}));
const state = reactive({
  scenes: [{ id: 1, name: "自动驾驶" }],
  images: [],
  datasets: [],
});
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({ ...state, refresh: mocks.refresh }),
}));
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({ refresh: mocks.datasetRefresh }),
}));
vi.mock("@/api/semantic-search", () => ({
  generateDataset: mocks.generate,
  getInheritanceAvailability: () => ({ available: false, sources: [] }),
  getSearchTemplates: vi.fn(),
  resolveSearchImageUrl: (url: string) => url,
}));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    fullPath: "/semantic-candidates/create?samples=sha-long-id,another",
    query: { samples: "sha-long-id,another" },
  }),
  useRouter: () => ({ push: mocks.push }),
}));
import Page from "./index.vue";
let dispose = () => {};
/** 表单真实挂载，验证可空场景、生成反馈及现有布局壳的协作。 */
async function mount() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(Page);
  app.use(Antd).use(i18n);
  app.component("DmAppFormPageShell", FormShell);
  app.provide(MAIN_LAYOUT_BREADCRUMB, mocks.breadcrumb);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  await nextTick();
  return container;
}
beforeEach(() => {
  mocks.refresh.mockResolvedValue(undefined);
  mocks.datasetRefresh.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue({ id: 920001 });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  dispose();
  vi.clearAllMocks();
});
describe("候选生成表单", () => {
  it("保留一次数量，不展示假的向量检查或逐图哈希，无来源继承禁用", async () => {
    const page = await mount();
    expect(page.textContent?.match(/本次选择 2 张图片/g)).toHaveLength(1);
    expect(page.textContent).not.toContain("生成前检查");
    expect(page.textContent).not.toContain("sha-long-id");
    expect(page.textContent).toContain("已有兼容检索向量会自动复用");
    expect(
      page.querySelector<HTMLButtonElement>('[role="switch"]')!.disabled,
    ).toBe(true);
    const title = [...page.querySelectorAll(".ant-form-item-label label")].find(
      (label) => label.textContent === "目标场景",
    )!;
    expect(title.classList.contains("ant-form-item-required")).toBe(false);
  });
  it("空场景可以提交，重复点击不会重复生成，成功后沿用详情路由", async () => {
    const page = await mount();
    let finish: (value: { id: number }) => void = () => {};
    mocks.generate.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "候选图像";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const confirm = [...page.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "确认",
    )!;
    confirm.click();
    await vi.waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(1));
    confirm.click();
    await nextTick();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.generate.mock.calls[0]![0]).toMatchObject({
      sceneIds: [],
      enabled: false,
      sampleIds: ["sha-long-id", "another"],
    });
    finish({ id: 920001 });
    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/dataset-management/920001"),
    );
  });
  it("名称为空阻止提交，接口失败保留草稿", async () => {
    const page = await mount();
    const confirm = [...page.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "确认",
    )!;
    confirm.click();
    await vi.waitFor(() =>
      expect(page.querySelector(".ant-form-item-explain-error")).not.toBeNull(),
    );
    expect(mocks.generate).not.toHaveBeenCalled();
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "保留名称";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    mocks.generate.mockRejectedValue(new Error("保存失败"));
    confirm.click();
    await vi.waitFor(() => expect(mocks.generate).toHaveBeenCalled());
    expect(name.value).toBe("保留名称");
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
