# startActivityTracking

组合计时、心跳和可见性策略，适用于任务处理、标注等有效时长统计。

## 最小示例

```js
import { startActivityTracking } from "/sdk/tracking.es.js";
const destroy = startActivityTracking({
  eventKey: "task.Item.duration",
  properties: { taskId: 12, itemId: 34 },
  pagePath: location.href,
  heartbeat: { intervalMs: 60000, reportOnStart: true, reportOnEnd: true },
  timer: {
    intervalMs: 1000,
    onTick: ({ formatted }) => {
      output.textContent = formatted;
    },
  },
  pauseWhenHidden: true,
});
// 业务结束或组件卸载时调用
destroy();
```

## 参数

`startActivityTracking(options: ActivityTrackingOptions): () => void`，需传入配置对象，以下字段均可选。

| 字段            | 类型                 | 默认值                 | 说明                                     |
| --------------- | -------------------- | ---------------------- | ---------------------------------------- |
| eventKey        | string               | `"task.Item.duration"` | 心跳业务标识                             |
| properties      | EventProperties      | `{}`                   | 当前接口要求 taskId、itemId 为正安全整数 |
| pagePath        | string               | 启动时 location.href   | 活动所属页面                             |
| heartbeat       | HeartbeatOptions     | 默认配置               | 心跳发送策略，见下表                     |
| timer           | ActivityTimerOptions | 默认配置               | 展示策略，见下表                         |
| pauseWhenHidden | boolean              | true                   | 页面隐藏时暂停                           |

### heartbeat

| 字段            | 默认值 | 说明                                                                     |
| --------------- | ------ | ------------------------------------------------------------------------ |
| intervalMs      | 60000  | TICK 毫秒间隔，有限正数且不超过 2147483647                               |
| reportOnStart   | true   | 开始与恢复时发送 ENTER                                                   |
| reportOnEnd     | true   | 暂停与结束时发送 LEAVE                                                   |
| reportOnDestroy | true   | 底层销毁策略；组合器先调用活动 end()，最终 LEAVE 实际由 reportOnEnd 控制 |

### timer

| 字段       | 默认值   | 说明                                                |
| ---------- | -------- | --------------------------------------------------- |
| intervalMs | 1000     | 展示刷新间隔，范围与心跳相同，两者独立              |
| format     | HH:mm:ss | `(seconds: number) => string`，小时可超过 24        |
| onTick     | 无       | 接收 `{ seconds, formatted }`，首个周期及销毁时回调 |

## 可见性与返回值

调用立即启动，返回幂等 destroy 函数。隐藏时暂停有效计时并发送 LEAVE，恢复后继续累计，并发送 ENTER 开启新段。展示等待剩余刷新间隔，心跳重新等待完整周期。

pauseWhenHidden=false 时隐藏期间仍统计和调度，但浏览器可能延迟后台回调。销毁会停止全部任务、移除可见性监听，并回调最终读数；已隐藏暂停时不重复发送 LEAVE。销毁后需重新调用才能开始。

SDK 不注册退出事件，宿主应负责清理：

```ts
let destroy: (() => void) | undefined;
onMounted(() => {
  destroy = startActivityTracking({ properties: { taskId: 12, itemId: 34 } });
});
onBeforeUnmount(() => destroy?.());
```

[在完整 Demo 中运行 →](./demo.md)
