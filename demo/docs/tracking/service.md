# preferBeacon

在集成层按浏览器能力选择服务，不负责事件分类或队列重试。普通调用方通常无需使用。

## 调用方式

```ts
preferBeacon(beacon: TrackingService, fallback: TrackingService): TrackingService;
```

两个参数都实现 recordEvent 和 recordHeartbeat，分别接收 TrackingEvent，返回 void 或 Promise。返回的新服务保持相同接口。

```js
import { preferBeacon } from "/sdk/tracking.es.js";

// 两个服务由调用方提供，均实现 TrackingService。
const service = preferBeacon(beaconService, httpService);
service.recordEvent(event);
service.recordHeartbeat(event);
```

## 选择规则

每次调用时检查 navigator.sendBeacon：可用时调用 beacon 服务，不可用时调用 fallback 服务。两者的参数保持原样传递。

Beacon 拒收、同步抛错、异步拒绝均不会自动切换备用服务。返回值仅用于诊断传输异常，不表示后端写入成功。

这是独立的服务装配工具，Tracking 构造函数不接受它作为参数。SDK 默认心跳路径已在自身传输层处理 Beacon 与 HTTP 选择，无须重复装配。
