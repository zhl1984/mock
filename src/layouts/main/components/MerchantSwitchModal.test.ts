import { createApp, h, nextTick, ref, type FunctionalComponent } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import MerchantSwitchModal from "./MerchantSwitchModal.vue";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  switch: vi.fn(),
  reload: vi.fn(),
}));
vi.mock("@/api/header-merchant", () => ({
  getSwitchableAccountsApi: mocks.load,
  switchAccountApi: mocks.switch,
}));
vi.mock("@/layouts/main/merchant-session", () => ({
  reloadMerchantSession: mocks.reload,
}));

vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");
  return {
    // 纯函数替身只保留外部 UI 契约，不测试第三方组件内部实现。
    Modal: ((props, { slots }) =>
      props.open
        ? h("div", [slots.default?.(), slots.footer?.()])
        : null) as FunctionalComponent<{ open: boolean }>,
    Button: ((props, { slots }) =>
      h(
        "button",
        {
          // 函数组件不做 Boolean prop 转换，静态 disabled 的空字符串也表示禁用。
          disabled:
            (props.disabled != null && props.disabled !== false) ||
            props.loading,
          onClick: props.onClick,
        },
        slots.default?.(),
      )) as FunctionalComponent<{
      disabled?: boolean;
      loading?: boolean;
      onClick?: () => void;
    }>,
    Spin: ((_props, { slots }) =>
      h("div", slots.default?.())) as FunctionalComponent,
    Empty: ((props) => h("div", props.description)) as FunctionalComponent<{
      description: string;
    }>,
    InputSearch: ((props) =>
      h("input", {
        value: props.value,
        disabled: props.disabled,
        onInput: (event: Event) =>
          props["onUpdate:value"]?.((event.target as HTMLInputElement).value),
        onKeyup: (event: KeyboardEvent) => {
          if (event.key === "Enter") props.onSearch?.();
        },
      })) as FunctionalComponent<{
      value?: string;
      disabled?: boolean;
      "onUpdate:value"?: (value: string) => void;
      onSearch?: () => void;
    }>,
    Pagination: ((props) =>
      h(
        "button",
        {
          disabled: props.disabled,
          onClick: () => props.onChange?.(2),
        },
        "第二页",
      )) as FunctionalComponent<{
      disabled?: boolean;
      onChange?: (page: number) => void;
    }>,
  };
});

const current = {
  userId: 101,
  merchantId: 21,
  name: "当前商户A",
  contact: "张三",
  loginName: "user-a",
};
const target = {
  ...current,
  userId: 305,
  merchantId: 56,
  name: "商户B",
  loginName: "user-b",
};
/** 固定顶部账号不受分页和搜索结果影响。 */
function result(list = [current, target], pageNo = 1) {
  return { currentAccount: current, pageNo, pageSize: 10, total: 11, list };
}
const cleanups: Array<() => void> = [];
/** 等待业务 Promise 和模板更新，不依赖组件内部状态。 */
async function settle() {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
    await nextTick();
  }
}
/** 轻量替换外部 UI，保留按钮禁用、事件、插槽与分页交互契约。 */
function mountModal() {
  const open = ref(true);
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(MerchantSwitchModal, {
        open: open.value,
        "onUpdate:open": (value: boolean) => {
          open.value = value;
        },
      }),
  });
  app.use(i18n);
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { host, open };
}
/** 按可见文本查找按钮，防止测试耦合 CSS 或模板结构。 */
function buttons(host: HTMLElement, text: string) {
  return [...host.querySelectorAll<HTMLButtonElement>("button")].filter(
    (item) => item.textContent === text,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.load.mockResolvedValue(result());
});
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

describe("商户切换弹窗", () => {
  it("打开加载第一页，当前账号禁用；翻页后搜索重置第一页", async () => {
    const { host } = mountModal();
    await settle();
    expect(mocks.load).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: 10,
      keyword: "",
    });
    expect(buttons(host, "当前商户").every((button) => button.disabled)).toBe(
      true,
    );
    buttons(host, "第二页")[0]!.click();
    await settle();
    expect(mocks.load).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: 10,
      keyword: "",
    });
    const input = host.querySelector("input")!;
    input.value = " B ";
    input.dispatchEvent(new Event("input"));
    await nextTick();
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
    await settle();
    expect(mocks.load).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: 10,
      keyword: "B",
    });
  });
  it("切换成功仅调用一次，重载前禁止关闭和重复切换", async () => {
    let finish!: () => void;
    mocks.switch.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { host, open } = mountModal();
    await settle();
    buttons(host, "切换")[0]!.click();
    buttons(host, "切换")[0]!.click();
    await settle();
    buttons(host, "关闭")[0]!.click();
    expect(open.value).toBe(true);
    expect(mocks.switch).toHaveBeenCalledExactlyOnceWith(305);
    expect(mocks.reload).not.toHaveBeenCalled();
    finish();
    await settle();
    expect(mocks.reload).toHaveBeenCalledTimes(1);
  });
  it("切换失败不重载并恢复重试", async () => {
    mocks.switch.mockRejectedValue(new Error("失败"));
    const { host, open } = mountModal();
    await settle();
    buttons(host, "切换")[0]!.click();
    await settle();
    expect(mocks.reload).not.toHaveBeenCalled();
    expect(open.value).toBe(true);
    expect(buttons(host, "切换")[0]!.disabled).toBe(false);
  });
  it("列表失败可重试，关闭重新打开重置查询", async () => {
    mocks.load.mockRejectedValueOnce(new Error("失败"));
    const { host, open } = mountModal();
    await settle();
    buttons(host, "重新加载")[0]!.click();
    await settle();
    expect(host.textContent).toContain("商户B");
    open.value = false;
    await settle();
    open.value = true;
    await settle();
    expect(mocks.load).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: 10,
      keyword: "",
    });
  });
  it("较早的慢响应不覆盖新的分页结果", async () => {
    let finish!: (value: ReturnType<typeof result>) => void;
    const { host } = mountModal();
    await settle();
    mocks.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    buttons(host, "第二页")[0]!.click();
    await settle();
    mocks.load.mockResolvedValueOnce(result([{ ...target, name: "最新结果" }]));
    const input = host.querySelector("input")!;
    input.value = "最新";
    input.dispatchEvent(new Event("input"));
    await nextTick();
    input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
    await settle();
    finish(result([{ ...target, name: "旧结果" }], 2));
    await settle();
    expect(host.textContent).toContain("最新结果");
    expect(host.textContent).not.toContain("旧结果");
  });
});
