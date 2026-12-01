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
vi.mock("@/utils/export-json", () => ({
  exportJson: vi.fn(),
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
  typeCode: "IMAGE_2D",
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
    expect(host.querySelector('input[aria-label="模板名称"]')).not.toBeNull(),
  );
  return host;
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
    expect(host.querySelector('input[value="json"]')).toBeNull();
    expect(host.querySelector('[aria-label="导出模板 JSON"]')).not.toBeNull();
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

  it("数据类型 ID 为 30 但编码不是具身智能时仍展示模型标签", async () => {
    const ordinary = structuredClone(detail);
    ordinary.typeId = "30";
    ordinary.typeCode = "IMAGE_2D";
    vi.mocked(getLabelTemplateDetailApi).mockResolvedValueOnce(ordinary);
    const host = await mountPage();
    const tabText = Array.from(
      host.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).map((tab) => tab.textContent?.replace(/\s/g, ""));
    expect(tabText).toContain("模型标签");
    expect(tabText).not.toContain("操作片段");
  });

  it("具身智能隐藏模型标签，并按操作片段、画面对象、整段语义展示文案", async () => {
    const embodied = structuredClone(detail);
    embodied.typeId = "12";
    embodied.typeCode = "IMAGE_EMBODIED_INTELLIGENCE_DESIGNER";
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
    expect(host.querySelector('input[value="json"]')).toBeNull();
    const nameInput = host.querySelector<HTMLInputElement>(
      'input[aria-label="模板名称"]',
    )!;
    nameInput.value = "具身导出";
    nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    host
      .querySelector<HTMLButtonElement>('[aria-label="导出模板 JSON"]')!
      .click();
    const { exportJson } = await import("@/utils/export-json");
    expect(exportJson).toHaveBeenCalledWith({
      fileName: "具身导出",
      data: expect.objectContaining({
        templateName: "具身导出",
        dataTypeId: 12,
        dataTypeCode: "IMAGE_EMBODIED_INTELLIGENCE_DESIGNER",
        labels: expect.arrayContaining([
          expect.objectContaining({
            labelName: "定位商品",
            labelType: "ACTION_SEGMENT",
          }),
        ]),
      }),
    });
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

  it("无法转换成 JSON 时提示错误并留在编辑页，不触发下载", async () => {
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
    host
      .querySelector<HTMLButtonElement>('[aria-label="导出模板 JSON"]')!
      .click();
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
    const { exportJson } = await import("@/utils/export-json");
    expect(exportJson).not.toHaveBeenCalled();
    expect(saveLabelTemplateApi).not.toHaveBeenCalled();
  });
});
