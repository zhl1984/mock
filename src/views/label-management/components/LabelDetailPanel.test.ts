import { createApp, h, nextTick, ref, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelProperty, LabelTreeNode } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getLabelPropertyListApi:
    vi.fn<(labelId: string | number) => Promise<LabelProperty[]>>(),
  getLabelTreeNodeListApi: vi.fn<() => Promise<LabelTreeNode[]>>(),
}));

/**
 * API mock 保留生产模块的公开类型和其余实现，只替换请求边界。
 * 这样组件仍通过真实 label store 完成节点映射和响应式更新。
 */
vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    getLabelPropertyListApi: apiMocks.getLabelPropertyListApi,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
  };
});

vi.mock("ant-design-vue/es", async () => {
  // 轻量桩只保留插槽和可见文案，测试不依赖 Ant 内部 DOM 结构。
  const { h } = await import("vue");
  const passthrough = (name: string) => ({
    name,
    setup(_, { slots }) {
      return () => h("div", { class: `${name}-stub` }, slots.default?.());
    },
  });

  return {
    // Button/Card/Tag 只需验证默认插槽中的静态可见内容。
    Button: passthrough("AButton"),
    Card: passthrough("ACard"),
    Empty: {
      name: "AEmpty",
      props: { description: { type: String, default: "" } },
      setup(props) {
        return () => h("div", { "data-empty": "true" }, props.description);
      },
    },
    Spin: passthrough("ASpin"),
    Tag: passthrough("ATag"),
  };
});

vi.mock("./LabelPropertyToolAssociationModal.vue", async () => {
  const { h } = await import("vue");
  return {
    default: {
      name: "LabelPropertyToolAssociationModal",
      props: { open: Boolean, property: Object },
      emits: ["update:open"],
      setup(props) {
        return () =>
          props.open
            ? h("div", {
                "data-property-tool-modal": "true",
                "data-property-id": String(props.property?.id ?? ""),
              })
            : null;
      },
    },
  };
});

import LabelDetailPanel from "./LabelDetailPanel.vue";

const nodes: LabelTreeNode[] = [
  // 分组 fixture 用于验证详情面板不会泄漏标签专属区域。
  {
    id: "group-a",
    pid: null,
    type: "group",
    name: "影像标签",
    description: "分组描述",
  },
  // 两个标签 fixture 用于覆盖正常加载和快速切换竞态。
  {
    id: "label-a",
    pid: "group-a",
    type: "label",
    name: "结节",
    code: "LABEL_A",
    description: "标签描述",
  },
  {
    id: "label-b",
    pid: "group-a",
    type: "label",
    name: "甲状腺",
    code: "LABEL_B",
    description: "第二标签",
  },
];

const properties: LabelProperty[] = [
  // 数值 fixture 同时覆盖默认值、边界、单位、必填和只读状态。
  {
    id: "prop-number",
    labelId: "label-a",
    code: "SIZE",
    name: "尺寸",
    description: "结节尺寸",
    type: "number",
    defaultValue: 5,
    min: 0,
    max: 10,
    unit: "mm",
    readonly: true,
    required: true,
  },
  // 枚举 fixture 覆盖多选标记、数组默认值和选项展示文案。
  {
    id: "prop-enum",
    labelId: "label-a",
    code: "LEVEL",
    name: "等级",
    type: "enum",
    defaultValue: ["high"],
    readonly: false,
    required: false,
    optionsMultiple: true,
    options: [{ value: "high", label: "高风险" }],
  },
];

type MountedDetail = {
  container: HTMLDivElement;
  nodeId: ReturnType<typeof ref<string | number | null>>;
  unmount: () => void;
};

const mountedDetails: MountedDetail[] = [];
// 保存卸载函数，确保即使断言失败也能由 afterEach 清理应用。

/** 等待 store 初始化、属性请求和 Vue 渲染微任务完成。 */
async function flushView(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

/** 使用真实 Pinia 与国际化挂载详情面板，并暴露可切换的节点 ID。 */
function mountDetail(initialNodeId: string | number | null): MountedDetail {
  // 根组件持有响应式 nodeId，测试可模拟真实页面连续切换选择。
  const container = document.createElement("div");
  const nodeId = ref<string | number | null>(initialNodeId);
  const Root = {
    setup() {
      return () =>
        h(LabelDetailPanel as Component, {
          nodeId: nodeId.value,
        });
    },
  };
  const app = createApp(Root);

  app.use(createPinia());
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);

  const mounted = { container, nodeId, unmount: () => app.unmount() };
  mountedDetails.push(mounted);
  return mounted;
}

beforeEach(() => {
  // 每个用例重置请求调用和结果，避免竞态 Promise 污染相邻测试。
  apiMocks.getLabelPropertyListApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
});

afterEach(() => {
  // 主动卸载可清理组件 watcher 和 Pinia 订阅。
  mountedDetails.splice(0).forEach(({ unmount }) => unmount());
});

describe("LabelDetailPanel", () => {
  // 空态用例同时证明组件不会为分组或空选择发起属性请求。
  it("renders the selection empty state without requesting properties", async () => {
    const { container } = mountDetail(null);
    await flushView();

    expect(container.textContent).toContain("选择分组或者标签查看详情");
    expect(apiMocks.getLabelPropertyListApi).not.toHaveBeenCalled();
  });

  it("renders only name and description for a group", async () => {
    // 分组详情必须严格排除编码、工具和属性相关文案。
    const { container } = mountDetail("group-a");
    await flushView();

    expect(container.textContent).toContain("影像标签");
    expect(container.textContent).toContain("分组描述");
    expect(container.textContent).not.toContain("标签编码");
    expect(container.textContent).not.toContain("工具");
  });

  it("renders label metadata and the property empty state", async () => {
    // 空数组是成功响应，不应被误判为整个详情加载失败。
    apiMocks.getLabelPropertyListApi.mockResolvedValue([]);
    const { container } = mountDetail("label-a");
    await flushView();

    expect(container.textContent).toContain("结节");
    expect(container.textContent).toContain("LABEL_A");
    expect(container.textContent).not.toContain("工具");
    expect(container.textContent).toContain("暂无属性");
  });

  it("does not render tool entry for a group", async () => {
    const { container } = mountDetail("group-a");
    await flushView();

    expect(container.querySelector(".ldp-tool-button")).toBeNull();
    expect(container.querySelector("[data-property-tool-modal]")).toBeNull();
  });

  it("renders property flags, number constraints and enum options", async () => {
    // 同一列表放置两种属性，证明类型专属元数据不会互相混用。
    apiMocks.getLabelPropertyListApi.mockResolvedValue(properties);
    const { container } = mountDetail("label-a");
    await flushView();

    expect(container.textContent).toContain("数值");
    expect(container.textContent).toContain("必填");
    expect(container.textContent).toContain("只读");
    expect(container.textContent).toContain("0");
    expect(container.textContent).toContain("10");
    expect(container.textContent).toContain("mm");
    expect(container.textContent).toContain("枚举");
    expect(container.textContent).toContain("多选");
    expect(container.textContent).toContain("高风险");
  });

  it("opens property tool association from each property card", async () => {
    apiMocks.getLabelPropertyListApi.mockResolvedValue(properties);
    const { container } = mountDetail("label-a");
    await flushView();

    const actions = container.querySelectorAll(".ldp-property-tool-action");
    expect(actions).toHaveLength(2);
    expect(actions[0]?.parentElement?.firstElementChild).toBe(actions[0]);

    actions[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(
      container
        .querySelector("[data-property-tool-modal]")
        ?.getAttribute("data-property-id"),
    ).toBe("prop-number");
  });

  it("keeps label metadata when the property request fails", async () => {
    // 请求失败只降级属性区域，标签基础信息必须继续可用。
    apiMocks.getLabelPropertyListApi.mockRejectedValue(new Error("failed"));
    const { container } = mountDetail("label-a");
    await flushView();

    expect(container.textContent).toContain("结节");
    expect(container.textContent).toContain("LABEL_A");
    expect(container.textContent).toContain("暂无属性");
  });

  it("ignores stale property results after switching labels", async () => {
    // 第一请求延迟完成，用于复现旧结果覆盖新选择的典型竞态。
    let resolveFirst: ((value: LabelProperty[]) => void) | undefined;
    apiMocks.getLabelPropertyListApi
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce([
        {
          id: "prop-b",
          labelId: "label-b",
          code: "B_PROP",
          name: "第二属性",
          type: "text",
          defaultValue: "B",
          readonly: false,
          required: false,
        },
      ]);
    const mounted = mountDetail("label-a");
    await flushView();

    mounted.nodeId.value = "label-b";
    // 等待 B 的立即响应先渲染，再释放仍在等待的 A 请求。
    await flushView();
    resolveFirst?.(properties);
    // 最后完成 A 请求后，界面仍必须保留 B 的属性。
    await flushView();

    expect(mounted.container.textContent).toContain("第二属性");
    expect(mounted.container.textContent).not.toContain("尺寸");
  });
});
