import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import FormHeader from "@/components/Form/FormHeader.vue";
import type { Scenario } from "@/api/scenario";
import ScenarioModal from "../components/ScenarioModal.vue";
import ScenarioCreatePage from "./index.vue";

const api = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  refresh: vi.fn(),
  push: vi.fn(),
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: api.push }) }));
vi.mock("@/api/scenario", () => ({
  createScenarioApi: api.create,
  updateScenarioApi: api.update,
  getScenarioLabelModelsApi: async () => [],
}));
vi.mock("@/stores/scenario", () => ({
  useScenarioStore: () => ({ refresh: api.refresh }),
}));
vi.mock("@/stores/annotation-type", () => ({
  useAnnotationTypeStore: () => ({
    status: "initialized",
    annotationTypes: [{ annotationTypeId: 1, annotationTypeName: "图像标注" }],
  }),
}));
vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({
    status: "initialized",
    qualityPlans: [{ id: 2, name: "测试质检方案" }],
  }),
}));
vi.mock("@/stores/label", () => ({
  useLabelStore: () => ({
    status: "initialized",
    tree: [{ id: 10, nodeName: "测试标签", nodeType: "LABEL", children: [] }],
  }),
}));
vi.mock("@/stores/rule", () => ({
  useRuleStore: () => ({ status: "initialized", rules: [] }),
}));

const cleanups: Array<() => void> = [];
beforeEach(() => {
  vi.clearAllMocks();
  api.create.mockResolvedValue(true);
  api.refresh.mockResolvedValue(undefined);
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
  cleanups.splice(0).forEach((cleanup) => cleanup());
});

/** 使用真实表单和控件，仅隔离后端请求与共享配置加载。 */
async function mountPage() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ScenarioCreatePage);
  app
    .use(i18n)
    .use(Antd)
    .component("DmAppFormHeader", FormHeader)
    .provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  cleanups.push(() => {
    app.unmount();
    container.remove();
  });
  await nextTick();
  return container;
}

/** 按可见按钮文案模拟用户操作。 */
function button(container: HTMLElement, text: string) {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === text,
  )!;
}

/** 从真实下拉浮层选择配置项，避免直接修改组件内部草稿。 */
async function select(container: HTMLElement, index: number, text: string) {
  container
    .querySelectorAll(".ant-select-selector")
    [index]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() => {
    const option = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find((item) => item.textContent === text);
    expect(option).toBeDefined();
    option!.click();
  });
  await nextTick();
}

/** 补齐四项必填字段，标签仍通过树复选框关联。 */
async function fillForm(container: HTMLElement) {
  const input = container.querySelector<HTMLInputElement>("input.ant-input")!;
  input.value = "新增测试场景";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await select(container, 0, "图像标注");
  await select(container, 1, "测试质检方案");
  container.querySelector<HTMLElement>(".ant-tree-checkbox")!.click();
  await vi.waitFor(() =>
    expect(container.querySelector(".sls-card")).not.toBeNull(),
  );
}

describe("scenario create page", () => {
  it("直接展示二级页面并可取消返回，不创建记录", async () => {
    const container = await mountPage();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(button(container, "确认")).toBeDefined();
    button(container, "取消").click();
    expect(api.push).toHaveBeenCalledWith({ name: "scenario-config" });
    expect(api.create).not.toHaveBeenCalled();
  });

  it("缺少必填项时显示字段错误且不调用创建接口", async () => {
    const container = await mountPage();
    button(container, "确认").click();
    await vi.waitFor(() => {
      for (const text of [
        "请输入场景名称",
        "请选择标注类型",
        "请至少选择一个标签",
        "请选择质检方案",
      ])
        expect(container.textContent).toContain(text);
    });
    expect(api.create).not.toHaveBeenCalled();
    expect(api.push).not.toHaveBeenCalled();
  });

  it("只创建一次，提交中禁止取消，成功刷新列表并只返回一次", async () => {
    const container = await mountPage();
    await fillForm(container);
    let complete!: (value: boolean) => void;
    api.create.mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          complete = resolve;
        }),
    );
    const confirm = button(container, "确认");
    confirm.click();
    confirm.click();
    await vi.waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(button(container, "取消").disabled).toBe(true);
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sceneName: "新增测试场景",
        annotationTypeId: 1,
        qualityPlanId: 2,
        labelModels: [
          {
            labelId: 10,
            annotationType: "MANUAL",
            modelId: null,
            modelVersionId: null,
          },
        ],
      }),
    );
    complete(true);
    await vi.waitFor(() => expect(api.push).toHaveBeenCalledTimes(1));
    expect(api.refresh).toHaveBeenCalledTimes(1);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("保存失败保留草稿，可以重新确认", async () => {
    const container = await mountPage();
    await fillForm(container);
    api.create.mockRejectedValueOnce(new Error("request failed"));
    button(container, "确认").click();
    await vi.waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(button(container, "取消").disabled).toBe(false),
    );
    expect(
      container.querySelector<HTMLInputElement>("input.ant-input")?.value,
    ).toBe("新增测试场景");
    expect(api.push).not.toHaveBeenCalled();
    button(container, "确认").click();
    await vi.waitFor(() => expect(api.push).toHaveBeenCalledTimes(1));
    expect(api.create).toHaveBeenCalledTimes(2);
  });

  it("列表刷新失败仍返回列表，不将已保存的场景再次创建", async () => {
    const container = await mountPage();
    await fillForm(container);
    api.refresh.mockRejectedValueOnce(new Error("refresh failed"));
    button(container, "确认").click();
    await vi.waitFor(() => expect(api.push).toHaveBeenCalledTimes(1));
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });

  it("编辑仍展示弹窗并回显已有场景，取消不创建记录", async () => {
    const scenario: Scenario = {
      sceneId: 3,
      sceneName: "已有场景",
      sceneDesc: "已有说明",
      annotationTypeId: 1,
      annotationTypeName: "图像标注",
      qualityPlanId: 2,
      qualityPlanName: "测试质检方案",
      labelModelMappings: [],
      ruleMappings: [],
    };
    const close = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(ScenarioModal, {
      open: true,
      mode: "edit",
      scenario,
      "onUpdate:open": close,
    });
    app.use(i18n).use(Antd).component("DmAppFormHeader", FormHeader);
    app.mount(container);
    cleanups.push(() => {
      app.unmount();
      container.remove();
    });
    await vi.waitFor(() => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(
        dialog!.querySelector<HTMLInputElement>("input.ant-input")?.value,
      ).toBe("已有场景");
    });
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    button(dialog, "取消").click();
    expect(close).toHaveBeenCalledWith(false);
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });
});
