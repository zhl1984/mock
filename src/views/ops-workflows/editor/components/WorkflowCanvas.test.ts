import { createApp, h, nextTick, ref } from "vue";
import { createI18n } from "vue-i18n";
import { expect, it } from "vitest";
import type { WorkflowGraph } from "@/api/ops-workflows";
import opsCanvas from "@/locales/messages/ops-canvas";
import opsDriving from "@/locales/messages/ops-driving";
import Canvas from "./WorkflowCanvas.vue";
import { connect, socket, specFor } from "./canvas-model";
const graph: WorkflowGraph = {
  nodes: ["DrivingSource", "DatasetFilter", "DrivingPair", "DrivingAI"].map(
    (type, i) => ({ id: String(i), type, x: i * 330, y: 0, params: {} }),
  ),
  links: [
    { from: "0", output: "SAMPLES", to: "1", input: "SAMPLES" },
    { from: "1", output: "SAMPLES", to: "2", input: "SAMPLES" },
  ],
};
it("replaces only the target input and rejects incompatible ports", () => {
  const link = { from: "0", output: "SAMPLES", to: "2", input: "SAMPLES" };
  expect(connect(graph, link)?.links).toEqual([graph.links[0], link]);
  expect(
    connect(graph, { ...link, from: "3", output: "DRAFTS" }),
  ).toBeUndefined();
  expect(connect(graph, { ...link, input: "REWORK" })).toBeUndefined();
  expect(connect(graph, { ...link, from: "2" })).toBeUndefined();
  expect(graph.links[1].from).toBe("1");
});
it("anchors the input and output sockets on opposite edges", () => {
  expect(specFor("DatasetFilter").defaults).toHaveProperty("deduplicate");
  expect(socket(graph.nodes[1], "SAMPLES", false)).toEqual({ x: 339, y: 50 });
  expect(socket(graph.nodes[1], "SAMPLES", true)).toEqual({ x: 571, y: 50 });
  const wide = { ...graph.nodes[1]!, width: 420 };
  expect(socket(wide, "SAMPLES", false)).toEqual({ x: 339, y: 50 });
  expect(socket(wide, "SAMPLES", true)).toEqual({ x: 741, y: 50 });
});
it("updates the parent graph through search, numeric edits, keyboard movement and deletion", async () => {
  const model = ref<WorkflowGraph>({ nodes: [], links: [] });
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({
    render: () =>
      h(Canvas, {
        graph: model.value,
        "onUpdate:graph": (g: WorkflowGraph) => {
          model.value = g;
        },
      }),
  });
  app
    .use(
      createI18n({
        legacy: false,
        locale: "zh",
        messages: { zh: { opsCanvas, opsDriving } },
      }),
    )
    .mount(root);
  try {
    root.querySelector("button")!.click();
    await nextTick();
    const search = root.querySelector("input")!;
    search.value = "传感器配对";
    search.dispatchEvent(new Event("input"));
    await nextTick();
    search.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await nextTick();
    const node = model.value.nodes[0];
    expect(node.type).toBe("DrivingPair");
    const field = root.querySelector<HTMLInputElement>("input[type=number]")!;
    field.value = "3";
    field.dispatchEvent(new Event("change"));
    await nextTick();
    expect(model.value.nodes[0].params.tolerance).toBe(3);
    const handle = root.querySelector("article button")!;
    handle.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(model.value.nodes[0].x).toBe(node.x + 10);
    handle.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );
    await nextTick();
    expect(model.value.nodes).toHaveLength(0);

    const apiButton = Array.from(root.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("接口节点"),
    )!;
    apiButton.click();
    await nextTick();
    const apiSearch = root.querySelector<HTMLInputElement>(
      'input[aria-label="搜索接口名称、模块、方法或路径"]',
    )!;
    apiSearch.value = "GET /api/datasets/{datasetId}/items";
    apiSearch.dispatchEvent(new Event("input"));
    await nextTick();
    apiSearch.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await nextTick();
    expect(model.value.nodes[0].params.documentedApi).toBe(
      "GET /api/datasets/{datasetId}/items",
    );
    expect(model.value.nodes[0].custom?.name).toBe("分页查询当前可见的样本");
    expect(JSON.parse(model.value.nodes[0].custom!.parameters)).toEqual({
      datasetId: "",
    });
  } finally {
    app.unmount();
    root.remove();
  }
});
