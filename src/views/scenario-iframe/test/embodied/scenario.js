import { startActivityTracking } from "@/utils/tracking";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";

let MessageHandler = null;

/** SDK 回调接线：仅按消息名分发原始 payload，状态和校验由场景处理。 */
export function initScenarioMessageHandler(handlers, context) {
  MessageHandler = new ScenarioMessageClient({
    params: context,
    context: {
      theme: context?.theme ?? "light",
      locale: context?.locale ?? "zh-CN",
    },
    onMessage(message) {
      switch (message.type) {
        // 场景收到绘制工具请求，可启动自己的绘制器。
        case "PLATFORM_ANNOTATION_TOOL_CLICK":
          handlers.onAnnotationToolClick?.(message.payload);
          break;
        // 平台对象名称等属性变化，场景按需更新自己的回显。
        case "PLATFORM_ANNOTATION_SYNC":
          handlers.onAnnotationSync?.(message.payload);
          break;
        // 平台片段变化，场景决定如何切换和回传确认。
        case "PLATFORM_STATE_CHANGE":
          handlers.onStateChange?.(message.payload);
          break;
        default:
          // 所有的处理事件都应该写在这里
          handlers.onMessage?.(message);
      }
    },
    onAnnotationsRemove: (ids) => handlers.onAnnotationsRemove?.(ids),
    onAnnotationActive: (id) => handlers.onAnnotationActive?.(id),
  });
  // 基座复用这里创建的唯一客户端登记 iframe，不再另建通信实例。
  return MessageHandler;
}

/** 新增完成后发送单条标注，包含 annotationId 与绘图数据 annotation。 */
export function onAddAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "add", annotation });
}

/** 更新完成后只发送对应标注，不传全样本集合。 */
export function onUpdateAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "update", annotation });
}

/** 删除完成后发送 annotationId，其他标注保持不变。 */
export function onRemoveAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "delete", annotation });
}

/** 场景提供当前片段和完整片段列表，供平台完成切换确认和回显。 */
export function onStateChange(state) {
  return MessageHandler.post("SCENARIO_STATE_CHANGE", state);
}

/** 将查看器播放秒数同步至属性面板，与活动计时相互独立。 */
export function onCurrentTimeChange(time) {
  return MessageHandler.post(
    "SCENARIO_CURRENT_TIME",
    { time },
    { target: "actionProperties" },
  );
}

/** 直接启动真实活动统计并返回 SDK 清理函数；开关和生命周期由场景决定。 */
export function startScenarioTracking(taskId, itemId, tick) {
  const destory = startActivityTracking({
    properties: { taskId, itemId },
    timer: { onTick: ({ formatted }) => tick(formatted) },
  });

  // 在切换item，或者立刻的时候可以调用一次
  return destory;
}
