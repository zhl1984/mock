import { createApp, h, nextTick, reactive } from "vue";
import { createI18n } from "vue-i18n";
import { Modal } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "@/locales/messages/label-template";
import ModelMatchCard from "./ModelMatchCard.vue";

const cleanups: (() => void)[] = [];
/** 受控父草稿和真实 Switch 验证状态流；确认回调由测试明确选择取消或确认。 */
function mountCard() {
  const state = reactive({ checked: true, disabled: false });
  const destroy = vi.fn();
  const confirm = vi
    .spyOn(Modal, "confirm")
    .mockReturnValue({ destroy, update: vi.fn() });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(ModelMatchCard, {
        ...state,
        "onUpdate:checked": (checked: boolean) => {
          state.checked = checked;
        },
      }),
  });
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": { labelTemplate: messages } },
    }),
  );
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { state, host, confirm, destroy, app };
}
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.restoreAllMocks();
});

describe("模型匹配开关", () => {
  it("关闭先确认、取消保持开启，确认后可直接重新开启", async () => {
    const { state, host, confirm } = mountCard();
    expect(state.checked).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    const toggle = host.querySelector<HTMLButtonElement>('[role="switch"]')!;
    toggle.click();
    await nextTick();
    expect(state.checked).toBe(true);
    const cancelled = confirm.mock.calls[0]![0]!;
    expect(cancelled.title).toBe("关闭匹配模型标签");
    expect(cancelled.content).toContain(
      "关闭并保存后将清除已配置的模型标签关系",
    );
    cancelled.afterClose?.();
    expect(state.checked).toBe(true);
    toggle.click();
    const accepted = confirm.mock.calls[1]![0]!;
    accepted.onOk?.();
    accepted.afterClose?.();
    await nextTick();
    expect(state.checked).toBe(false);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    toggle.click();
    await nextTick();
    expect(state.checked).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("保存中禁止切换，弹窗期间重复点击不会叠加，卸载时销毁弹窗", async () => {
    const { state, host, confirm, destroy, app } = mountCard();
    const toggle = host.querySelector<HTMLButtonElement>('[role="switch"]')!;
    state.disabled = true;
    await nextTick();
    toggle.click();
    expect(confirm).not.toHaveBeenCalled();
    state.disabled = false;
    await nextTick();
    toggle.click();
    toggle.click();
    expect(confirm).toHaveBeenCalledOnce();
    state.disabled = true;
    await nextTick();
    confirm.mock.calls[0]![0]!.onOk?.();
    expect(state.checked).toBe(true);
    app.unmount();
    expect(destroy).toHaveBeenCalledOnce();
    cleanups.length = 0;
    host.remove();
  });
});
