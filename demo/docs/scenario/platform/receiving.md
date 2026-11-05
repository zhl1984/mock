# 接收外部事件 · registerMessageHandler

已有平台 layout 使用 props.registerMessageHandler，管理器完成窗口与来源校验；业务继续按 source、type 和 payload 结构筛选。

```ts
const stop = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "ANNOTATIONS_SYNC")
    return;
  // 先校验 payload，再更新业务数据或绘制投影。
  applyAnnotationChange(message.payload);
});
onBeforeUnmount(() => stop?.());
```

## 来源与目标

外部消息可以来自场景，也可以来自经场景中继的其他面板。中继保留原 source，例如标签发送给属性时，属性收到的 source 为 label。按具体业务约定筛选，不要统一要求 source=scenario。

```ts
// 属性 layout 接收标签的自定义业务消息。
const stopCustom = props.registerMessageHandler?.((message) => {
  if (message.source !== "label" || message.type !== "CUSTOM_CALCULATE") return;
  if (typeof message.payload?.objectKey !== "string") return;
  console.log("处理标签请求", message.payload.objectKey);
});
onBeforeUnmount(() => stopCustom?.());
```

## 避免接收后重复回发

响应场景激活时不要重复回发同一激活消息。平台只通知业务意图，SDK 不自动操作场景绘制器。每种面板实际支持的消息以其契约为准。
