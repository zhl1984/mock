# 内置事件与上下文 · SCENARIO_CONTEXT 等

先区分 SDK、管理器与业务 layout 的职责。内置协议不意味着所有业务都会自动实现；layout 无需重建客户端，也不要重复实现握手。

| 事件或能力                         | 自动处理                                                             | layout 负责                                                       |
| ---------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| SCENARIO_CONTEXT                   | 平台客户端接收上下文，管理器应用主题与语言；缺省值按全站默认设置处理 | 使用平台已有主题和国际化能力，避免再设置一套全局状态              |
| ANNOTATIONS_SYNC                   | SDK 校验并分发消息                                                   | 通过 registerMessageHandler 接收，校验载荷并更新本地业务数据和 UI |
| COLLECT_DATA                       | SDK 按 purpose 握手并执行已注册处理器                                | registerCollector 提供业务校验与快照                              |
| RECEIPT_HANDSHAKE / RECEIPT_RESULT | SDK 管理握手、等待和结果                                             | 不在普通业务监听中手工回复这些内部消息                            |

## 接收内置标注同步

```ts
// layout 已声明 ScenarioLayoutMessageProps，并引入 onBeforeUnmount。
const stop = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "ANNOTATIONS_SYNC")
    return;
  const payload = message.payload;
  if (!payload || typeof payload.action !== "string") return;
  // 全量同步需要数组；单条动作继续按业务契约校验 annotation。
  if (payload.action === "sync" && !Array.isArray(payload.annotations)) return;
  console.log("处理内置标注同步", payload);
  // 在此更新自己的状态，不把接收结果原样回发造成循环。
});
onBeforeUnmount(() => stop?.());
```

sync、add、update、delete、active 的具体载荷见[标注同步](../annotations.md)。通用分发器不维护完整标注状态，不能仅注册收集器就期望自动收到标注更新。

## 自定义事件保持显式处理

LABEL_PANEL_READY、PROPERTY_PANEL_READY、CUSTOM_CALCULATE 等属于双方约定，不由场景原生实现自动完成业务。就绪后同步什么、外部操作如何影响本地状态，都应在对应发送与接收端实现。详见[发出业务事件](./ready.md)、[接收外部事件](./receiving.md)和[自定义业务](../events.md)。
