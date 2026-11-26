import { createApp, h, nextTick, ref } from "vue";
import { createI18n } from "vue-i18n";
import { expect, it } from "vitest";
import type { WorkflowGraph } from "@/api/ops-workflows";
import opsCanvas from "@/locales/messages/ops-canvas";
import Canvas from "./WorkflowCanvas.vue";
import { connect, socket, specFor } from "./canvas-model";
const graph: WorkflowGraph = {
  nodes: ["UNETLoader", "ModelSamplingAuraFlow", "KSampler", "CLIPLoader"].map(
    (type, i) => ({ id: String(i), type, x: i * 330, y: 0, params: {} }),
  ),
  links: [
    { from: "0", output: "MODEL", to: "1", input: "model" },
    { from: "1", output: "MODEL", to: "2", input: "model" },
  ],
};
it("replaces only the target input and rejects incompatible ports", () => {
  const link = { from: "0", output: "MODEL", to: "2", input: "model" };
  expect(connect(graph, link)?.links).toEqual([graph.links[0], link]);
  expect(
    connect(graph, { ...link, from: "3", output: "CLIP" }),
  ).toBeUndefined();
  expect(connect(graph, { ...link, input: "positive" })).toBeUndefined();
  expect(connect(graph, { ...link, from: "2" })).toBeUndefined();
  expect(graph.links[1].from).toBe("1");
});
it("provides sockets and editable widgets for the default workflow and checkpoint variant", () => {
  for (const [type, key] of [
    ["CLIPLoader", "clip_name"],
    ["VAELoader", "vae_name"],
    ["UNETLoader", "unet_name"],
    ["EmptySD3LatentImage", "width"],
    ["ModelSamplingAuraFlow", "shift"],
    ["CheckpointLoaderSimple", "ckpt_name"],
  ]) {
    expect(specFor(type).defaults).toHaveProperty(key);
  }
  expect(socket(graph.nodes[1], "model", false)).toEqual({ x: 339, y: 50 });
  expect(socket(graph.nodes[1], "MODEL", true)).toEqual({ x: 571, y: 50 });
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
        messages: { zh: { opsCanvas } },
      }),
    )
    .mount(root);
  try {
    root.querySelector("button")!.click();
    await nextTick();
    const search = root.querySelector("input")!;
    search.value = "AuraFlow";
    search.dispatchEvent(new Event("input"));
    await nextTick();
    search.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await nextTick();
    const node = model.value.nodes[0];
    expect(node.type).toBe("ModelSamplingAuraFlow");
    const field = root.querySelector<HTMLInputElement>("input[type=number]")!;
    field.value = "3";
    field.dispatchEvent(new Event("change"));
    await nextTick();
    expect(model.value.nodes[0].params.shift).toBe(3);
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
  } finally {
    app.unmount();
    root.remove();
  }
});
