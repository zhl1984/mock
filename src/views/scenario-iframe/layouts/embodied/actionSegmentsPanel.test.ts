import { createApp, nextTick } from "vue";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { ScenarioMessage } from "@/views/scenario-iframe/type";
import Panel from "./ActionSegmentsPanel.vue";
import { emptyAction } from "./actionProperty";

vi.mock("vue-router", () => ({ useRoute: () => ({ params: {} }) }));
vi.mock("@/utils", () => ({ default: {} }));
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));

it("无默认激活，点击同步表单，属性只更新当前项，外部切换与 READY 不循环", async () => {
  let receive: (event: ScenarioMessage<string>) => void = () => {};
  const stop = vi.fn();
  const sync = vi.fn();
  const activate = vi.fn();
  const root = document.createElement("div");
  const app = createApp(Panel, {
    registerMessageHandler: (handler: typeof receive) => {
      receive = handler;
      return stop;
    },
    onSync: sync,
    onActivate: activate,
  }).use(i18n);
  app.mount(root);
  /** 模拟管理器已经验证来源的业务消息。 */
  function send(
    type: string,
    payload: unknown,
    source: "scenario" | "property" = "scenario",
  ) {
    receive({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source,
      target: "object",
      type,
      payload,
    });
  }
  try {
    send("ACTION_SEGMENTS_SYNC", {
      items: [1, 2].map((id) => ({ id, name: "", ...emptyAction() })),
    });
    await nextTick();
    expect(root.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(sync).toHaveBeenLastCalledWith(emptyAction());
    root.querySelector<HTMLButtonElement>("button")?.click();
    expect(activate).toHaveBeenLastCalledWith({ id: 1 });
    send(
      "ACTION_PROPERTY_FORM_SYNC",
      { ...emptyAction(), values: { hand: "left" }, status: "confirmed" },
      "property",
    );
    send("ACTION_SEGMENT_ID_CHANGE", { id: 2 });
    expect(sync).toHaveBeenLastCalledWith(emptyAction());
    send("ACTION_SEGMENT_ID_CHANGE", { id: 1 });
    expect(sync.mock.lastCall?.[0].values).toEqual({ hand: "left" });
    send("ACTION_PROPERTY_FORM_READY", undefined, "property");
    expect(sync.mock.lastCall?.[0].status).toBe("confirmed");
    expect(activate).toHaveBeenCalledTimes(1);
    await nextTick();
    expect(root.querySelector('[aria-pressed="true"]')?.textContent).toContain(
      "1",
    );
  } finally {
    app.unmount();
  }
  expect(stop).toHaveBeenCalledOnce();
});
