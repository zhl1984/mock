# Heartbeat

管理 ENTER、TICK、LEAVE 调度，不处理计时展示或页面可见性。

## 最小示例

```js
import { Heartbeat } from "/sdk/tracking.es.js";
const heartbeat = new Heartbeat({ intervalMs: 3000 });
const activity = heartbeat.start(
  "demo.working",
  { taskId: 1, itemId: 1 },
  location.href,
);
heartbeat.pause(); // 结束当前段，发送 LEAVE
heartbeat.resume(); // 开启新段，发送 ENTER
activity.end();
heartbeat.destroy();
```

## 构造参数

`new Heartbeat(options?)`，配置类型为 HeartbeatOptions。

| 字段            | 类型    | 默认值 | 说明                                         |
| --------------- | ------- | ------ | -------------------------------------------- |
| intervalMs      | number  | 60000  | TICK 间隔，毫秒；有限正数且不超过 2147483647 |
| reportOnStart   | boolean | true   | start、resume 时发送 ENTER                   |
| reportOnEnd     | boolean | true   | pause、end 时发送 LEAVE                      |
| reportOnDestroy | boolean | true   | 销毁时为仍运行的活动发送 LEAVE               |

## 活动参数

```ts
start(eventKey?: string, properties?: EventProperties, pagePath?: string): HeartbeatActivity;
```

| 参数       | 默认值               | 说明                                     |
| ---------- | -------------------- | ---------------------------------------- |
| eventKey   | `"heartbeat"`        | 业务标识                                 |
| properties | `{}`                 | 当前接口要求 taskId、itemId 为正安全整数 |
| pagePath   | 启动时 location.href | 保存属性和地址快照，后续心跳保持不变     |

## 生命周期

| 方法       | 说明                                       |
| ---------- | ------------------------------------------ |
| start(...) | 返回 `{ id, end() }`，一个实例支持多个活动 |
| pause()    | 结束当前段，暂停周期发送                   |
| resume()   | 开启新段，重新等待完整心跳周期             |
| end(id)    | 按 ID 结束，也可使用活动句柄 end()         |
| destroy()  | 释放全部活动和调度资源，之后不能 start     |

暂停后结束或销毁不会重复发送 LEAVE。暂停时创建的活动等待恢复才发送。重复暂停、恢复和结束均幂等。

每段自动生成 clientId，ENTER 的 requestSeq 为 0，后续 TICK、LEAVE 递增。恢复生成新段标识。发送失败不回退序号，错过周期不密集补发。需要页面隐藏管理时使用 [startActivityTracking](./activity.md)。

[在完整 Demo 中运行 →](./demo.md)
