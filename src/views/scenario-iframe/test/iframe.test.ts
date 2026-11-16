import { createApp, h, nextTick, type App } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import CommonIframe from "./components/CommonIframe.vue";
import { createWorkbenchSession } from "./session";

let app: App | undefined;
let client: ScenarioMessageClient | undefined;
afterEach(() => {
  app?.unmount();
  client?.destroy();
  app = undefined;
  client = undefined;
  document.body.replaceChildren();
  vi.useRealTimers();
});

it("retries with a fresh deadline and rejects old window readiness", async () => {
  vi.useFakeTimers();
  client = new ScenarioMessageClient({ log: false });
  const session = createWorkbenchSession(client, "embodied", {
    taskId: "1",
    itemId: "2",
    mode: "annotation",
  });
  const panel = {
    id: "property",
    layoutId: "action-property-panel",
    platformType: "property" as const,
    width: 328,
    createBy: {
      type: "button" as const,
      labelKey: "scenarioWorkbench.property",
    },
  };
  const waiting = vi.fn(),
    ready = vi.fn();
  const root = document.createElement("div");
  document.body.append(root);
  app = createApp({
    render: () =>
      h(CommonIframe, { panel, session, onWaiting: waiting, onReady: ready }),
  });
  app.use(i18n);
  app.mount(root);
  await nextTick();
  const oldFrame = root.querySelector("iframe")!;
  const oldWindow = oldFrame.contentWindow;
  vi.advanceTimersByTime(10000);
  oldFrame.dispatchEvent(new Event("error"));
  await nextTick();
  const retry = Array.from(root.querySelectorAll("button")).find((button) =>
    button.textContent?.includes("重新创建"),
  );
  expect(retry).toBeDefined();
  retry?.click();
  await nextTick();
  expect(waiting).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(20001);
  await nextTick();
  expect(root.textContent).toContain("等待面板业务就绪");
  expect(root.textContent).not.toContain("面板创建或加载失败");
  const data = {
    channel: "scenario-annotation",
    protocolVersion: "1.0",
    source: "property",
    target: "object",
    type: "PLATFORM_READY",
  };
  window.dispatchEvent(
    new MessageEvent("message", {
      source: oldWindow,
      origin: location.origin,
      data,
    }),
  );
  expect(ready).not.toHaveBeenCalled();
  const newFrame = root.querySelector("iframe")!;
  window.dispatchEvent(
    new MessageEvent("message", {
      source: newFrame.contentWindow,
      origin: location.origin,
      data,
    }),
  );
  await nextTick();
  expect(ready).toHaveBeenCalledWith(panel.layoutId);
});
