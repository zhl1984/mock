import { createApp, h, nextTick, type PropType, type SetupContext } from "vue";
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  useRouter,
} from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import type { QualityPlanListItem } from "@/api/quality-plan";
import QualityPlanList from "./index.vue";

const state = vi.hoisted(() => ({ list: vi.fn(), refresh: vi.fn() }));
vi.mock("@/api/quality-plan", () => ({
  getQualityPlanListApi: state.list,
  deleteQualityPlanApi: vi.fn(),
  getQualityPlanErrorMessage: (error: Error) => error.message,
  QUALITY_PLAN_DEFAULT_PAGE: 1,
  QUALITY_PLAN_DEFAULT_PAGE_SIZE: 20,
}));
vi.mock("@/stores/quality-plan", () => ({
  useQualityPlanStore: () => ({ refresh: state.refresh }),
}));

const cleanups: Array<() => void> = [];
const rows: QualityPlanListItem[] = [
  { id: 7, name: "方案七", description: "", levelCount: 2 },
  { id: 8, name: "方案八", description: "", levelCount: 1 },
];

// 表格仅替换渲染，保留父页实际消费的分页、筛选和操作插槽事件协议。
const TableStub = {
  props: {
    dataSource: {
      type: Array as PropType<QualityPlanListItem[]>,
      required: true,
    },
    pagination: {
      type: Object as PropType<{ current: number; pageSize: number }>,
      required: true,
    },
  },
  emits: ["filter"],
  setup(
    props: {
      dataSource: QualityPlanListItem[];
      pagination: { current: number; pageSize: number };
    },
    { slots, emit }: SetupContext,
  ) {
    /** 模拟表格切页；数字筛选随表格查询状态持续传回。 */
    function query(current: number, pageSize: number) {
      emit("filter", {
        filters: { levels: { min: 2 } },
        pagination: { current, pageSize },
      });
    }
    return () =>
      h("div", [
        slots.titleTool?.(),
        h(
          "output",
          { "data-pagination": true },
          `${props.pagination.current}/${props.pagination.pageSize}`,
        ),
        h(
          "button",
          { "data-action": "size", onClick: () => query(1, 50) },
          "每页50",
        ),
        h(
          "button",
          { "data-action": "page", onClick: () => query(3, 50) },
          "第三页",
        ),
        ...props.dataSource.map((record) =>
          h("div", { "data-row": record.id }, [
            record.name,
            slots.bodyCell?.({ column: { key: "actions" }, record }),
          ]),
        ),
      ]);
  },
};

// 路由子页只模拟公开的 saved 事件；父列表保活和刷新执行真实实现。
const ChildPage = {
  props: { mode: { type: String, required: true } },
  emits: ["saved"],
  setup(props: { mode: string }, { emit }: SetupContext) {
    const router = useRouter();
    /** 和真实表单相同，成功事件先发出，随后返回列表路由。 */
    function save() {
      emit("saved", props.mode);
      void router.replace({ name: "quality-plan" });
    }
    return () =>
      h("section", [
        h(
          "button",
          {
            "data-action": "cancel",
            onClick: () => router.replace({ name: "quality-plan" }),
          },
          "返回",
        ),
        h("button", { "data-action": "save", onClick: save }, "保存"),
      ]);
  },
};

/** 真实嵌套路由验证父列表实例持续存在，直接访问子页也可恢复列表。 */
async function mountPage(path = "/quality-plan") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/quality-plan",
        name: "quality-plan",
        component: QualityPlanList,
        children: (["create", "view", "edit"] as const).map((mode) => ({
          path:
            mode === "create"
              ? "create"
              : `:id${mode === "edit" ? "/edit" : ""}`,
          name: `quality-plan-${mode}`,
          component: ChildPage,
          props: { mode },
          meta: { titleKey: `qualityPlan.modal.${mode}Title` },
        })),
      },
    ],
  });
  await router.push(path);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp({ render: () => h(RouterView) });
  app.use(i18n).use(router);
  app.component("DmAppTable", TableStub);
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  return { host, router };
}

/** 按测试控件或实际操作文字点击，避免读取组件内部的 ref。 */
function click(host: HTMLElement, action: string) {
  const target =
    host.querySelector<HTMLButtonElement>(`[data-action="${action}"]`) ??
    [...host.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === action,
    );
  if (!target) throw new Error(`未找到按钮：${action}`);
  target.click();
}

/** 使用真实搜索输入和表格事件准备已有查询上下文。 */
async function prepareQuery(host: HTMLElement) {
  const input = host.querySelector<HTMLInputElement>("input")!;
  input.value = "原关键词";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  input.dispatchEvent(new Event("blur"));
  await vi.waitFor(() =>
    expect(state.list).toHaveBeenLastCalledWith({
      keyword: "原关键词",
      page: 1,
      pageSize: 20,
    }),
  );
  click(host, "size");
  await nextTick();
  click(host, "page");
  await vi.waitFor(() =>
    expect(state.list).toHaveBeenLastCalledWith({
      keyword: "原关键词",
      page: 3,
      pageSize: 50,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  state.list
    .mockReset()
    .mockResolvedValue({ list: rows, total: 120, page: 1, pageSize: 20 });
  state.refresh.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

describe("质量方案列表与子路由协作", () => {
  it("直达子页不请求隐藏列表，首次返回才加载", async () => {
    const { host, router } = await mountPage("/quality-plan/create");
    expect(state.list).not.toHaveBeenCalled();
    click(host, "cancel");
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("quality-plan"),
    );
    expect(state.list).toHaveBeenCalledExactlyOnceWith({
      keyword: "",
      page: 1,
      pageSize: 20,
    });
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it.each(["查看", "修改", "新建质量方案"])(
    "列表入口%s能进入对应子页，取消保留查询且不刷新",
    async (label) => {
      const { host, router } = await mountPage();
      await prepareQuery(host);
      state.list.mockClear();
      click(host, label);
      const mode =
        label === "查看" ? "view" : label === "修改" ? "edit" : "create";
      await vi.waitFor(() =>
        expect(router.currentRoute.value.name).toBe(`quality-plan-${mode}`),
      );
      if (mode !== "create")
        expect(router.currentRoute.value.params.id).toBe("7");
      click(host, "cancel");
      await vi.waitFor(() =>
        expect(router.currentRoute.value.name).toBe("quality-plan"),
      );
      expect(state.list).not.toHaveBeenCalled();
      expect(state.refresh).not.toHaveBeenCalled();
      expect(host.querySelector("input")?.value).toBe("原关键词");
      expect(host.querySelector("output")?.textContent).toBe("3/50");
      expect(host.querySelectorAll("[data-row]")).toHaveLength(1);
    },
  );

  it.each(["create", "edit"] as const)(
    "%s保存只刷新一次，保留关键词条数筛选并按规则恢复页码",
    async (mode) => {
      const { host, router } = await mountPage();
      await prepareQuery(host);
      await router.push({
        name: `quality-plan-${mode}`,
        params: mode === "edit" ? { id: 7 } : {},
      });
      state.list.mockClear();
      click(host, "save");
      await vi.waitFor(() => expect(state.refresh).toHaveBeenCalledTimes(1));
      await vi.waitFor(() =>
        expect(router.currentRoute.value.name).toBe("quality-plan"),
      );
      expect(state.list).toHaveBeenCalledExactlyOnceWith({
        keyword: "原关键词",
        page: mode === "create" ? 1 : 3,
        pageSize: 50,
      });
      expect(host.querySelector("input")?.value).toBe("原关键词");
      expect(host.querySelectorAll("[data-row]")).toHaveLength(1);
    },
  );
});
