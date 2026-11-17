import type { WorkbenchConfig, WorkbenchConnection } from "../types";
import {
  initScenarioMessageHandler,
  createScenarioFrames,
  onSave,
  onSubmit,
  updateScenarioContext,
  removeScenarioFrame,
  getScenarioFrames,
  destroyScenario,
} from "./scenario.js";

/** 测试布局分批挂载容器，此适配层不属于场景接入流程。 */
export function createEmbodiedConnection(
  options: Parameters<NonNullable<WorkbenchConfig["createClient"]>>[0],
): WorkbenchConnection {
  const forward = (type: string, payload: unknown) =>
    options.onMessage?.({
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "platform",
      target: "scenario",
      type,
      payload,
    });
  initScenarioMessageHandler(
    {
      onReady: (payload) => forward("PLATFORM_READY", payload),
      onFrameLocate: (payload) => forward("PLATFORM_FRAME_LOCATE", payload),
      onAnnotationToolClick: (payload) =>
        forward("PLATFORM_ANNOTATION_TOOL_CLICK", payload),
      onAnnotationSync: (payload) =>
        forward("PLATFORM_ANNOTATION_SYNC", payload),
      onStateChange: (payload) => forward("PLATFORM_STATE_CHANGE", payload),
      onAnnotationsRemove: options.onAnnotationsRemove,
      onAnnotationActive: options.onAnnotationActive,
    },
    options.params,
  );
  return {
    removeIframe: removeScenarioFrame,
    getRecipients: getScenarioFrames,
    setContext: updateScenarioContext,
    destroy: destroyScenario,
    // 通用按钮沿用只收集约定，不能调用场景示例中的真实保存提交。
    collectData: (purpose, settings) =>
      purpose === "annotation-draft"
        ? onSave({ collectOnly: true, options: settings })
        : onSubmit({ collectOnly: true, options: settings }),
  };
}

let containers:
  | Record<
      "annotations" | "actions" | "actionProperties" | "global",
      HTMLElement
    >
  | undefined;
/** 容器由 CommonIframe 管理，四个 iframe 的实际创建统一调用接入示例。 */
export const createEmbodiedFrame: NonNullable<
  WorkbenchConfig["createFrame"]
> = (panel, container) => {
  containers ??= {
    annotations: document.createElement("div"),
    actions: document.createElement("div"),
    actionProperties: document.createElement("div"),
    global: document.createElement("div"),
  };
  const frames = createScenarioFrames(
    containers.annotations,
    containers.actions,
    containers.actionProperties,
    containers.global,
  );
  const frame = frames[panel.platformType as keyof typeof frames];
  if (!frame) throw new Error(`Unsupported embodied panel: ${panel.layoutId}`);
  container.append(frame);
  return frame;
};
