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

## 登录失效（TO_LOGIN）

平台 Axios（http.ts）或 SDK Fetch（http-sdk.ts）收到 HTTP 401 时，嵌入窗口直接向 window.top 发送 TO_LOGIN，顶层本地失效直接调用纯导航。请求始终 reject HTTP 401，包括导航失败或响应体不可读的情况。中间 iframe 不跳转，不通知 parent。

消息契约：{ channel: "scenario-annotation", protocolVersion: "1.0", type: "TO_LOGIN", target: "scenario", source: 平台身份或 "platform" }，无 payload，不传递登录地址或凭据。source 使用发送窗口 data-scenario-platform-type，未设置时使用 platform。

场景页面本身为顶层，TO_LOGIN 由 ScenarioMessageClient.onMessage 沿用现有同源、已登记窗口及 source 身份校验后调用 toLogin。跨源、非后代或身份不匹配的消息被忽略。通知不进入业务 onMessage，也不向其他平台中继，监听随场景实例创建和销毁，不额外注册全局监听器。

纯导航位于 src/router/toLogin.ts，不发送消息，不引入 Router、Vue 或 Pinia。读取顶层 sessionStorage 的 login-platform，2 跳 /admin/login，其他值跳 /login；保留构建 BASE_URL，默认无返回地址，仅显式传参时附加 redirect。已在登录页不重复跳转。IIFE 与 ESM 均支持。

验收：任一业务请求返回 401，确认只有 top 跳转且请求失败；使用场景客户端创建的平台 iframe 验证；未登记窗口应被忽略。验证错误 origin、身份和非后代窗口无效；分别验证管理员、部署 base、IIFE 和 ESM。

实现职责：http.ts 与 http-sdk.ts 统一调用 router/toLogin.ts 导出的 requestLogin，由该方法判断 window.top，嵌入窗口发送 TO_LOGIN，顶层直接调用 router/toLogin；不增加 SDK 登录封装。TO_LOGIN 接收保留在现有场景消息模块，顶层场景实例在 onMessage 内验证并直接调用同一纯导航方法。
