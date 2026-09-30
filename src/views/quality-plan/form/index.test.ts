import { createApp, h, nextTick, type SetupContext } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { QualityPlan } from "@/api/quality-plan";
import QualityPlanPage from "./index.vue";

const state = vi.hoisted(() => ({
  detail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock("@/api/quality-plan", () => ({
  getQualityPlanDetailApi: state.detail,
  createQualityPlanApi: state.create,
  updateQualityPlanApi: state.update,
  getQualityPlanErrorMessage: (error: Error) => error.message,
}));
vi.mock("ant-design-vue", () => ({
  message: { error: state.error, success: state.success },
}));
vi.mock("../components/QualityPlanForm.vue", async () => {
  const { h, ref } = await import("vue");
  return {
    default: {
      props: {
        mode: String,
        plan: Object,
        detailLoading: Boolean,
        submitting: Boolean,
      },
      emits: ["submit", "cancel"],
      setup(
        props: { mode: string; plan: QualityPlan | null },
        { emit }: SetupContext,
      ) {
        const name = ref("未保存草稿");
        // 保留一份本地草稿，验证父页面失败重试时不卸载或重置表单。
        return () =>
          h("section", { "data-mode": props.mode }, [
            h("output", String(props.plan?.id ?? "")),
            h("input", { value: name.value }),
            h("button", {
              "data-action": "submit",
              onClick: () =>
                emit("submit", {
                  name: name.value,
                  description: "",
                  levels: [],
                }),
            }),
            h("button", {
              "data-action": "cancel",
              onClick: () => emit("cancel"),
            }),
          ]);
      },
    },
  };
});

const cleanups: Array<() => void> = [];

/** 提供独立详情，校验路由 ID 确实传入详情及修改接口。 */
function detail(id: number): QualityPlan {
  return { id, name: `方案${id}`, description: "", levels: [] };
}

/** 挂载真实内存路由，覆盖直接访问、组件复用与提交期间导航守卫。 */
async function mountPage(path: string) {
  const saved = vi.fn();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/quality-plan",
        name: "quality-plan",
        component: { render: () => h("div", "列表") },
      },
      ...(["create", "view", "edit"] as const).map((mode) => ({
        path:
          mode === "create"
            ? "/quality-plan/create"
            : `/quality-plan/:id${mode === "edit" ? "/edit" : ""}`,
        name: `quality-plan-${mode}`,
        component: QualityPlanPage,
        props: { mode },
      })),
    ],
  });
  await router.push(path);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp({ render: () => h(RouterView, { onSaved: saved }) });
  app.use(i18n).use(router);
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  return { host, router, saved };
}

/** 通过子组件公开事件触发保存或取消，不访问页面内部状态。 */
function click(host: HTMLElement, action: "submit" | "cancel") {
  host.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!.click();
}

beforeEach(() => {
  vi.clearAllMocks();
  state.detail.mockReset().mockImplementation(async (id: number) => detail(id));
  state.create.mockReset().mockResolvedValue(detail(99));
  state.update.mockReset().mockResolvedValue(detail(7));
});
afterEach(() => cleanups.splice(0).forEach((dispose) => dispose()));

describe("质量方案路由表单", () => {
  it.each(["view", "edit"] as const)(
    "直达 %s 使用真实详情 ID，查看不允许提交",
    async (mode) => {
      const { host, router, saved } = await mountPage(
        `/quality-plan/7${mode === "edit" ? "/edit" : ""}`,
      );
      await vi.waitFor(() =>
        expect(host.querySelector("output")?.textContent).toBe("7"),
      );
      expect(state.detail).toHaveBeenCalledWith(7);
      expect(host.querySelector("section")?.dataset.mode).toBe(mode);
      click(host, "submit");
      if (mode === "view") {
        await nextTick();
        expect(state.update).not.toHaveBeenCalled();
        expect(router.currentRoute.value.name).toBe("quality-plan-view");
      } else {
        await vi.waitFor(() =>
          expect(router.currentRoute.value.name).toBe("quality-plan"),
        );
        expect(state.update).toHaveBeenCalledWith(
          7,
          expect.objectContaining({ name: "未保存草稿" }),
        );
        expect(saved).toHaveBeenCalledExactlyOnceWith("edit");
      }
      expect(state.create).not.toHaveBeenCalled();
    },
  );

  it("新建失败保留草稿，连续提交和提交期间导航被阻止，成功后返回", async () => {
    state.create.mockRejectedValueOnce(new Error("保存失败"));
    const { host, router, saved } = await mountPage("/quality-plan/create");
    click(host, "submit");
    await vi.waitFor(() =>
      expect(state.error).toHaveBeenCalledWith("保存失败"),
    );
    expect(host.querySelector("input")?.value).toBe("未保存草稿");
    expect(router.currentRoute.value.name).toBe("quality-plan-create");
    let resolveSave!: (value: QualityPlan) => void;
    state.create.mockImplementationOnce(
      () =>
        new Promise<QualityPlan>((resolve) => {
          resolveSave = resolve;
        }),
    );
    click(host, "submit");
    click(host, "submit");
    click(host, "cancel");
    await router.push("/quality-plan/7/edit");
    expect(router.currentRoute.value.name).toBe("quality-plan-create");
    await router.push("/quality-plan");
    expect(router.currentRoute.value.name).toBe("quality-plan-create");
    expect(state.create).toHaveBeenCalledTimes(2);
    resolveSave(detail(99));
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("quality-plan"),
    );
    expect(saved).toHaveBeenCalledExactlyOnceWith("create");
    expect(state.detail).not.toHaveBeenCalled();
  });

  it("切换详情 ID 后忽略旧响应", async () => {
    let resolveOld!: (value: QualityPlan) => void;
    state.detail.mockImplementationOnce(
      () =>
        new Promise<QualityPlan>((resolve) => {
          resolveOld = resolve;
        }),
    );
    const { host, router } = await mountPage("/quality-plan/1/edit");
    await router.push("/quality-plan/2/edit");
    await vi.waitFor(() =>
      expect(host.querySelector("output")?.textContent).toBe("2"),
    );
    resolveOld(detail(1));
    await nextTick();
    await nextTick();
    expect(host.querySelector("output")?.textContent).toBe("2");
  });

  it.each(["invalid", "0", "9007199254740992", "7"])(
    "非法 ID 或详情失败返回列表而非进入新增：%s",
    async (id) => {
      state.detail.mockRejectedValueOnce(new Error("详情不存在"));
      const { router } = await mountPage(`/quality-plan/${id}/edit`);
      await vi.waitFor(() =>
        expect(router.currentRoute.value.name).toBe("quality-plan"),
      );
      expect(state.detail).toHaveBeenCalledTimes(id === "7" ? 1 : 0);
      expect(state.error).toHaveBeenCalledTimes(1);
      expect(state.create).not.toHaveBeenCalled();
    },
  );
});
