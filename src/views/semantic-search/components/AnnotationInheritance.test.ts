import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type {
  AnnotationSource,
  InheritanceInput,
} from "@/api/semantic-search/types";
const fixture = vi.hoisted(() => ({
  available: true,
  sources: [] as AnnotationSource[],
  templates: vi.fn(),
  ready: vi.fn(),
}));
vi.mock("@/api/semantic-search", () => ({
  getInheritanceAvailability: () => ({
    available: fixture.available,
    sources: fixture.sources,
  }),
  getSearchTemplates: fixture.templates,
  resolveSearchImageUrl: (url: string) => url,
}));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    images: [{ id: "sha-long-id", name: "vehicle.jpg", url: "/vehicle.jpg" }],
  }),
}));
import Component from "./AnnotationInheritance.vue";
let dispose = () => {};
/** 挂载真实选择器，父级回写事件以覆盖自动关联和冲突选择。 */
async function mount(ids: string[]) {
  const selected = ref<InheritanceInput>({
    enabled: false,
    templateId: "",
    projectIds: [],
    choices: {},
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(Component, {
        ids,
        modelValue: selected.value,
        "onUpdate:modelValue": (value: InheritanceInput) => {
          selected.value = value;
        },
        "onReady-change": fixture.ready,
      }),
  });
  app.use(Antd).use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  await nextTick();
  return { container, selected };
}
/** 来源均为隔离测试数据，不代表真实审核接口已经提供。 */
function source(id: string, templateId = "T1"): AnnotationSource {
  return {
    id,
    sampleId: "sha-long-id",
    templateId,
    projectId: `P-${id}`,
    projectName: `项目${id}`,
    status: "passed",
    compatible: true,
    labels: [],
  };
}
beforeEach(() => {
  fixture.available = true;
  fixture.sources = [];
  fixture.templates.mockResolvedValue([
    { value: "T1", label: "车辆模版" },
    { value: "T2", label: "其他模版" },
  ]);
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
describe("继承标注来源展示", () => {
  it("真实来源未接入时禁用开关，只显示能力提示且不请求模版", async () => {
    fixture.available = false;
    const { container, selected } = await mount(["sha-long-id"]);
    expect(
      container.querySelector<HTMLButtonElement>('[role="switch"]')!.disabled,
    ).toBe(true);
    expect(container.textContent).toContain("标注来源尚未接入");
    expect(container.textContent).not.toContain("0 张可继承");
    expect(container.textContent).not.toContain("sha-long-id");
    expect(fixture.templates).not.toHaveBeenCalled();
    expect(selected.value.enabled).toBe(false);
  });
  it("唯一结果自动关联模版与来源，缺失项仅计数", async () => {
    fixture.sources = [source("a")];
    const { container, selected } = await mount(["sha-long-id", "missing"]);
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await nextTick();
    expect(selected.value).toMatchObject({
      enabled: true,
      templateId: "T1",
      projectIds: ["P-a"],
    });
    expect(container.textContent).toContain("车辆模版");
    expect(container.textContent).toContain(
      "1 张可继承 · 1 张保持待标注 · 0 张待选择结果",
    );
    expect(container.querySelectorAll(".ant-select")).toHaveLength(0);
    expect(container.textContent).not.toContain("missing");
    expect(container.textContent).not.toContain("sha-long-id");
    expect(fixture.ready).toHaveBeenLastCalledWith(true);
  });
  it("同图多份结果显示文件名及缩略图，明确选择后才能提交", async () => {
    fixture.sources = [source("a"), source("b")];
    const { container, selected } = await mount(["sha-long-id"]);
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await nextTick();
    expect(container.textContent).toContain("vehicle.jpg");
    expect(container.querySelector('img[alt="vehicle.jpg"]')).not.toBeNull();
    expect(container.textContent).not.toContain("sha-long-id");
    expect(fixture.ready).toHaveBeenLastCalledWith(false);
    container
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.querySelector('.ant-select-item-option[title="项目b"]'),
      ).not.toBeNull(),
    );
    document
      .querySelector<HTMLElement>('.ant-select-item-option[title="项目b"]')!
      .click();
    await nextTick();
    expect(selected.value.choices).toEqual({ "sha-long-id": "b" });
    expect(fixture.ready).toHaveBeenLastCalledWith(true);
  });
  it("多个模版不默认采用第一项，要求选择后再统计", async () => {
    fixture.sources = [source("a"), source("b", "T2")];
    const { container, selected } = await mount(["sha-long-id"]);
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await nextTick();
    expect(selected.value.templateId).toBe("");
    expect(container.textContent).toContain("目标标签模版");
    expect(container.textContent).not.toContain("张可继承");
    expect(fixture.ready).toHaveBeenLastCalledWith(false);
  });
});
