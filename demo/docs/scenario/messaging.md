# 消息通信

## 单向发送

```js
client.post("CUSTOM_EVENT", { value: 1 }, { target: "label" });
```

默认 target 为 platform，广播到已登记面板；指定身份则定向投递，同类型可有多个窗口。

内置端点仅提供常用提示，也支持自定义字符串。`createIframe` 的 `type` 必须与布局的 `platformType` 一致。具身智能分别使用 `annotations`、`actions`、`actionProperties`、`global`，片段向属性发送消息使用 `target: "actionProperties"`，属性回传片段使用 `target: "actions"`，接收端来源判断同步对齐。

身份不能为空或带首尾空白，不能使用保留目标 `scenario`、`platform`。相同身份仍表示一组接收者，需要独立寻址时应配置不同身份；来源窗口、origin 和登记身份校验保持不变。

## 请求与回执

```js
try {
  const result = await client.request("CUSTOM_REQUEST", payload, {
    target: "label",
    handshakeTimeout: 500,
    receiptTimeout: 300000,
  });
  console.log(result);
} catch (error) {
  console.error("通信未完成", error);
}
```

默认握手等待 200ms，业务回执 5 分钟。接收方需要支持握手与最终回执，握手成功不是业务成功。处理拒绝、握手超时、业务超时与销毁异常，不能把超时作为初始化机制。

## 平台间中继

平台通过 postToPlatform(target, type, payload) 发送，由场景中继，不进入场景业务回调。接收 panel 需注册自己的处理器，出站配置不会自动建立接收规则。只信任同源且已登记的 iframe。
