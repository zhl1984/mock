import type {
  ScenarioMessageClient,
  ScenarioMessageClientOptions,
} from "@/views/scenario-iframe/messages/scenario";

/** 按原始消息回调场景，不约束场景状态实现。 */
export interface ScenarioHandlers {
  onAnnotationToolClick?(payload: unknown): void;
  onAnnotationSync?(payload: unknown): void;
  onStateChange?(payload: unknown): void;
  onAnnotationsRemove?: ScenarioMessageClientOptions["onAnnotationsRemove"];
  onAnnotationActive?: ScenarioMessageClientOptions["onAnnotationActive"];
  onMessage?: ScenarioMessageClientOptions["onMessage"];
}
/** 创建文件内部客户端并返回给基座复用，不额外创建 SDK 实例。 */
export function initScenarioMessageHandler(
  handlers: ScenarioHandlers,
  context?: ScenarioMessageClientOptions["params"],
): ScenarioMessageClient;
/** 新增对象的原始消息示例。 */
export function onAddAnnotation(annotation: unknown): void;
/** 更新对象的原始消息示例。 */
export function onUpdateAnnotation(annotation: unknown): void;
/** 删除对象的原始消息示例。 */
export function onRemoveAnnotation(annotation: unknown): void;
/** 同步片段状态。 */
export function onStateChange(
  state: unknown,
): ReturnType<ScenarioMessageClient["post"]>;
/** 同步播放时间。 */
export function onCurrentTimeChange(
  time: number,
): ReturnType<ScenarioMessageClient["post"]>;
/** 返回销毁函数；切换样本或销毁界面时调用一次。 */
export function startScenarioTracking(
  taskId: number,
  itemId: number,
  tick: (formatted: string) => void,
): () => void;
