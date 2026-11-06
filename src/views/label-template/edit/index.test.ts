import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";
import {
  getLabelTemplateDetailApi,
  getLabelTemplateModelLabelsApi,
  getLabelTemplateToolsApi,
  saveLabelTemplateApi,
} from "@/api/label-template";
import type { LabelTemplateDetail } from "@/types/label-template";
import { i18n } from "@/locales";
import TemplateEdit from "./index.vue";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/router", () => ({ toLogin: vi.fn() }));
vi.mock("vue-router", () => ({
  useRoute: () => ({
    params: { id: "1" },
    fullPath: "/label-template/1/edit",
  }),
  useRouter: () => ({ push: routerPush }),
}));
vi.mock("@/api/label-template", () => ({
  getLabelTemplateDetailApi: vi.fn(),
  getLabelTemplateToolsApi: vi.fn(),
  getLabelTemplateModelLabelsApi: vi.fn(),
  saveLabelTemplateApi: vi.fn(),
}));

const cleanup: Array<() => void> = [];
const detail: LabelTemplateDetail = {
  id: "1",
  name: "JSON交互模板",
  description: "不可编辑描述",
  categoryId: "1",
  categoryName: "图像",
  typeId: "1",
  typeName: "矩形框",
  creatorName: "测试",
  modelMatched: false,
  labels: [
    { id: "101", name: "目标", toolId: "1", color: "#1677ff", properties: [] },
  ],
  globalLabels: [],
  actionSegments: [],
  mappings: [],
};

/** 挂载真实页面和 Ant 控件，覆盖模式按钮及页面保存事件的实际连接。 */
async function mountPage() {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(TemplateEdit).use(i18n);
  app.mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
  });
  await vi.waitFor(() =>
    expect(host.querySelector('input[value="json"]')).not.toBeNull(),
  );
  return host;
}

/** 通过原生输入事件更新文本，确保不是绕过页面绑定直接改 composable 状态。 */
async function fillJson(host: HTMLElement, value: string) {
  const input = host.querySelector<HTMLTextAreaElement>("textarea")!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

/** 使用用户可见按钮文案定位保存，避免依赖内部方法或组件层级。 */
function saveButton(host: HTMLElement) {
  return Array.from(host.querySelectorAll("button")).find(
    (button) => button.textContent?.replace(/\s/g, "") === "确认",
  )!;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(message, "error");
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  vi.mocked(getLabelTemplateDetailApi).mockResolvedValue({ ...detail });
  vi.mocked(getLabelTemplateToolsApi).mockResolvedValue([
    { id: "1", name: "矩形框" },
  ]);
  vi.mocked(saveLabelTemplateApi).mockImplementation(async (_id, input) => ({
    ...detail,
    ...input,
  }));
});
afterEach(() => {
  cleanup.splice(0).forEach((unmount) => unmount());
  message.destroy();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("JSON 模式页面交互", () => {
  it("全局标签不显示工具输入且无需工具即可保存，自定义标签仍显示工具", async () => {
    const globalDetail = structuredClone(detail);
    globalDetail.globalLabels = [
      { id: "102", name: "全局信息", properties: [] },
    ];
    vi.mocked(getLabelTemplateDetailApi).mockResolvedValueOnce(globalDetail);
    const host = await mountPage();
    expect(host.querySelector('[aria-label="标注工具"]')).not.toBeNull();
    const globalTab = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes("全局标签"))!;
    globalTab.click();
    await nextTick();
    expect(host.querySelector('[aria-label="标注工具"]')).toBeNull();
    expect(
      host.querySelector<HTMLInputElement>('input[aria-label="标签名称"]')!
        .value,
    ).toBe("全局信息");
    saveButton(host).click();
    await vi.waitFor(() => expect(saveLabelTemplateApi).toHaveBeenCalledOnce());
    const savedGlobal =
      vi.mocked(saveLabelTemplateApi).mock.calls[0]![1].globalLabels[0]!;
    expect(savedGlobal).not.toHaveProperty("toolId");
    expect(savedGlobal).not.toHaveProperty("toolName");
    await vi.waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith({ name: "label-template" }),
    );
  });

  it("模型匹配页只展示自定义标签，不展示全局标签", async () => {
    const matchingDetail = structuredClone(detail);
    matchingDetail.modelMatched = true;
    matchingDetail.globalLabels = [
      { id: "102", name: "全局信息", properties: [] },
    ];
    vi.mocked(getLabelTemplateDetailApi).mockResolvedValueOnce(matchingDetail);
    vi.mocked(getLabelTemplateModelLabelsApi).mockResolvedValueOnce([
      { id: "501", name: "车辆" },
    ]);
    const host = await mountPage();
    const modelTab = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes("模型标签"))!;
    modelTab.click();
    await vi.waitFor(() =>
      expect(host.querySelector(".mme-name")?.textContent).toContain("目标"),
    );
    expect(host.querySelectorAll(".mme-name")).toHaveLength(1);
    expect(host.textContent).not.toContain("全局信息");
  });

  it("具身智能隐藏模型标签，并按操作片段、画面对象、整段语义展示文案", async () => {
    const embodied = structuredClone(detail);
    embodied.typeId = "30";
    embodied.labels = [
      {
        id: "201",
        name: "商品",
        toolId: "1",
        color: "#0070c0",
        properties: [],
      },
    ];
    embodied.globalLabels = [{ id: "202", name: "任务目标", properties: [] }];
    embodied.actionSegments = [{ id: "203", name: "定位商品", properties: [] }];
    vi.mocked(getLabelTemplateDetailApi).mockResolvedValueOnce(embodied);
    const host = await mountPage();
    const tabText = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).map((tab) => tab.textContent?.replace(/\s/g, ""));
    expect(tabText).toEqual(["操作片段", "画面对象", "整段语义"]);
    expect(host.textContent).toContain("动作类别");
    expect(host.textContent).toContain("新增动作类别");
    expect(host.textContent).toContain(
      "定义操作片段可选的动作，每类动作独立维护属性与选项",
    );
    expect(host.textContent).toContain("动作信息");
    expect(host.textContent).toContain("动作名称");
    expect(host.textContent).toContain("动作属性");
    expect(host.textContent).toContain(
      "标注该动作的操作主体、结果、描述及专属信息",
    );
    expect(host.querySelector('[aria-label="标注工具"]')).toBeNull();
    const objectTab = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes("画面对象"))!;
    objectTab.click();
    await nextTick();
    expect(host.textContent).toContain("对象类别");
    expect(host.textContent).toContain("新增对象类别");
    expect(host.textContent).toContain("对象信息");
    expect(host.textContent).toContain("对象类别名称");
    expect(host.querySelector('[aria-label="关键帧绘制"]')).not.toBeNull();
    expect(host.textContent).toContain("对象框颜色");
    expect(host.textContent).toContain("对象属性");
    const semanticTab = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.includes("整段语义"))!;
    semanticTab.click();
    await nextTick();
    expect(host.textContent).toContain("语义标签");
    expect(host.textContent).toContain("新增语义标签");
    expect(host.textContent).toContain("语义信息");
    expect(host.textContent).toContain("语义标签名称");
    expect(host.textContent).toContain("整段属性");
    expect(host.querySelector('[aria-label="关键帧绘制"]')).toBeNull();
    expect(host.querySelector('[aria-label="标注工具"]')).toBeNull();
  });

  it("保存请求失败保留详情页，不返回列表", async () => {
    vi.mocked(saveLabelTemplateApi).mockRejectedValueOnce(
      new Error("保存失败"),
    );
    const host = await mountPage();
    saveButton(host).click();
    await vi.waitFor(() =>
      expect(message.error).toHaveBeenCalledWith("保存失败"),
    );
    expect(routerPush).not.toHaveBeenCalled();
    expect(
      host.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')!
        .value,
    ).toBe(detail.name);
  });

  it("表单配置无法转换时留在编辑模式并展示字段错误", async () => {
    const invalid = structuredClone(detail);
    invalid.labels[0]!.properties = [
      {
        id: "201",
        name: "速度",
        type: "number",
        required: false,
        readonly: false,
        defaultValue: Infinity,
      },
    ];
    vi.mocked(getLabelTemplateDetailApi).mockResolvedValueOnce(invalid);
    const host = await mountPage();
    host.querySelector<HTMLInputElement>('input[value="json"]')!.click();
    await vi.waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        expect.stringContaining(
          "$.labels[0].attributes[0].config.defaultValue",
        ),
      ),
    );
    expect(host.textContent).not.toContain(
      "$.labels[0].attributes[0].config.defaultValue",
    );
    expect(
      host.querySelector<HTMLInputElement>('input[value="edit"]')!.checked,
    ).toBe(true);
    expect(host.querySelector("textarea")).toBeNull();
    expect(saveLabelTemplateApi).not.toHaveBeenCalled();
  });

  it("点击模式按钮显示可编辑 JSON，改名后切回同一表单且不自动保存", async () => {
    const host = await mountPage();
    host.querySelector<HTMLInputElement>('input[value="json"]')!.click();
    await nextTick();
    const text = host.querySelector<HTMLTextAreaElement>("textarea")!.value;
    expect(
      host.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')!
        .disabled,
    ).toBe(true);
    await fillJson(host, text.replace("JSON交互模板", "从JSON修改"));
    host.querySelector<HTMLInputElement>('input[value="edit"]')!.click();
    await vi.waitFor(() => expect(host.querySelector("textarea")).toBeNull());
    expect(
      host.querySelector<HTMLInputElement>('input[aria-label="模板名称"]')!
        .value,
    ).toBe("从JSON修改");
    expect(saveLabelTemplateApi).not.toHaveBeenCalled();
  });

  it("语法错误保持 JSON 选中并阻止保存，修复后按 JSON 内容保存", async () => {
    const host = await mountPage();
    host.querySelector<HTMLInputElement>('input[value="json"]')!.click();
    await nextTick();
    const original = host.querySelector<HTMLTextAreaElement>("textarea")!.value;
    await fillJson(host, "{");
    host.querySelector<HTMLInputElement>('input[value="edit"]')!.click();
    await vi.waitFor(() =>
      expect(message.error).toHaveBeenCalledWith("JSON内容格式不正确"),
    );
    expect(host.textContent).not.toContain("JSON内容格式不正确");
    expect(
      host.querySelector<HTMLInputElement>('input[value="json"]')!.checked,
    ).toBe(true);
    saveButton(host).click();
    await nextTick();
    expect(message.error).toHaveBeenCalledTimes(2);
    expect(saveLabelTemplateApi).not.toHaveBeenCalled();
    expect(host.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe(
      "{",
    );
    expect(routerPush).not.toHaveBeenCalled();
    await fillJson(host, original.replace("JSON交互模板", "JSON保存成功"));
    saveButton(host).click();
    await vi.waitFor(() => expect(saveLabelTemplateApi).toHaveBeenCalledOnce());
    expect(vi.mocked(saveLabelTemplateApi).mock.calls[0]![1].name).toBe(
      "JSON保存成功",
    );
    await vi.waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith({ name: "label-template" }),
    );
    expect(
      host.querySelector<HTMLInputElement>('input[value="json"]')!.checked,
    ).toBe(true);
  });
});
