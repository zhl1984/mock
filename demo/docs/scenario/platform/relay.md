# 面板间通信

平台间不直接访问对方 DOM，通过场景中继。既有业务布局通过 emit 和 messageEvents 注册发送，接收方仍需显式订阅。

```ts
// 标签 layout：property-sync → PROPERTY_OBJECT_SYNC，target=property。
emit("property-sync", { objectId, attributes, values, showErrors: false });
// 属性 layout 接收标签快照。
const stop = props.registerMessageHandler?.((message) => {
  if (message.source !== "label" || message.type !== "PROPERTY_OBJECT_SYNC")
    return;
  applyObjectSnapshot(message.payload);
});
// 编辑回传：property-change → PROPERTY_VALUES_CHANGE，target=label。
emit("property-change", { objectId, values: changedValues });
onBeforeUnmount(() => stop?.());
```

独立页面客户端使用 postToPlatform：

```js
platform.postToPlatform("property", "PROPERTY_OBJECT_SYNC", {
  objectId,
  attributes,
  values,
});
```

属性面板通过 PROPERTY_PANEL_READY 请求当前快照，解决加载顺序差异；回传带 objectId 避免快速切换后串写。不同业务载荷存在差异，不能将道路快照直接交给 2D 面板。
