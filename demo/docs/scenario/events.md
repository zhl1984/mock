# 自定义业务 · post 等

SDK 提供传输能力，业务由你定义：约定 type、payload、发送时机和接收动作，即可扩展自己的工作流。本页不汇总已有自定义事件。

## 边界与开发方式

以内置场景实现 `messages/scenario.js` 为准：ANNOTATIONS_SYNC、SCENARIO_CONTEXT、ANNOTATION_REMOVE、ANNOTATION_ACTIVATE 有原生发送或处理逻辑；收集与回执使用基础协议。LABEL_PANEL_READY 等即使有通用用途，也属于自定义实现，不会被场景自动处理。

已有平台业务页面使用 layout 的 `messageEvents + emit` 发送、`registerMessageHandler` 接收，不重复创建客户端。以下注册片段合入已有布局配置；场景处理函数合入同一个 ScenarioMessageClient 的 onMessage。

## 场景 → 平台

约定 CUSTOM_TASK_STATE，载荷为 `{ taskKey: string, locked: boolean }`。

```js
// 场景：创建 type=label 的面板后，在业务状态变化时发送。
function sendTaskState() {
  client.post(
    "CUSTOM_TASK_STATE",
    { taskKey: "sample-1", locked: true },
    {
      target: "label",
    },
  );
}
```

```ts
// 平台 label layout 的 script setup：复用管理器传入的通信能力。
import { onBeforeUnmount } from "vue";
import type { ScenarioLayoutMessageProps } from "@/views/scenario-iframe/type";
const props = defineProps<ScenarioLayoutMessageProps>();
const stop = props.registerMessageHandler?.((message) => {
  if (message.source !== "scenario" || message.type !== "CUSTOM_TASK_STATE")
    return;
  const payload = message.payload;
  // 接收方校验自己的业务字段，再更新界面。
  if (
    !payload ||
    typeof payload.taskKey !== "string" ||
    typeof payload.locked !== "boolean"
  )
    return;
  console.log("平台应用任务状态", payload);
});
onBeforeUnmount(() => stop?.());
```

单向 post 不提供成功回执，也不缓存旧消息。如果需要就绪后获取最新状态，平台可自行发送 LABEL_PANEL_READY，场景监听后调用 sendTaskState。iframe load 不代表业务订阅完成。

## 平台 → 场景

约定 CUSTOM_LOCATE，载荷为 `{ objectKey: string }`。

```ts
// 平台布局注册项：Vue 事件 locate 映射为通信 type。
messageEvents: {
  locate: { type: "CUSTOM_LOCATE", target: "scenario" },
}
```

```ts
// 平台 layout：在用户操作时 emit，管理器负责消息传输。
const emit = defineEmits<{ locate: [payload: { objectKey: string }] }>();
function handleLocate(objectKey: string) {
  emit("locate", { objectKey });
}
```

```js
// 场景：合入已有客户端的 onMessage 分发，不另建第二个实例。
function handleMessage(message) {
  if (message.source !== "label" || message.type !== "CUSTOM_LOCATE") return;
  if (typeof message.payload?.objectKey !== "string") return;
  console.log("场景定位对象", message.payload.objectKey);
  // 这里调用自己的画布或业务方法。
}
const client = new ScenarioMessageClient({ onMessage: handleMessage });
```

## 平台 → 场景 → 平台

标签面板和属性面板是同级 iframe，彼此不持有对方窗口。标签声明目标为 property，平台客户端仍先将消息发送给父级场景；场景 SDK 根据 target 转发给已登记的属性面板。

### 标签面板发送

```ts
// label 布局注册项：target 是最终目标身份，不是第一跳的窗口。
messageEvents: {
  calculate: { type: "CUSTOM_CALCULATE", target: "property" },
}
```

```ts
// label layout：管理器将 Vue 事件转换为通信消息。
const emit = defineEmits<{ calculate: [payload: { objectKey: string }] }>();
function handleCalculate(objectKey: string) {
  emit("calculate", { objectKey });
}
```

### 场景 SDK 自动中转

场景需先通过 createIframe 登记 label 与 property 面板。标签发出的消息保留 source=label、target=property、type=CUSTOM_CALCULATE 和原始 payload，先到场景，再由 SDK 转发给匹配的属性面板。

此链路无需在场景 onMessage 中编写转发或计算代码；目标不是 scenario 的消息由 SDK 中继后直接返回，不进入场景业务回调。

### 属性面板接收并执行业务

```ts
// property layout：props 声明及生命周期引入同第一个平台示例。
const stop = props.registerMessageHandler?.((message) => {
  // 转发保留原发送方 label，不是 scenario。
  if (message.source !== "label" || message.type !== "CUSTOM_CALCULATE") return;
  if (typeof message.payload?.objectKey !== "string") return;
  console.log("属性面板执行自定义业务", message.payload.objectKey);
  // 在这里实现属性面板自己的计算、状态更新等业务。
});
onBeforeUnmount(() => stop?.());
```

如需反向通信，属性面板同样声明 target=label，由场景中转给标签面板。双方约定各自的消息 type 和载荷，避免收到消息后无条件原样回发形成循环。相同身份可有多个窗口，SDK 会转发给匹配面板，target 不是唯一窗口 ID。

## 开发约定与清理

先约定发送方、目标、type、字段、时机和失败处理，再分别实现两侧代码。payload 传递可结构化克隆的数据快照，不传函数、DOM 或 Vue Proxy。平台管理器会克隆布局事件数据；场景发送时自行准备普通数据。

平台卸载时调用监听注册返回的 stop；场景关闭面板使用 removeIframe，离开时调用 destroy。只接受同源且已登记的窗口，不改变原有权限边界。需要回执时按[消息通信](./messaging.md)设计请求与响应，单向日志不能视为业务成功。

## 登录失效（TO_LOGIN）

TO_LOGIN 为 SDK 内置消息，嵌入页面直接通知 top，由顶层统一登录；不进入业务 onMessage。无需添加自定义处理，详见[登录失效](./context.md#登录失效to_login)。
