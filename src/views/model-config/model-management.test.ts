/* eslint-disable vue/one-component-per-file */
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  onMounted,
  ref,
  type App,
} from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";

import zhCN from "@/locales/messages/zh-CN";
import type { ModelRecord } from "./types";
import type { SearchSettings } from "@/api/semantic-search/types";

const searchMocks = vi.hoisted(() => ({
  admin: false,
  load: vi.fn(),
  save: vi.fn(),
}));

const modelCardMock = vi.hoisted(() => ({
  records: null as Record<string, boolean | null> | null,
}));

vi.mock("@/api/mock-storage", async (original) => ({
  ...(await original<typeof import("@/api/mock-storage")>()),
  readMockStorage: vi.fn(async () => modelCardMock.records),
  compareAndSwapMockStorage: vi.fn(
    async (
      _key: string,
      _previous: typeof modelCardMock.records,
      next: typeof modelCardMock.records,
    ) => {
      modelCardMock.records = next;
      return true;
    },
  ),
}));

vi.mock("@/api/semantic-search", async (original) => ({
  ...(await original<typeof import("@/api/semantic-search")>()),
  loadSearchState: searchMocks.load,
  saveSettings: searchMocks.save,
}));

vi.mock("@/views/search-settings/useSearchSettingsAccess", () => ({
  useSearchSettingsAccess: () => ({
    admin: ref(searchMocks.admin),
    role: ref("R0"),
    permissions: ref([]),
  }),
}));

const {
  createModelConfigApi,
  deleteModelConfigApi,
  getAssociatedModelLabelIdsApi,
  getLabelTreeNodeListApi,
  getModelConfigDetailApi,
  getModelConfigPageApi,
  updateModelConfigApi,
  validateConnectForm,
} = vi.hoisted(() => ({
  createModelConfigApi: vi.fn(),
  deleteModelConfigApi: vi.fn(),
  getAssociatedModelLabelIdsApi: vi.fn(),
  getLabelTreeNodeListApi: vi.fn(),
  getModelConfigDetailApi: vi.fn(),
  getModelConfigPageApi: vi.fn(),
  updateModelConfigApi: vi.fn(),
  validateConnectForm: vi.fn(),
}));

vi.mock("ant-design-vue/es", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue/es")>();
  const { defineComponent: defineTestComponent, h: render } = await import(
    "vue"
  );
  return {
    ...actual,
    Form: defineTestComponent({
      name: "AFormTestStub",
      setup(_, { expose, slots }) {
        expose({ validate: validateConnectForm });
        return () => render("form", slots.default?.());
      },
    }),
    FormItem: defineTestComponent({
      name: "AFormItemTestStub",
      props: {
        label: { type: String, default: "" },
        required: { type: Boolean, default: false },
      },
      setup(props, { slots }) {
        return () =>
          render(
            "label",
            { class: { "ant-form-item-required": props.required } },
            [
              render("span", { class: "form-item-label" }, props.label),
              slots.default?.(),
            ],
          );
      },
    }),
  };
});

vi.mock("@/api/model-config", () => ({
  createModelConfigApi,
  deleteModelConfigApi,
  getAssociatedModelLabelIdsApi,
  getModelConfigDetailApi,
  getModelConfigPageApi,
  updateModelConfigApi,
}));

vi.mock("@/api/label", () => ({ getLabelTreeNodeListApi }));

import ConnectModelModal from "./components/ConnectModelModal.vue";
import { CONNECT_MODEL_DESIGNER_OPTIONS } from "./designer-options";
import EditModelModal, {
  type EditModelForm,
} from "./components/EditModelModal.vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import ModelManagement from "./index.vue";

const fixture: ModelRecord = {
  apiKey: "secret",
  confidence: "0.93",
  description: "甲状腺结节预标注",
  endpoint: "https://model.example/predict",
  key: 7,
  labels: [
    {
      outputLabelName: "nodule",
      platformLabelId: 19,
      platformLabelName: "甲状腺结节",
    },
  ],
  name: "ThyroidNet",
  protocol: "HTTP JSON",
  selfIterationEnabled: true,
  selfIterationSupported: true,
  status: "ready",
  updatedAt: "2026-09-20 10:30:00",
  version: "v1.2.0",
};

const backendFixture = {
  accuracy: 0.93,
  apiEndpoint: fixture.endpoint,
  apiKey: fixture.apiKey,
  apiProtocol: "HTTP_JSON",
  createdAt: "2026-09-01 09:15:00",
  createdBy: 1,
  latestVersionId: 12,
  labels: fixture.labels,
  modelDesc: fixture.description,
  modelId: fixture.key,
  modelName: fixture.name,
  selfIterationEnabled: true,
  selfIterationSupported: true,
  status: "ENABLED",
  updatedAt: "2026-09-20 10:30:00",
  updatedBy: 1,
  versionNo: fixture.version,
};

const mountedApps: App[] = [];

function mount(component: Parameters<typeof createApp>[0]): HTMLDivElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(component);
  app.use(createPinia());
  app.use(
    createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/", component }],
    }),
  );
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);
  mountedApps.push(app);
  return container;
}

async function flushUi(): Promise<void> {
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** 以用户操作打开下拉列表并选择开启。 */
async function filterEnabledModels(container: HTMLElement): Promise<void> {
  container
    .querySelector(".mlp-iteration-filter .ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  await nextTick();
  document.body
    .querySelector<HTMLElement>('.ant-select-item-option[title="开启"]')!
    .click();
  await flushUi();
}

beforeEach(() => {
  searchMocks.admin = false;
  modelCardMock.records = null;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      addEventListener: vi.fn(),
      addListener: vi.fn(),
      dispatchEvent: vi.fn(),
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  getAssociatedModelLabelIdsApi.mockResolvedValue([]);
  getLabelTreeNodeListApi.mockResolvedValue([]);
  validateConnectForm.mockResolvedValue(undefined);
  getModelConfigPageApi.mockImplementation(
    async (params: { pageNo?: number; pageSize?: number }) => ({
      list: [backendFixture],
      pageNo: params.pageNo ?? 1,
      pageSize: params.pageSize ?? 10,
      total: 1,
    }),
  );
});

afterEach(() => {
  mountedApps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("model management list", () => {
  it("shows saved cards before supplemental configuration and then restores merged pagination", async () => {
    searchMocks.admin = true;
    const search = Promise.withResolvers<{ settings: SearchSettings }>();
    searchMocks.load.mockReturnValue(search.promise);
    const container = mount(ModelManagement);
    await vi.waitFor(() => {
      expect(container.textContent).toContain(fixture.name);
      expect(container.textContent).toContain(fixture.description);
      expect(container.querySelector('[role="switch"]')).toBeNull();
      expect(container.querySelector(".mlp-pagination")).toBeNull();
    });
    search.resolve({
      settings: {
        endpoint: "https://example.test/vector",
        model: "Saved vector model",
        threshold: 0.64,
        historyDays: 45,
        connections: [],
      },
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("Saved vector model");
      expect(container.querySelector(".mlp-pagination")).not.toBeNull();
      expect(
        container.querySelector('[role="switch"][aria-checked="true"]'),
      ).not.toBeNull();
    });
    expect(getModelConfigPageApi).toHaveBeenCalledTimes(1);
  });
  it("renders all model cards when a model record has no name", async () => {
    getModelConfigPageApi.mockResolvedValueOnce({
      list: [
        { ...backendFixture, modelId: 8, modelName: null },
        backendFixture,
      ],
      pageNo: 1,
      pageSize: 10,
      total: 2,
    });
    const container = mount(ModelManagement);
    await vi.waitFor(() => {
      const names = [...container.querySelectorAll("h4")].map((heading) =>
        heading.textContent?.trim(),
      );
      expect(names).toEqual(["-", fixture.name]);
    });
  });

  it("saves only the selected search model's switch and retains its state on failure", async () => {
    searchMocks.admin = true;
    const initial: SearchSettings = {
      endpoint: "https://example.test/vector",
      model: "vector",
      threshold: 0.64,
      historyDays: 45,
      connections: [],
      generation: { enabled: true, endpoint: "generation", model: "current" },
      reranker: {
        enabled: false,
        endpoint: "rank",
        model: "rank",
        threshold: 0.72,
      },
    };
    let settings = initial;
    searchMocks.load.mockImplementation(async () => ({ settings }));
    searchMocks.save.mockRejectedValueOnce(new Error("保存失败"));
    searchMocks.save.mockImplementationOnce(
      async (_role: string, next: SearchSettings) => {
        settings = next;
      },
    );

    const container = mount(ModelManagement);
    const card = (name: string) =>
      [...container.querySelectorAll(".mlp-card")].find((row) =>
        row.textContent?.includes(name),
      );
    const rerankerSwitch = () =>
      card("重排模型")?.querySelector<HTMLButtonElement>('[role="switch"]');
    await vi.waitFor(() =>
      expect(rerankerSwitch()?.getAttribute("aria-checked")).toBe("false"),
    );
    const deleteButton =
      card("重排模型")?.querySelector<HTMLButtonElement>('[aria-label="删除"]');
    expect(deleteButton?.disabled).toBe(false);
    const regularSwitch = card(fixture.name)?.querySelector<HTMLButtonElement>(
      '[role="switch"]',
    );
    expect(regularSwitch?.getAttribute("aria-checked")).toBe("true");
    expect(regularSwitch?.disabled).toBe(false);
    regularSwitch?.click();
    await vi.waitFor(() =>
      expect(regularSwitch?.getAttribute("aria-checked")).toBe("false"),
    );
    expect(modelCardMock.records).toEqual({ [fixture.key]: false });
    rerankerSwitch()?.click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("保存失败"),
    );
    expect(rerankerSwitch()?.getAttribute("aria-checked")).toBe("false");
    expect(rerankerSwitch()?.disabled).toBe(false);
    rerankerSwitch()?.click();
    await vi.waitFor(() =>
      expect(rerankerSwitch()?.getAttribute("aria-checked")).toBe("true"),
    );
    expect(settings).toEqual({
      ...initial,
      reranker: { ...initial.reranker, enabled: true },
    });
    deleteButton?.click();
    await vi.waitFor(() => {
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        "删除模型",
      );
    });
    document
      .querySelector<HTMLButtonElement>('[role="dialog"] .ant-btn-dangerous')
      ?.click();
    await vi.waitFor(() => expect(card("重排模型")).toBeUndefined());
    expect(modelCardMock.records).toEqual({
      [fixture.key]: false,
      "search-reranker": null,
    });
    expect(container.textContent).toContain("共 4 条");
  });

  it("renders the model fields and keeps model creation available", async () => {
    const pageEvents = {
      create: 0,
      delete: 0,
      edit: 0,
      iterationFilterChange: 0,
      paginationChange: 0,
      search: 0,
      view: 0,
    };
    const Parent = defineComponent({
      setup() {
        return () =>
          h(ModelListPanel, {
            loading: false,
            models: [fixture],
            pageNo: 1,
            pageSize: 10,
            total: 1,
            onCreate: () => (pageEvents.create += 1),
            onDelete: () => (pageEvents.delete += 1),
            onEdit: () => (pageEvents.edit += 1),
            onIterationFilterChange: () =>
              (pageEvents.iterationFilterChange += 1),
            onPaginationChange: () => (pageEvents.paginationChange += 1),
            onSearch: () => (pageEvents.search += 1),
            onView: () => (pageEvents.view += 1),
          });
      },
    });
    const container = mount(Parent);
    await flushUi();

    const text = container.textContent ?? "";
    expect(text).toContain("描述");
    expect(text).not.toContain("模型用途");
    expect(text).toContain("自迭代状态");
    expect(text).toContain("接入时间");
    expect(text).toContain("平均置信度");
    expect(
      container.querySelector('[role="group"][aria-label="操作"]'),
    ).not.toBeNull();
    expect(text).toContain(fixture.name);
    expect(text).toContain(fixture.description);
    expect(text).toContain("开启");
    expect(text).toContain(fixture.updatedAt);
    expect(text).toContain(fixture.confidence);

    const heading = container.querySelector<HTMLElement>("h4");
    heading?.click();
    expect(pageEvents.view).toBe(1);
    expect(container.querySelector('button[aria-label="编辑"]')).not.toBeNull();
    container
      .querySelector<HTMLButtonElement>('button[aria-label="编辑"]')
      ?.click();
    expect(pageEvents.edit).toBe(1);
    expect(pageEvents.view).toBe(1);

    expect(container.querySelector("button.model-list-gpu")).toBeNull();
    expect(container.querySelector('[title="功能待接入"]')).toBeNull();
    const createButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.includes("接入模型"),
    );
    expect(createButton).toBeDefined();
    createButton?.click();
    await flushUi();
    expect(pageEvents.create).toBe(1);
    expect(container.textContent).not.toContain("等待队列");
    expect(container.textContent).not.toContain("最近训练记录");
  });

  it("maps the model status filter to the enabled-state query", async () => {
    const container = mount(ModelManagement);
    await flushUi();

    await filterEnabledModels(container);

    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: undefined,
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: true,
    });
  });

  it("sends keyword and enabled-state filters to the page API from page one", async () => {
    getModelConfigPageApi.mockResolvedValueOnce({
      list: [backendFixture],
      pageNo: 1,
      pageSize: 10,
      total: 30,
    });
    const container = mount(ModelManagement);
    await vi.waitFor(() =>
      expect(container.textContent).toContain("2026-09-01 09:15:00"),
    );
    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: undefined,
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: undefined,
    });

    container.querySelector<HTMLElement>(".ant-pagination-item-3")!.click();
    await flushUi();
    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: undefined,
      pageNo: 3,
      pageSize: 10,
      selfIterationEnabled: undefined,
    });

    const search = container.querySelector<HTMLInputElement>(
      ".model-list-search input",
    );
    expect(search).not.toBeNull();
    if (!search) return;
    search.value = "  ThyroidNet  ";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    search.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    const enterEvent = new KeyboardEvent("keydown", {
      bubbles: true,
      code: "Enter",
      key: "Enter",
    });
    Object.defineProperties(enterEvent, {
      keyCode: { value: 13 },
      which: { value: 13 },
    });
    search.dispatchEvent(enterEvent);
    await flushUi();
    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: "ThyroidNet",
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: undefined,
    });

    const clearSearch = container.querySelector<HTMLElement>(
      ".model-list-search .ant-input-clear-icon",
    );
    expect(clearSearch).not.toBeNull();
    clearSearch?.click();
    await flushUi();
    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: undefined,
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: undefined,
    });

    await filterEnabledModels(container);
    expect(getModelConfigPageApi).toHaveBeenLastCalledWith({
      keyword: undefined,
      pageNo: 1,
      pageSize: 10,
      selfIterationEnabled: true,
    });
  });
});

describe("model dialog modes", () => {
  function mountEditModal(readonly: boolean, page = false): void {
    mount(
      defineComponent({
        setup() {
          const open = ref(false);
          onMounted(() => {
            open.value = true;
          });
          return () =>
            h(EditModelModal, {
              model: fixture,
              open: open.value,
              readonly,
              page,
            });
        },
      }),
    );
  }

  it("新增模型页不展示支持状态和模型输出标签", async () => {
    mount(
      defineComponent({
        setup: () => () =>
          h(ConnectModelModal, {
            open: true,
            page: true,
          }),
      }),
    );
    await flushUi();

    const pageText = document.body.textContent ?? "";
    expect(pageText).toContain("SALT自主学习");
    expect(pageText).toContain("关联设计器");
    expect(pageText).not.toContain("协议类型");
    expect(pageText).not.toContain("HTTP JSON");
    expect(pageText.indexOf("关联设计器")).toBeLessThan(
      pageText.indexOf("SALT自主学习"),
    );
    expect(pageText.indexOf("SALT自主学习")).toBeLessThan(
      pageText.indexOf("描述"),
    );
    expect(document.body.querySelector(".designer-select")).toBeNull();
    expect(document.body.querySelectorAll(".designer-card")).toHaveLength(3);
    expect(
      [
        ...document.body.querySelectorAll<HTMLButtonElement>(
          ".project-type-tab",
        ),
      ].map((tab) => tab.textContent?.trim()),
    ).toEqual(["图像", "点云", "文本", "大模型", "音视频", "数据采集"]);
    expect(
      document.body.querySelectorAll(".designer-card.is-selected"),
    ).toHaveLength(0);
    const designerCards = [
      ...document.body.querySelectorAll<HTMLButtonElement>(".designer-card"),
    ];
    expect(
      designerCards[0]?.querySelector(".designer-card__icon"),
    ).not.toBeNull();
    expect(
      designerCards[0]?.querySelector(".designer-card__label")?.textContent,
    ).toBe("2D图像设计器");
    expect(
      designerCards[0]?.querySelector(".designer-card__description"),
    ).not.toBeNull();
    designerCards[0]?.click();
    designerCards[1]?.click();
    await flushUi();
    expect(
      document.body.querySelectorAll(".designer-card.is-selected"),
    ).toHaveLength(2);
    const embodiedDesigner = document.body.querySelector<HTMLButtonElement>(
      '[data-designer="embodied-ai"]',
    );
    expect(embodiedDesigner?.textContent).toContain("具身智能设计器");
    embodiedDesigner!.click();
    await flushUi();
    expect(embodiedDesigner?.getAttribute("aria-pressed")).toBe("true");
    embodiedDesigner!.click();
    await flushUi();

    expect(
      CONNECT_MODEL_DESIGNER_OPTIONS.filter(
        (option) => option.category === "text",
      ),
    ).toHaveLength(4);
    expect(
      CONNECT_MODEL_DESIGNER_OPTIONS.filter(
        (option) => option.category === "large-model",
      ),
    ).toHaveLength(4);
    expect(
      CONNECT_MODEL_DESIGNER_OPTIONS.filter(
        (option) => option.category === "audio-video",
      ),
    ).toHaveLength(4);
    expect(
      CONNECT_MODEL_DESIGNER_OPTIONS.filter(
        (option) => option.category === "collection",
      ),
    ).toHaveLength(4);

    document.body
      .querySelector<HTMLButtonElement>('[role="tab"]:nth-child(2)')
      ?.click();
    await flushUi();
    expect(document.body.querySelectorAll(".designer-card")).toHaveLength(1);
    expect(document.body.textContent).toContain("3D点云设计器");

    for (const tabIndex of [3, 4, 5, 6]) {
      document.body
        .querySelector<HTMLButtonElement>(`[role="tab"]:nth-child(${tabIndex})`)
        ?.click();
      await flushUi();
      expect(document.body.querySelectorAll(".designer-card")).toHaveLength(4);
    }
    expect(document.body.textContent).toContain("描述");
    expect(document.body.textContent).not.toContain("模型用途");
    expect(document.body.textContent).not.toContain("是否支持自迭代");
    expect(document.body.textContent).not.toContain("模型输出标签");
    expect(document.body.textContent).not.toContain("新增标签");
    const createDesignerLabel = [
      ...document.body.querySelectorAll("label"),
    ].find((label) => label.textContent?.includes("关联设计器"));
    expect(
      createDesignerLabel?.classList.contains("ant-form-item-required"),
    ).toBe(true);
    expect(getLabelTreeNodeListApi).not.toHaveBeenCalled();
    expect(getAssociatedModelLabelIdsApi).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "查看和编辑页同步新增页字段与顺序（readonly=%s）",
    async (readonly) => {
      mountEditModal(readonly, true);
      await flushUi();

      const pageText = document.body.textContent ?? "";
      expect(pageText).toContain("SALT自主学习");
      expect(pageText).toContain("关联设计器");
      expect(pageText).toContain("描述");
      expect(pageText).not.toContain("协议类型");
      expect(pageText).not.toContain("HTTP JSON");
      expect(pageText).not.toContain("模型用途");
      expect(pageText).not.toContain("是否支持自迭代");
      expect(pageText).not.toContain("模型输出标签");
      expect(pageText).not.toContain("新增标签");
      expect(pageText.indexOf("关联设计器")).toBeLessThan(
        pageText.indexOf("SALT自主学习"),
      );
      expect(pageText.indexOf("关联设计器")).toBeLessThan(
        pageText.indexOf("描述"),
      );
      expect(pageText.indexOf("SALT自主学习")).toBeLessThan(
        pageText.indexOf("描述"),
      );

      expect(
        document.body.querySelector(".edit-form .designer-select"),
      ).toBeNull();
      const designerCards = [
        ...document.body.querySelectorAll<HTMLButtonElement>(
          ".edit-form .designer-card",
        ),
      ];
      expect(designerCards).toHaveLength(3);
      expect(designerCards.every((card) => card.disabled)).toBe(readonly);
      designerCards[0]?.click();
      await flushUi();
      expect(
        document.body.querySelectorAll(".edit-form .designer-card.is-selected"),
      ).toHaveLength(readonly ? 0 : 1);
      const editDesignerLabel = [
        ...document.body.querySelectorAll("label"),
      ].find((label) => label.textContent?.includes("关联设计器"));
      expect(
        editDesignerLabel?.classList.contains("ant-form-item-required"),
      ).toBe(true);
      expect(getLabelTreeNodeListApi).not.toHaveBeenCalled();
      expect(getAssociatedModelLabelIdsApi).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "allows editing model name and API endpoint (page=%s)",
    async (page) => {
      mountEditModal(false, page);
      await flushUi();

      const form = document.body.querySelector<HTMLElement>(".edit-form");
      const name = form?.querySelector<HTMLInputElement>(
        `input[value="${fixture.name}"]`,
      );
      const endpoint = form?.querySelector<HTMLInputElement>(
        `input[value="${fixture.endpoint}"]`,
      );
      const purpose = form?.querySelector<HTMLTextAreaElement>("textarea");
      const apiKey = form?.querySelector<HTMLInputElement>(
        'input[type="password"]',
      );

      expect(name?.disabled).toBe(false);
      expect(endpoint?.disabled).toBe(false);
      expect(purpose?.disabled).toBe(false);
      expect(apiKey?.disabled).toBe(false);
    },
  );

  it("submits edited identity fields and designer card selections", async () => {
    let submitted: EditModelForm | undefined;
    mount(
      defineComponent({
        setup() {
          const open = ref(false);
          onMounted(() => {
            open.value = true;
          });
          return () =>
            h(EditModelModal, {
              model: fixture,
              open: open.value,
              page: true,
              onSubmit: (value: EditModelForm) => {
                submitted = value;
              },
            });
        },
      }),
    );
    await flushUi();

    const form = document.body.querySelector<HTMLElement>(".edit-form");
    const name = form?.querySelector<HTMLInputElement>(
      `input[value="${fixture.name}"]`,
    );
    const endpoint = form?.querySelector<HTMLInputElement>(
      `input[value="${fixture.endpoint}"]`,
    );
    expect(name).not.toBeNull();
    expect(endpoint).not.toBeNull();
    if (!name || !endpoint) return;
    setInputValue(name, "ThyroidNet Pro");
    setInputValue(endpoint, "https://model.example/v2/predict");
    form
      ?.querySelector<HTMLButtonElement>('.designer-card[data-designer="ct"]')
      ?.click();
    await flushUi();

    const saveButton = [...document.body.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "").includes("确认"),
    );
    saveButton?.click();
    await flushUi();

    expect(submitted).toMatchObject({
      designers: ["ct"],
      endpoint: "https://model.example/v2/predict",
      name: "ThyroidNet Pro",
    });
  });

  it("编辑页关联设计器校验失败时不提交", async () => {
    let submitCount = 0;
    validateConnectForm.mockRejectedValueOnce(new Error("required"));
    mount(
      defineComponent({
        setup() {
          const open = ref(false);
          onMounted(() => {
            open.value = true;
          });
          return () =>
            h(EditModelModal, {
              model: fixture,
              open: open.value,
              page: true,
              onSubmit: () => {
                submitCount += 1;
              },
            });
        },
      }),
    );
    await flushUi();

    const saveButton = [...document.body.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "").includes("确认"),
    );
    expect(saveButton).not.toBeUndefined();
    saveButton?.click();
    await flushUi();

    expect(submitCount).toBe(0);
  });

  it("emits one connect submission during validation and resets after reopen", async () => {
    let submitCount = 0;
    let setOpen: (value: boolean) => void = () => undefined;
    const validationResolvers: Array<() => void> = [];
    validateConnectForm.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          validationResolvers.push(resolve);
        }),
    );
    mount(
      defineComponent({
        setup() {
          const open = ref(false);
          setOpen = (value) => {
            open.value = value;
          };
          onMounted(() => setOpen(true));
          return () =>
            h(ConnectModelModal, {
              open: open.value,
              "onUpdate:open": setOpen,
              onSubmit: () => {
                submitCount += 1;
                setOpen(false);
              },
            });
        },
      }),
    );
    await flushUi();

    const fillRequiredFields = async () => {
      const name = document.body.querySelector<HTMLInputElement>(
        'input[placeholder="请输入模型名称"]',
      );
      const endpoint = document.body.querySelector<HTMLInputElement>(
        'input[placeholder^="https://model-gateway"]',
      );
      expect(name).not.toBeNull();
      expect(endpoint).not.toBeNull();
      if (!name || !endpoint) return;
      setInputValue(name, "ThyroidNet");
      setInputValue(endpoint, "https://model.example/predict");
      await nextTick();
    };
    const findSubmitButton = () =>
      [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
        (button) => button.textContent?.replace(/\s/g, "").includes("确认接入"),
      );

    await fillRequiredFields();
    const firstSubmit = findSubmitButton();
    expect(firstSubmit).toBeDefined();
    firstSubmit?.click();
    firstSubmit?.click();
    expect(validateConnectForm).toHaveBeenCalledTimes(1);
    validationResolvers[0]?.();
    await flushUi();
    expect(submitCount).toBe(1);

    setOpen(true);
    await flushUi();
    await fillRequiredFields();
    findSubmitButton()?.click();
    expect(validateConnectForm).toHaveBeenCalledTimes(2);
    validationResolvers[1]?.();
    await flushUi();
    expect(submitCount).toBe(2);
  });

  it.each([false, true])(
    "disables every form control in view mode (page=%s)",
    async (page) => {
      mountEditModal(true, page);
      await flushUi();

      const controls = [
        ...document.body.querySelectorAll<
          HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement
        >(".edit-form input, .edit-form textarea, .edit-form button"),
      ];
      expect(controls.length).toBeGreaterThan(0);
      expect(controls.every((control) => control.disabled)).toBe(true);
    },
  );

  it("查看二级页不展示返回列表按钮", async () => {
    mountEditModal(true, true);
    await flushUi();

    expect(document.body.textContent).not.toContain("返回列表");
    expect(document.body.querySelectorAll(".afp-actions button")).toHaveLength(
      0,
    );
  });
});
