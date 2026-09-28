import {
  createApp,
  defineComponent,
  h,
  nextTick,
  reactive,
  ref,
  type Component,
} from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { Scenario, ScenarioRuleStatus } from "@/api/scenario";
import type {
  ProjectDataSourceForm,
  ProjectFormDraft,
  ProjectModalMode,
  ProjectSceneForm,
  ProjectStepExpose,
} from "../types";
import ProjectBasicInfoStep from "./ProjectBasicInfoStep.vue";
import ProjectSceneStep from "./ProjectSceneStep.vue";
import ProjectDataSourceStep from "./ProjectDataSourceStep.vue";

const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  detail: vi.fn(),
  initializeTypes: vi.fn(),
  initializeScenes: vi.fn(),
  initializeDatasets: vi.fn(),
  types: {
    status: "initialized",
    annotationTypes: [
      { annotationTypeId: 1, annotationTypeName: "type one" },
      { annotationTypeId: 2, annotationTypeName: "type two" },
    ],
  },
  scenes: {
    status: "initialized",
    scenarios: [
      { sceneId: 11, sceneName: "scene one", annotationTypeId: 1 },
      { sceneId: 22, sceneName: "scene two", annotationTypeId: 2 },
    ],
  },
  datasets: {
    status: "initialized",
    datasets: [{ id: 3, name: "dataset", dataType: "IMAGE", itemCount: 11 }],
  },
}));
vi.mock("@/api/member-management", () => ({ getMemberListApi: mocks.owner }));
vi.mock("@/api/scenario", () => ({ getScenarioDetailApi: mocks.detail }));
vi.mock("@/stores/annotation-type", () => ({
  useAnnotationTypeStore: () => ({
    ...mocks.types,
    initialize: mocks.initializeTypes,
  }),
}));
vi.mock("@/stores/scenario", async () => {
  const { reactive } = await import("vue");
  return {
    useScenarioStore: () =>
      Object.assign(reactive(mocks.scenes), {
        initialize: mocks.initializeScenes,
      }),
  };
});
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({
    ...mocks.datasets,
    initialize: mocks.initializeDatasets,
  }),
}));

const unmounts: Array<() => void> = [];
/** 每个用例使用独立业务草稿，避免配置在测试之间共享。 */
function draft(): ProjectFormDraft {
  return {
    basic: {
      projectName: "project",
      projectDesc: "",
      deadline: "2099-01-01",
      ownerUserId: 9,
    },
    scene: { annotationTypeId: 1, sceneId: 11 },
    members: { annotatorUserIds: [], qualityUserIds: {} },
    dataSource: {
      datasetId: 3,
      dataType: "IMAGE",
      batchSize: 5,
      iterationEnabled: false,
      iterationConfig: { targetAccuracy: undefined, maxRounds: undefined },
    },
  };
}
/** 等待配置请求和 Vue 表单项注册完成。 */
async function settle(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}
/** 通过真实组件及其公开校验接口测试，而不依赖 Vue 源码文本。 */
function mount<T extends object>(
  component: Component,
  model: T,
  section?: string,
) {
  const value = ref(model);
  const mode = ref<ProjectModalMode>("create");
  const exposed = ref<ProjectStepExpose<T>>();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(
    defineComponent({
      setup: () => () =>
        h(component, {
          ref: exposed,
          mode: mode.value,
          modelValue: value.value,
          draft: draft(),
          section,
          "onUpdate:modelValue": (next: T) => {
            value.value = next;
          },
        }),
    }),
  );
  app.use(i18n);
  app.mount(host);
  unmounts.push(() => {
    app.unmount();
    host.remove();
  });
  return { host, value, mode, exposed };
}
/** 为异步响应次序测试创建最小合法场景详情。 */
function scene(sceneId: number, annotationTypeId: number): Scenario {
  return {
    sceneId,
    annotationTypeId,
    sceneName: `scene ${sceneId}`,
    sceneDesc: "",
    qualityPlanId: 1,
    qualityPlanName: "quality",
    annotationTypeName: "type",
    labelModelMappings: [],
    ruleMappings: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.scenes.scenarios = [
    { sceneId: 11, sceneName: "scene one", annotationTypeId: 1 },
    { sceneId: 12, sceneName: "scene alternate", annotationTypeId: 1 },
    { sceneId: 22, sceneName: "scene two", annotationTypeId: 2 },
  ];
  mocks.owner.mockResolvedValue({ list: [{ id: 9, userName: "manager" }] });
  mocks.initializeTypes.mockResolvedValue(undefined);
  mocks.initializeScenes.mockResolvedValue(undefined);
  mocks.initializeDatasets.mockResolvedValue(undefined);
  mocks.detail.mockResolvedValue(scene(11, 1));
  mocks.datasets.status = "initialized";
  mocks.datasets.datasets = [
    { id: 3, name: "dataset", dataType: "IMAGE", itemCount: 11 },
  ];
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  vi.unstubAllGlobals();
});

describe("项目表单分区", () => {
  /** 通过真实下拉菜单选择类型，覆盖用户事件及父草稿同步。 */
  async function selectType(host: HTMLElement, name: string): Promise<void> {
    host
      .querySelector(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await settle();
    const option = Array.from(
      document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ).find((item) => item.title === name);
    expect(option).toBeDefined();
    option?.click();
    await settle();
  }

  it("选择类型默认首个场景，切换后替换旧场景，无候选清空", async () => {
    mocks.detail.mockImplementation((id: string) =>
      Promise.resolve(scene(Number(id), id === "22" ? 2 : 1)),
    );
    const current = mount<ProjectSceneForm>(ProjectSceneStep, {
      annotationTypeId: undefined,
      sceneId: undefined,
    });
    await settle();
    await selectType(current.host, "type one");
    await vi.waitFor(() => expect(current.value.value.sceneId).toBe(11));
    await selectType(current.host, "type two");
    await vi.waitFor(() => expect(current.value.value.sceneId).toBe(22));
    reactive(mocks.scenes).scenarios = [];
    await selectType(current.host, "type one");
    expect(current.value.value.sceneId).toBeUndefined();
    expect(current.host.textContent).not.toContain("scene 22");
  });

  it("候选延迟加载时先清空，完成后仅选择当前类型的首项", async () => {
    const current = mount<ProjectSceneForm>(ProjectSceneStep, draft().scene);
    await settle();
    let finish: () => void = () => undefined;
    mocks.initializeScenes.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    await selectType(current.host, "type two");
    expect(current.value.value.sceneId).toBeUndefined();
    await selectType(current.host, "type one");
    await vi.waitFor(() => expect(current.value.value.sceneId).toBe(11));
    finish();
    await settle();
    expect(current.value.value).toEqual({ annotationTypeId: 1, sceneId: 11 });
  });

  it("初始化不覆盖手动选择的非首项场景", async () => {
    mocks.detail.mockResolvedValue(scene(12, 1));
    const current = mount<ProjectSceneForm>(ProjectSceneStep, {
      annotationTypeId: 1,
      sceneId: 12,
    });
    await settle();
    expect(current.value.value.sceneId).toBe(12);
  });

  it.each<{ statuses: ScenarioRuleStatus[] | null }>([
    { statuses: ["ENABLED", "DISABLED"] },
    { statuses: ["DISABLED"] },
    { statuses: [] },
    { statuses: null },
  ])("场景卡片隐藏禁用规则并正确展示空态：$statuses", async ({ statuses }) => {
    const ruleMappings =
      statuses?.map((status, id) => ({
        id,
        sceneId: 11,
        ruleId: id,
        ruleName: `规则 ${status}`,
        status,
        ruleDescription: "",
      })) ?? null;
    mocks.detail.mockResolvedValue({ ...scene(11, 1), ruleMappings });
    const current = mount<ProjectSceneForm>(ProjectSceneStep, draft().scene);
    await settle();
    const rules = current.host.querySelectorAll(".psc-group")[1];
    expect(rules?.textContent).not.toContain("规则 DISABLED");
    if (ruleMappings?.some((item) => item.status === "ENABLED")) {
      expect(rules?.textContent).toContain("规则 ENABLED");
      expect(rules?.querySelector("em")).toBeNull();
    } else {
      // 全部禁用与原始空集合均显示相同空态，避免留下空白规则行。
      expect(rules?.querySelector("em")?.textContent).toBe(
        i18n.global.t("projectManagement.modal.scene.detailEmpty"),
      );
    }
  });

  it("确认切为只读后仍拒绝过去截止日期", async () => {
    const current = mount(ProjectBasicInfoStep, {
      ...draft().basic,
      deadline: "2000-01-01",
    });
    current.mode.value = "view";
    await settle();
    await expect(current.exposed.value?.validate()).rejects.toThrow();
  });

  it.each([undefined, 0, -1, 1.5])(
    "批次大小 %s 无效时隐藏任务估算",
    async (batchSize) => {
      const current = mount<ProjectDataSourceForm>(
        ProjectDataSourceStep,
        { ...draft().dataSource, batchSize },
        "data",
      );
      await settle();
      expect(current.host.querySelector('[role="status"]')).toBeNull();
    },
  );

  it("输入即时输出快照且不直接修改父级原始对象", async () => {
    const original = Object.freeze(draft().basic);
    const current = mount(ProjectBasicInfoStep, original);
    await settle();
    const input = current.host.querySelector<HTMLInputElement>("input");
    expect(input).not.toBeNull();
    if (!input) throw new Error("missing project name input");
    input.value = "changed project";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(current.value.value.projectName).toBe("changed project");
    expect(original.projectName).toBe("project");
  });

  it("基础配置不加载或校验负责人，负责人由团队成员区统一选择", async () => {
    const basic = mount(ProjectBasicInfoStep, {
      ...draft().basic,
      ownerUserId: undefined,
    });
    await settle();
    expect(mocks.owner).not.toHaveBeenCalled();
    await expect(basic.exposed.value?.validate()).resolves.toBeUndefined();
    expect(basic.exposed.value?.getForm().ownerUserId).toBeUndefined();
  });

  it("父草稿更新负责人后立即编辑名称，保留最新负责人", async () => {
    const current = mount(ProjectBasicInfoStep, draft().basic);
    await settle();
    const input = current.host.querySelector<HTMLInputElement>("input");
    if (!input) throw new Error("未找到项目名称输入框");
    // 模拟成员区更新同一父草稿，不等待基础配置的监听器同步旧快照。
    current.value.value.ownerUserId = 10;
    expect(current.exposed.value?.getForm().ownerUserId).toBe(10);
    input.value = "新项目名称";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(current.value.value.ownerUserId).toBe(10);
    await settle();
    expect(current.value.value.projectName).toBe("新项目名称");
    expect(current.exposed.value?.getForm().ownerUserId).toBe(10);
  });

  it("场景快速切换时只接受最新详情", async () => {
    let resolveOld: ((value: Scenario) => void) | undefined;
    mocks.detail
      .mockImplementationOnce(
        () =>
          new Promise<Scenario>((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce(scene(22, 2));
    const current = mount<ProjectSceneForm>(ProjectSceneStep, draft().scene);
    current.value.value = { annotationTypeId: 2, sceneId: 22 };
    await settle();
    expect(current.host.textContent).toContain("scene 22");
    resolveOld?.(scene(11, 1));
    await settle();
    expect(current.host.textContent).toContain("scene 22");
    await expect(current.exposed.value?.validate()).resolves.toBeUndefined();
  });

  it("迭代配置关闭可空，启用时拒绝100、接受99，开关保留参数", async () => {
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      draft().dataSource,
      "iteration",
    );
    await settle();
    await expect(current.exposed.value?.validate()).resolves.toBeUndefined();
    current.value.value = {
      ...current.value.value,
      iterationEnabled: true,
      iterationConfig: { targetAccuracy: 100, maxRounds: 5 },
    };
    await settle();
    await expect(current.exposed.value?.validate()).rejects.toBeDefined();
    current.value.value = {
      ...current.value.value,
      iterationConfig: { targetAccuracy: 99, maxRounds: 5 },
    };
    await settle();
    await expect(current.exposed.value?.validate()).resolves.toBeUndefined();
    current.host.querySelector<HTMLButtonElement>("[role=switch]")?.click();
    await settle();
    expect(current.value.value.iterationEnabled).toBe(false);
    expect(current.value.value.iterationConfig).toEqual({
      targetAccuracy: 99,
      maxRounds: 5,
    });
  });

  it("准确度输入100保留输入值并显示小于100的校验提示", async () => {
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      {
        ...draft().dataSource,
        iterationEnabled: true,
        iterationConfig: { targetAccuracy: 99, maxRounds: 5 },
      },
      "iteration",
    );
    await settle();
    const accuracyInput = current.host.querySelectorAll<HTMLInputElement>(
      ".ant-input-number-input",
    )[0];
    if (!accuracyInput) throw new Error("missing accuracy input");
    accuracyInput.value = "100";
    accuracyInput.dispatchEvent(new Event("input", { bubbles: true }));
    accuracyInput.dispatchEvent(new Event("change", { bubbles: true }));
    accuracyInput.dispatchEvent(new Event("blur", { bubbles: true }));
    await settle();
    expect(current.value.value.iterationConfig.targetAccuracy).toBe(100);
    await expect(current.exposed.value?.validate()).rejects.toBeDefined();
    await vi.waitFor(() =>
      expect(
        current.host.querySelector(".ant-form-item-explain-error"),
      ).not.toBeNull(),
    );
    expect(
      current.host.querySelector(".ant-form-item-explain-error")?.textContent,
    ).toBe(
      i18n.global.t("projectManagement.modal.dataSource.accuracyRequired"),
    );

    accuracyInput.value = "99";
    accuracyInput.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(current.value.value.iterationConfig.targetAccuracy).toBe(99);
    await expect(current.exposed.value?.validate()).resolves.toBeUndefined();
    await vi.waitFor(() =>
      expect(
        current.host.querySelector(".ant-form-item-explain-error"),
      ).toBeNull(),
    );
  });

  it("数据分区横向展示真实类型和批次详情，已失效数据集隐藏详情并阻止提交", async () => {
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      draft().dataSource,
      "data",
    );
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[0]?.textContent).toBe(
      "IMAGE",
    );
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "总样本：11；预计批次：3",
    );
    expect(current.exposed.value?.getForm().dataType).toBe("IMAGE");
    await expect(current.exposed.value?.validate()).resolves.toBeUndefined();
    current.value.value = { ...current.value.value, datasetId: 999 };
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "",
    );
    await expect(current.exposed.value?.validate()).rejects.toThrow();
  });

  it("按原型示例向上取整并随每批样本数输入即时更新", async () => {
    mocks.datasets.datasets[0].itemCount = 20000;
    mocks.datasets.datasets[0].dataType = "DICOM";
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      { ...draft().dataSource, batchSize: 123 },
      "data",
    );
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[0]?.textContent).toBe(
      "DICOM",
    );
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "总样本：20000；预计批次：163",
    );
    const input = current.host.querySelector<HTMLInputElement>(
      ".ant-input-number-input",
    );
    if (!input) throw new Error("missing batch size input");
    input.value = "100";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "总样本：20000；预计批次：200",
    );
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "",
    );
  });

  it("未选数据集不显示估算，数据类型缺失仍阻止提交", async () => {
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      { ...draft().dataSource, datasetId: undefined, dataType: "" },
      "data",
    );
    await settle();
    expect(
      current.host.querySelectorAll(".pds-value")[0]?.textContent,
    ).toContain("选择数据集后自动带出");
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "",
    );
    current.value.value = { ...current.value.value, datasetId: 3 };
    await settle();
    await expect(current.exposed.value?.validate()).rejects.toThrow(
      i18n.global.t("projectManagement.modal.dataSource.dataTypeRequired"),
    );
  });

  it("真实零样本显示零任务", async () => {
    mocks.datasets.datasets[0].itemCount = 0;
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      draft().dataSource,
      "data",
    );
    await settle();
    expect(current.host.querySelectorAll(".pds-value")[0]?.textContent).toBe(
      "IMAGE",
    );
    expect(current.host.querySelectorAll(".pds-value")[1]?.textContent).toBe(
      "总样本：0；预计批次：0",
    );
  });

  it("数据集加载失败不能通过校验并展示重试入口", async () => {
    mocks.datasets.status = "uninitialized";
    mocks.initializeDatasets.mockRejectedValueOnce(new Error("offline"));
    const current = mount<ProjectDataSourceForm>(
      ProjectDataSourceStep,
      draft().dataSource,
      "data",
    );
    await settle();
    await expect(current.exposed.value?.validate()).rejects.toThrow();
    expect(current.host.querySelector(".ant-alert button")).not.toBeNull();
    current.host.querySelector<HTMLButtonElement>(".ant-alert button")?.click();
    await settle();
    expect(mocks.initializeDatasets).toHaveBeenCalledTimes(2);
  });
});
