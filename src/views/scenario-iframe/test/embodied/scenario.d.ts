import type {
  ScenarioMessageClient,
  ScenarioMessageClientOptions,
  ScenarioCollectedData,
} from "@/views/scenario-iframe/messages/scenario";

/** 场景逐项处理平台业务，不存在通用消息转交。 */
export interface ScenarioHandlers {
  onFrameLocate?(payload: { frameId: number }): void;
  onReady?(payload: unknown): void;
  onAnnotationToolClick?(payload: unknown): void;
  onAnnotationSync?(payload: unknown): void;
  onStateChange?(payload: unknown): void;
  onAnnotationsRemove?: ScenarioMessageClientOptions["onAnnotationsRemove"];
  onAnnotationActive?: ScenarioMessageClientOptions["onAnnotationActive"];
}
/** 第一步：初始化私有 SDK。 */
export function initScenarioMessageHandler(
  handlers: ScenarioHandlers,
  context?: ScenarioMessageClientOptions["params"],
): void;
/** 第二步：传入四个容器，地址取 SDK 参数。 */
export function createScenarioFrames(
  annotations: HTMLElement,
  actions: HTMLElement,
  actionProperties: HTMLElement,
  global: HTMLElement,
): Record<
  "annotations" | "actions" | "actionProperties" | "global",
  HTMLIFrameElement
>;
/** 第三步：新增片段后同步概要。 */
export function onCreateActionSegment(
  state: unknown,
): ReturnType<ScenarioMessageClient["post"]>;
/** 修改片段后同步概要。 */
export function onUpdateActionSegment(
  state: unknown,
): ReturnType<ScenarioMessageClient["post"]>;
/** 激活或确认平台片段变化。 */
export function onSegmentAction(
  state: unknown,
): ReturnType<ScenarioMessageClient["post"]>;
/** 场景元信息就绪且面板 READY 后发送。 */
export function onVideoMetadata(
  metadata: import("@/views/scenario-iframe/layouts/embodied/videoPosition").VideoMetadata,
): ReturnType<ScenarioMessageClient["post"]>;
/** 必须传入展示模式与播放位置，fps 为当前帧号。 */
export function onTimeChange(
  position: import("@/views/scenario-iframe/layouts/embodied/videoPosition").VideoPosition,
): ReturnType<ScenarioMessageClient["post"]>;
/** 第四步：新增单条标注。 */
export function onAddAnnotation(annotation: unknown): void;
/** 更新单条标注。 */
export function onUpdateAnnotation(annotation: unknown): void;
/** 删除指定标注。 */
export function onRemoveAnnotation(annotation: unknown): void;
/** 测试只收集选项，超时沿用 SDK。 */
interface CollectOnlyOptions {
  collectOnly: true;
  options?: Parameters<ScenarioMessageClient["collectData"]>[1];
}
/** 第五步：只收集暂存结果。 */
export function onSave(
  options: CollectOnlyOptions,
): Promise<ScenarioCollectedData[]>;
/** 真实暂存。 */
export function onSave(options?: {
  collectOnly?: false;
}): ReturnType<ScenarioMessageClient["saveAnnotations"]>;
/** 只校验与收集提交结果。 */
export function onSubmit(
  options: CollectOnlyOptions,
): Promise<ScenarioCollectedData[]>;
/** 真实提交。 */
export function onSubmit(options?: {
  collectOnly?: false;
}): ReturnType<ScenarioMessageClient["submitAnnotations"]>;
/** 活动计时返回销毁函数。 */
export function startScenarioTracking(
  taskId: number,
  itemId: number,
  tick: (formatted: string) => void,
): () => void;
/** 通知面板主题和语言变化。 */
export function updateScenarioContext(
  context: Parameters<ScenarioMessageClient["setContext"]>[0],
): void;
/** 关闭一个面板。 */
export function removeScenarioFrame(frame: HTMLIFrameElement): void;
/** 获取已登记面板。 */
export function getScenarioFrames(
  target?: Parameters<ScenarioMessageClient["getRecipients"]>[0],
): ReturnType<ScenarioMessageClient["getRecipients"]>;
/** 销毁通信及全部面板。 */
export function destroyScenario(): void;
