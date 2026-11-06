# ActivitySession

为实现统一生命周期的对象协调启动、暂停、恢复和销毁。它不创建计时器或心跳，不代理对象数据。只需要标准计时与心跳组合时，优先使用 [startActivityTracking](./activity.md)。

## 使用示例

```js
import { ActivitySession, ActivityTimer } from "/sdk/tracking.es.js";
const timer = new ActivityTimer({
  onTick: ({ formatted }) => {
    output.textContent = formatted;
  },
});
const session = new ActivitySession({
  activities: [
    {
      start: () => timer.resume(),
      pause: () => timer.pause(),
      resume: () => timer.resume(),
      destroy: () => timer.destroy(),
    },
  ],
  pauseWhenHidden: true,
});
session.start();
session.pause();
session.resume();
session.destroy();
```

## 参数与契约

`new ActivitySession(options: ActivitySessionOptions)`。

| 字段            | 类型                       | 默认值 | 说明               |
| --------------- | -------------------------- | ------ | ------------------ |
| activities      | readonly ManagedActivity[] | 必填   | 按顺序管理的对象   |
| pauseWhenHidden | boolean                    | true   | 会话级页面隐藏策略 |

每个 ManagedActivity 必须实现同步的 start、pause、resume、destroy 方法，可选 pauseWhenHidden 覆盖会话策略。完整配置在启动前校验，无效对象不会触发业务调用。

## 生命周期

| 方法      | 说明                                                     |
| --------- | -------------------------------------------------------- |
| start()   | 启动一次并应用当前可见性策略；重复调用或销毁后调用会抛错 |
| pause()   | 手动暂停，不因页面重新可见而自动解除                     |
| resume()  | 解除手动暂停，仍尊重各对象的隐藏策略                     |
| destroy() | 幂等清理所有对象并移除可见性监听                         |

部分启动失败时会尝试清理全部对象。切换状态或销毁遇到异常时会继续处理其他对象，再报告异常。异步业务应自行适配同步生命周期契约，不把 Promise 当作完成回执。
