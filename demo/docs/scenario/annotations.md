# 标注同步 · syncAnnotations 等

syncAnnotations 是内置的通信业务封装，负责发送 ANNOTATIONS_SYNC，不调用 HTTP API。场景先完成业务数据和画布更新，再将完整结果同步给平台。

场景先更新本地业务数据与绘制结果，再广播 ANNOTATIONS_SYNC。

## 全量快照

```js
client.syncAnnotations({ action: "sync", annotations: currentAnnotations });
```

初始化或全量对账使用 sync，annotations 必传；空数组清理过期标注与激活。面板就绪后读取最新快照，避免使用创建前的旧数据。

医疗等多帧工作台在全量同步之外，向 `label` 另发自定义消息 `ACTIVE_FRAMEID_SYNC`，载荷只有 `{ frameId }`。`frameId` 为安全整数或非空字符串。标签面板保留最近一次全量 `annotations`，只展示 `annotation.frameId` 与当前帧相同的普通对象；底部全局标签不参与过滤。两条消息谁先到都保留，之后的全量同步沿用已收到的帧号。标注没有 `frameId` 时不进入当前帧列表。当前选中框被帧过滤掉时只清除面板高亮，不发送 `annotation-activate`。从未收到该消息时仍展示全量，2D 等单帧场景不用发送。无效帧号被忽略，不清除已经生效的帧。它不进入 `syncAnnotations`，由场景 `post` 发送。完整入站契约见[已支持的面板](./platform/panels.md)中的 `health/label-panel`。

## 单条动作

```js
client.syncAnnotations({
  action: "add", // add | update | delete | active
  annotation,
  annotations: currentAnnotations,
});
```

单条动作必须传 annotation，删除传删除前数据；可选全量列表不能替代单条动作。对象分配与失效关联清理由业务面板处理。

平台删除使用 onAnnotationsRemove(annotationIds)，激活使用 onAnnotationActive(annotationId)。当前平台 removeAnnotation(id) 发送单条 annotationId，与数组回调不同；需要在 onMessage 中显式适配。

平台不实时回传完整业务状态，暂存与提交时按用途收集。

## 业务聚合示例

```js
/** 场景统一编排新增：先维护本地数据和画布，再同步平台。 */
function addAnnotation(annotation) {
  currentAnnotations = [...currentAnnotations, annotation];
  renderer.add(annotation);
  client.syncAnnotations({
    action: "add",
    annotation,
    annotations: currentAnnotations,
  });
}
// 原生通信等价入口：按同样契约发送，不要与上面的调用重复执行。
// client.post("ANNOTATIONS_SYNC", { action: "sync", annotations: currentAnnotations });
```

renderer 和 currentAnnotations 由接入业务维护；SDK 不替场景实现画布，也不会自动持久化。
