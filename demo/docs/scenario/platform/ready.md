# 发出业务事件 · messageEvents 等

layout 不创建客户端，通过 Vue emit 表达业务意图，管理器按布局注册项将事件转成消息。组件事件名、通信 type 和最终目标是三个不同的配置项。

## 注册与发送

```ts
// layouts/<scenarioType>/index.ts：合入当前布局的 messageEvents。
messageEvents: {
  "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
  calculate: { type: "CUSTOM_CALCULATE", target: "property" },
}
```

```ts
// label layout 的 script setup：声明并发出自己的业务事件。
const emit = defineEmits<{
  calculate: [payload: { objectKey: string }];
}>();
function handleCalculate(objectKey: string) {
  emit("calculate", { objectKey });
}
```

target=scenario 交给场景业务回调；target=property 表示最终交给属性面板，但消息仍先发给场景，再由 SDK 转发，source 保留 label。同级面板无需认识对方窗口。完整示例见[面板间通信](./relay.md)。

单向发送不代表业务成功。request=true 才进入请求回执流程，需双方实现对应处理，不能仅注册日志监听就认为有业务回执。payload 使用可传输的业务数据，不传 DOM 或函数。

## 就绪事件发送示例

以标签面板通知场景为例，双方约定 LABEL_PANEL_READY。它是自定义业务事件，场景需要显式监听并决定收到后执行什么业务。

```ts
// 布局注册项：把 layout 事件映射为发给场景的消息。
messageEvents: {
  "label-ready": { type: "LABEL_PANEL_READY", target: "scenario" },
}
```

```ts
// label layout 的 script setup；合入已有 defineEmits，不重复声明。
import { onMounted } from "vue";

const emit = defineEmits<{
  "label-ready": [payload: Record<string, never>];
}>();

/** 业务数据与消息订阅准备完成后，由初始化流程调用。 */
function notifyReady() {
  emit("label-ready", {});
}

// 本例挂载时已完成业务准备；若需要异步初始化，应 await 完成后再通知。
onMounted(notifyReady);
```

```js
// 场景侧：先绑定消息回调，再创建面板，避免漏接就绪通知。
const client = new ScenarioMessageClient({
  onMessage: handleMessage,
});
client.createIframe(panelUrl, {
  type: "label",
  container: panelContainer,
});

/** 接收标签面板的就绪通知，并同步当前业务快照。 */
function handleMessage(message) {
  if (message.source !== "label" || message.type !== "LABEL_PANEL_READY")
    return;
  // 就绪后读取当前最新快照，发送给已登记的标签面板。
  client.syncAnnotations({
    action: "sync",
    annotations: getCurrentAnnotations(),
  });
}
```

panelUrl、panelContainer、getCurrentAnnotations 由场景业务提供。已有场景实例应合入其 onMessage 配置，不重复创建客户端。layout 只负责 emit，消息发送由上层 ScenarioMessageManager 处理，无需初始化通信客户端。
