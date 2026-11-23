import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { useAiAnnotationPanel } from "./useAiAnnotationPanel";

vi.mock("@/api/image-annotation-ai", () => ({
  getImageAnnotationAiModels: vi.fn(async () => [
    { id: "model", name: "模型" },
  ]),
  getImageAnnotationPromptModels: vi.fn(async () => [
    { id: "sam", name: "Segment Anything 1.0", labels: [] },
    { id: "sam-2", name: "Segment Anything 2.0", labels: [] },
    { id: "sam-3", name: "Segment Anything 3.0", labels: ["小轿车", "公交车"] },
  ]),
  getImageAnnotationProjectLabels: vi.fn(async () => [
    { id: "road-car", label: "小轿车", color: "#1677ff" },
    { id: "road-bus", label: "公交车", color: "#fa8c16" },
  ]),
}));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
});

/** 挂载实际生命周期，验证多选、选区和取消不会生成标注或丢失草稿。 */
function mountPanel() {
  const props = reactive({
    light: true,
    disabled: false,
    running: false,
    contextKey: "sample-1:1",
  });
  const run = vi.fn();
  const open = vi.fn();
  let panel!: ReturnType<typeof useAiAnnotationPanel>;
  const app = createApp({
    setup() {
      panel = useAiAnnotationPanel(props, open, run);
      return () => h("div");
    },
  });
  const host = document.createElement("div");
  document.body.append(host);
  app.use(i18n).mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
  });
  return { panel, props, run, open };
}
describe("项目模型面板", () => {
  it.each(["sam", "sam-2", "sam-3"])(
    "%s支持框选区域回填并随分割请求提交，重置清空",
    async (modelId) => {
      const { panel, run } = mountPanel();
      await panel.handleOpenChange(true);
      panel.tab.value = "prompt";
      panel.promptModelId.value = modelId;
      await nextTick();
      panel.handlePickRegion();
      expect(panel.canvasTask.value).toBe("region");
      const region = { x: 10, y: 15, width: 40, height: 45 };
      panel.handleRegion(region);
      expect(panel.canvasTask.value).toBeUndefined();
      expect(panel.promptRegion.value).toEqual(region);
      expect(panel.open.value).toBe(true);
      expect(panel.modelRegion.value).toBeUndefined();
      expect(panel.autoRegion.value).toBeUndefined();
      panel.promptInvalid.value = true;
      expect(panel.cannotRun.value).toBe(true);
      panel.promptInvalid.value = false;
      panel.handlePrompt({
        kind: "box",
        box: { x: 20, y: 25, width: 10, height: 15 },
      });
      expect(run).toHaveBeenLastCalledWith(
        expect.objectContaining({ modelId, region }),
      );
      panel.handleReset();
      expect(panel.promptRegion.value).toBeUndefined();
      expect(panel.promptInvalid.value).toBe(false);
    },
  );
  it("分割3.0映射独立保留，低版本不提交隐藏映射，置信度随请求提交", async () => {
    const { panel, run } = mountPanel();
    await panel.handleOpenChange(true);
    panel.tab.value = "prompt";
    await nextTick();
    expect(panel.promptModelId.value).toBe("sam");
    expect(panel.supportsPromptMapping.value).toBe(false);
    panel.promptModelId.value = "sam-3";
    await nextTick();
    expect(panel.supportsPromptMapping.value).toBe(true);
    panel.promptMappings.value = [
      { sourceLabel: "小轿车", targetLabel: "行人" },
    ];
    panel.promptConfidence.value = 0.75;
    const prompt = {
      kind: "box" as const,
      box: { x: 10, y: 10, width: 20, height: 30 },
    };
    panel.handlePrompt(prompt);
    expect(run).toHaveBeenLastCalledWith(
      expect.objectContaining({
        modelId: "sam-3",
        confidence: 0.75,
        mappings: [{ sourceLabel: "小轿车", targetLabel: "行人" }],
      }),
    );
    panel.promptModelId.value = "sam-2";
    await nextTick();
    panel.handlePrompt(prompt);
    expect(run).toHaveBeenLastCalledWith(
      expect.objectContaining({ modelId: "sam-2", mappings: undefined }),
    );
    panel.promptModelId.value = "sam-3";
    await nextTick();
    expect(panel.promptMappings.value).toEqual([
      { sourceLabel: "小轿车", targetLabel: "行人" },
    ]);
    panel.promptMappings.value = [];
    expect(panel.cannotRun.value).toBe(true);
    panel.handleReset();
    expect(panel.promptModelId.value).toBe("sam");
    expect(panel.promptConfidence.value).toBe(0.5);
    expect(panel.promptMappings.value).toHaveLength(2);
  });
  it("多选示例标签、框选回填、运行请求及重置按当前页签工作", async () => {
    const { panel, run } = mountPanel();
    await panel.handleOpenChange(true);
    expect(panel.projectLabels.value.map((item) => item.label)).toEqual([
      "小轿车",
      "公交车",
    ]);
    expect(panel.cannotRun.value).toBe(true);
    panel.toggleProjectLabel("road-car");
    panel.toggleProjectLabel("road-bus");
    expect(panel.cannotRun.value).toBe(false);
    panel.handlePickRegion();
    expect(panel.canvasTask.value).toBe("region");
    const region = { x: 20, y: 30, width: 40, height: 50 };
    panel.handleRegion(region);
    expect(panel.open.value).toBe(true);
    expect(panel.canvasTask.value).toBeUndefined();
    panel.handleRun();
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "model",
        projectLabelIds: ["road-car", "road-bus"],
        region,
      }),
    );
    panel.toggleProjectLabel("road-bus");
    expect(panel.selectedLabelIds.value).toEqual(["road-car"]);
    panel.handleReset();
    expect(panel.selectedLabelIds.value).toEqual([]);
    expect(panel.modelRegion.value).toBeUndefined();
  });
  it("Esc只取消框选，第二次关闭；切帧取消区域输入，运行中禁止交互", async () => {
    const { panel, props, run } = mountPanel();
    await panel.handleOpenChange(true);
    panel.toggleProjectLabel("road-car");
    panel.handlePickRegion();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(panel.canvasTask.value).toBeUndefined();
    expect(panel.open.value).toBe(true);
    props.running = true;
    await nextTick();
    panel.toggleProjectLabel("road-bus");
    panel.handlePickRegion();
    panel.handleRun();
    expect(panel.selectedLabelIds.value).toEqual(["road-car"]);
    expect(panel.canvasTask.value).toBeUndefined();
    expect(run).not.toHaveBeenCalled();
    props.running = false;
    props.contextKey = "sample-1:2";
    await nextTick();
    expect(panel.open.value).toBe(false);
  });
});
