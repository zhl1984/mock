import { createApp, nextTick } from "vue";
import type { PropType } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  LabelTemplateRecord,
  LabelTemplateTypeGroup,
} from "@/api/label-template";
import type { DmTableColumn } from "@/components/Table/types";
import DmInput from "@/components/Input.vue";
import { i18n } from "@/locales";
import LabelTemplatePage from "./index.vue";

const { getTypes, getList, mountedOptions } = vi.hoisted(() => ({
  getTypes: vi.fn(),
  getList: vi.fn(),
  mountedOptions: vi.fn(),
}));
vi.mock("@/api/label-template", () => ({
  getLabelTemplateTypesApi: getTypes,
  getLabelTemplateListApi: getList,
  copyLabelTemplateApi: vi.fn(),
  deleteLabelTemplateApi: vi.fn(),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { userName: "当前用户" } }),
}));
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent, h, onMounted } = await import("vue");
  return {
    default: defineComponent({
      props: {
        columns: {
          type: Array as PropType<DmTableColumn<LabelTemplateRecord>[]>,
          required: true,
        },
      },
      setup(props, { slots }) {
        // 模拟字段管理器只读取首次列配置，快照不跟随后续 reactive 更新。
        onMounted(() => {
          const category = props.columns.find(
            (column) => column.key === "categoryId",
          );
          mountedOptions(
            category?.filters?.map((option) => ({ ...option })) ?? [],
          );
        });
        return () => h("div", { role: "table" }, slots.titleTool?.());
      },
    }),
  };
});

const cleanups: Array<() => void> = [];
const groups: LabelTemplateTypeGroup[] = [
  { id: "image", name: "图像", types: [] },
  { id: "text", name: "文本", types: [] },
];

/** 真实列表加载和路由编排，表格仅记录其首次收到的业务列配置。 */
async function mountPage(path = "/label-template") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/label-template",
        name: "label-template",
        component: LabelTemplatePage,
        children: [
          {
            path: "create",
            name: "label-template-create",
            component: { template: "<div>新增二级页</div>" },
          },
          {
            path: ":id/edit",
            name: "label-template-edit",
            component: { template: "<div>编辑二级页</div>" },
          },
        ],
      },
    ],
  });
  await router.push(path);
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.component("DmInput", DmInput);
  app.mount(host);
  cleanups.push(() => app.unmount());
  await nextTick();
  return { host, router };
}

beforeEach(() => {
  vi.clearAllMocks();
  getTypes.mockResolvedValue(groups);
  getList.mockResolvedValue({ list: [], total: 0 });
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

describe("标签模板列表类型筛选初始化", () => {
  it("新增按钮进入二级页，隐藏并保留父列表，返回时刷新", async () => {
    const { host, router } = await mountPage();
    await vi.waitFor(() => expect(host.textContent).toContain("新增模板"));
    const createButton = [...host.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("新增模板"),
    );
    createButton?.click();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("label-template-create"),
    );
    expect(host.textContent).toContain("新增二级页");
    expect(host.querySelector<HTMLElement>("section")?.style.display).toBe(
      "none",
    );
    getList.mockClear();
    await router.push({ name: "label-template" });
    await vi.waitFor(() => expect(getList).toHaveBeenCalledOnce());
    expect(host.querySelector<HTMLElement>("section")?.style.display).not.toBe(
      "none",
    );
  });

  it("直达新增页不会加载隐藏列表，返回后才查询列表", async () => {
    const { router } = await mountPage("/label-template/create");
    await nextTick();
    expect(getList).not.toHaveBeenCalled();
    await router.push({ name: "label-template" });
    await vi.waitFor(() => expect(getList).toHaveBeenCalledOnce());
  });

  it("类型加载期间不挂载表格，首次列配置直接包含接口候选", async () => {
    let resolveTypes!: (value: LabelTemplateTypeGroup[]) => void;
    getTypes.mockReturnValue(
      new Promise((resolve) => {
        resolveTypes = resolve;
      }),
    );
    const { host } = await mountPage();
    expect(mountedOptions).not.toHaveBeenCalled();
    expect(host.querySelector('[role="table"]')).toBeNull();
    resolveTypes(groups);
    await vi.waitFor(() =>
      expect(mountedOptions).toHaveBeenCalledExactlyOnceWith([
        { text: "图像", value: "image" },
        { text: "文本", value: "text" },
      ]),
    );
    expect(host.querySelector('[role="table"]')).not.toBeNull();
  });

  it("类型失败可重试，重新挂载的表格首次配置包含恢复后的候选", async () => {
    getTypes.mockRejectedValueOnce(new Error("类型接口异常"));
    const { host } = await mountPage();
    await vi.waitFor(() => expect(host.textContent).toContain("类型接口异常"));
    expect(mountedOptions).toHaveBeenCalledExactlyOnceWith([]);
    let resolveRetry!: (value: LabelTemplateTypeGroup[]) => void;
    getTypes.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      }),
    );
    const retry = [...host.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "重试",
    );
    expect(retry).toBeDefined();
    retry?.click();
    await nextTick();
    expect(host.querySelector('[role="table"]')).toBeNull();
    expect(getTypes).toHaveBeenCalledTimes(2);
    resolveRetry(groups);
    await vi.waitFor(() => expect(mountedOptions).toHaveBeenCalledTimes(2));
    expect(mountedOptions).toHaveBeenLastCalledWith([
      { text: "图像", value: "image" },
      { text: "文本", value: "text" },
    ]);
    expect(host.textContent).not.toContain("类型接口异常");
  });
});
