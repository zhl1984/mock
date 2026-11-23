import { createApp, h, nextTick, type App, type SetupContext } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import { initScenarioMessageHandler, destroyScenario } from "./scenario.js";
import EmbodiedViewer from "./EmbodiedViewer.vue";
import type { ViewerObject } from "../types";

vi.mock("../components/CommonViewer.vue", () => ({
  default: (props: { onUpsert: (item: ViewerObject) => void }) =>
    h(
      "button",
      {
        "data-create-object": "",
        onClick: () =>
          props.onUpsert({
            id: "new-object",
            name: "商品 1",
            labelId: 379,
            frameId: 136674,
            time: 0,
          }),
      },
      "create",
    ),
}));

// 展开全部页签，只替换显示容器；实际 Viewer 事件及 SDK 发送链路保持真实。
vi.mock("ant-design-vue/es", async (original) => {
  const actual = await original<typeof import("ant-design-vue/es")>();
  const container = (_: unknown, { slots }: SetupContext) =>
    h("div", slots.default?.());
  return { ...actual, Tabs: container, TabPane: container };
});

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  destroyScenario();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it("sends the screenshot object structure through the actual Viewer and SDK", async () => {
  initScenarioMessageHandler({}, { taskId: "1", itemId: "2" });
  const post = vi
    .spyOn(ScenarioMessageClient.prototype, "post")
    .mockReturnValue(undefined);
  const host = document.body.appendChild(document.createElement("div"));
  app = createApp(EmbodiedViewer, {
    context: { taskId: "1", itemId: "2", mode: "annotation" },
  });
  app.use(i18n);
  app.mount(host);
  await nextTick();
  const button = host.querySelector<HTMLButtonElement>("[data-create-object]");
  expect(button).not.toBeNull();
  button!.click();
  expect(post).toHaveBeenCalledWith("ANNOTATIONS_SYNC", {
    action: "add",
    annotation: {
      id: "new-object",
      name: "商品 1",
      labelId: 379,
      frameId: 136674,
      generationType: "MANUAL",
      source: "HUMAN",
      reviewAction: "ADD",
      originObjectId: null,
      trackId: null,
      labelAttributes: {},
      classAttributes: {
        modelObject: null,
        frontObject: {
          frameIndex: 0,
          geometry: { points: [] },
          time: 0,
          type: "RECTANGLE",
        },
      },
    },
  });
});
