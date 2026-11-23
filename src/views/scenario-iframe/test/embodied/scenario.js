import { startActivityTracking } from "@/utils/tracking";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";

let MessageHandler = null;
// 仅保存 iframe 句柄，重复调用不会重置已经打开面板的业务数据。
// 切换Item或者其他一步加载逻辑，应该管理好Frames保持销毁和唯一性。
let Frames = {};

/** 第一步：初始化 SDK；每个分支只调用对应场景业务，不再转交通用 onMessage。 */
export function initScenarioMessageHandler(handlers, context) {
  Frames = {};
  MessageHandler = new ScenarioMessageClient({
    params: context,
    context: {
      theme: context?.theme ?? "light",
      locale: context?.locale ?? "zh-CN",
    },
    onMessage(message) {
      switch (message.type) {
        // 点击标注卡片帧号：场景播放器跳转对应的 1 基帧。
        case "PLATFORM_FRAME_LOCATE":
          handlers.onFrameLocate?.(message.payload);
          break;
        // 面板完成查询与表单初始化；不是 iframe load。
        case "PLATFORM_READY":
          handlers.onReady?.(message.payload);
          break;
        // 场景删除绘图后通过 onRemoveAnnotation 确认，处理只在此分支执行。
        case "ANNOTATION_REMOVE":
          handlers.onAnnotationsRemove?.(message.payload?.annotationIds);
          break;
        // 场景定位并选中对应绘图；不另注册 SDK 专用回调，避免执行两次。
        case "ANNOTATION_ACTIVATE":
          handlers.onAnnotationActive?.(message.payload?.annotationId);
          break;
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
      }
    },
  });
}

/** 第二步：传入四个容器，一次创建所有面板。任务、样本和模式取 SDK 已解析参数。
 * 面板自行查询初始化数据，对象与片段通过 PLATFORM_STATE_CHANGE 交给场景绘制。
 * 属性与片段间的表单同步、删除、READY 由 SDK 中继，不进入场景业务回调。
 */
export function createScenarioFrames(
  annotations,
  actions,
  actionProperties,
  global,
) {
  const { taskId, itemId, mode = "annotation" } = MessageHandler.params;
  // 外部场景接入时在这里补充平台域名，四个布局与通信身份由平台约定。
  const src = `/scenario-iframe/embodied/${encodeURIComponent(taskId)}/${encodeURIComponent(itemId)}?mode=${encodeURIComponent(mode)}&log=true`;
  return {
    annotations: (Frames.annotations ??= MessageHandler.createIframe(
      `${src}&layoutId=annotation-objects-panel`,
      { type: "annotations", container: annotations },
    )),
    actions: (Frames.actions ??= MessageHandler.createIframe(
      `${src}&layoutId=action-segments-panel`,
      { type: "actions", container: actions },
    )),
    actionProperties: (Frames.actionProperties ??= MessageHandler.createIframe(
      `${src}&layoutId=action-property-panel`,
      { type: "actionProperties", container: actionProperties },
    )),
    global: (Frames.global ??= MessageHandler.createIframe(
      `${src}&layoutId=global-label-panel`,
      { type: "global", container: global },
    )),
  };
}

/** 第三步：场景新增片段后发送当前片段与完整概要列表，不包含动态属性。 */
export function onCreateActionSegment(state) {
  return MessageHandler.post("SCENARIO_STATE_CHANGE", state);
}
/** 场景修改片段时间或标签后同步概要，确认状态按场景业务重置。 */
export function onUpdateActionSegment(state) {
  return MessageHandler.post("SCENARIO_STATE_CHANGE", state);
}
/** 激活、删除或确认平台片段变化后，同步 segmentId 与 segmentList。 */
export function onSegmentAction(state) {
  return MessageHandler.post("SCENARIO_STATE_CHANGE", state);
}
/** 面板 READY 后由场景发送视频信息；avgFps 使用场景归一后的帧率。 */
export function onVideoMetadata(metadata) {
  return MessageHandler.post("SCENARIO_VIDEO_METADATA", metadata);
}
/** 同步播放位置；必须明确 type 决定时间或帧展示，fps 为当前 1 基帧号。 */
export function onTimeChange({ type, time, fps }) {
  return MessageHandler.post("SCENARIO_CURRENT_TIME", { type, time, fps });
}

/** 第四步：直接发送对象 { id, frameId, classAttributes: { frontObject: { time, ... } }, ... }。 */
export function onAddAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "add", annotation });
}
/** 修改后只发送对应标注，其他记录由面板保留。 */
export function onUpdateAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "update", annotation });
}
/** 删除后发送 { id }，包括平台请求删除后场景给出的确认。 */
export function onRemoveAnnotation(annotation) {
  MessageHandler.syncAnnotations({ action: "delete", annotation });
}

/** 第五步：暂存默认收集并真实保存；测试通用按钮传 collectOnly，仅收集不写入。 */
export function onSave({ collectOnly = false, options } = {}) {
  return collectOnly
    ? MessageHandler.collectData("annotation-draft", options)
    : MessageHandler.saveAnnotations();
}
/** 提交默认校验、保存并提交；测试通用按钮传 collectOnly，仅校验和收集。 */
export function onSubmit({ collectOnly = false, options } = {}) {
  return collectOnly
    ? MessageHandler.collectData("annotation-submit", options)
    : MessageHandler.submitAnnotations();
}

/** 可选计时：直接返回销毁函数，切样本或退出界面时调用一次。 */
export function startScenarioTracking(taskId, itemId, tick) {
  const destroy = startActivityTracking({
    properties: { taskId, itemId },
    timer: { onTick: ({ formatted }) => tick(formatted) },
  });
  return destroy;
}
/** 主题和语言变化时同步所有平台面板。 */
export function updateScenarioContext(context) {
  MessageHandler.setContext(context);
}
/** 关闭指定面板并清理对应回执。 */
export function removeScenarioFrame(frame) {
  MessageHandler.removeIframe(frame);
  // 关闭后释放句柄，下次创建只补这个窗口，不重置另外三个面板。
  for (const key of Object.keys(Frames))
    if (Frames[key] === frame) delete Frames[key];
}
/** 获取登记面板用于关联收集结果，通常场景无需额外处理。 */
export function getScenarioFrames(target = "platform") {
  return MessageHandler.getRecipients(target);
}
/** 切样本或退出页面时销毁全部面板及消息监听。 */
export function destroyScenario() {
  MessageHandler?.destroy();
  MessageHandler = null;
  Frames = {};
}
