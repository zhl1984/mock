# ActivityTimer

独立统计有效时长、刷新界面，不发送埋点或管理页面可见性。

## 最小示例

```js
import { ActivityTimer } from "/sdk/tracking.es.js";
const timer = new ActivityTimer({
  intervalMs: 1000,
  onTick: ({ seconds, formatted }) => {
    output.textContent = formatted;
  },
});
timer.resume(); // 构造后默认暂停
```

## 构造参数

`new ActivityTimer(options?)`，配置类型为 ActivityTimerOptions。

| 字段       | 类型                                | 默认值   | 说明                                        |
| ---------- | ----------------------------------- | -------- | ------------------------------------------- |
| intervalMs | number                              | 1000     | 刷新间隔，毫秒；有限正数且不超过 2147483647 |
| format     | `(seconds: number) => string`       | HH:mm:ss | 小时不按 24 小时归零                        |
| onTick     | `(snapshot: TimerSnapshot) => void` | 无       | 首个周期到达时回调，销毁时额外输出最终快照  |

不配置 onTick 时不创建展示刷新任务，仍可读取时长。历史布尔参数用于内部兼容，新接入使用对象。

## 方法与读数

| 成员      | 返回值 | 说明                                     |
| --------- | ------ | ---------------------------------------- |
| resume()  | void   | 开始或恢复，保留累计时长                 |
| pause()   | void   | 结算当前段并暂停                         |
| destroy() | void   | 释放资源，输出一次最终快照，不能再次恢复 |
| elapsed() | number | 累计毫秒数                               |
| seconds   | number | 累计秒数，向下取整                       |
| formatted | string | 当前格式化文本                           |

```js
timer.pause();
console.log(timer.elapsed(), timer.seconds, timer.formatted);
timer.resume();
timer.destroy(); // 重复销毁不重复回调
```

## 自定义展示与边界

```js
const timer = new ActivityTimer({
  format: (seconds) => `${seconds} 秒`,
  onTick: ({ formatted }) => {
    output.textContent = formatted;
  },
});
timer.resume();
```

刷新间隔不影响真实时长精度，计时不按回调次数累加。恢复时继续等待剩余刷新间隔；后台调度可能延迟。

原示例的日期格式 `new Date(seconds * 1000).toISOString().slice(11, 19)` 也可使用，但超过 24 小时会回绕，长时间统计建议使用默认格式。

[完整 Demo 提供独立对照计时 →](./demo.md)
