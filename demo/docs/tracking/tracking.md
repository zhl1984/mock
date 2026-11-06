# Tracking

在明确的业务节点手动记录单次事件，不自动监听页面或按钮。

## 最小示例

```js
import { Tracking } from "/sdk/tracking.es.js";
const tracking = new Tracking();
tracking.record("function", "button.click", { source: "toolbar" });
tracking.record("page", "scenario.open", { scenarioId: "demo" }, location.href);
```

## 构造与方法

`new Tracking()` 不接受配置，不需要启动或销毁。

```ts
record(eventType: string, eventKey: string, properties?: EventProperties, pagePath?: string): void;
```

| 参数       | 类型            | 默认值               | 说明                                           |
| ---------- | --------------- | -------------------- | ---------------------------------------------- |
| eventType  | string          | 必填                 | `heartbeat` 选择心跳接口，其余分类使用通用接口 |
| eventKey   | string          | 必填                 | 稳定业务标识，例如 button.click                |
| properties | EventProperties | `{}`                 | 可序列化 JSON 对象，记录时保存快照             |
| pagePath   | string          | 调用时 location.href | 完整页面地址                                   |

## 结果与边界

返回 void，不返回入库状态。当前普通事件只输出控制台；心跳通常应通过 [Heartbeat](./heartbeat.md) 管理，以自动生成完整协议字段。

同步与异步异常由 SDK 输出控制台，不向调用方抛出，不能通过 try/catch 推断发送成功。调用方不维护前端时间戳或认证上下文，传输层处理 Cookie。属性不能包含循环引用、函数等非 JSON 数据。

[在完整 Demo 中运行 →](./demo.md)
