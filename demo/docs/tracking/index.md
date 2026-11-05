# 引言

Tracking SDK 用于记录业务事件、统计有效时长和发送活动心跳。导入 SDK 不会自动采集事件，也不会启动计时或请求。

## 选择能力

| 你的需求                           | 使用                                   |
| ---------------------------------- | -------------------------------------- |
| 记录一次按钮操作或页面访问         | [Tracking](./tracking.md)              |
| 只统计时长并刷新界面               | [ActivityTimer](./timer.md)            |
| 独立发送活动生命周期心跳           | [Heartbeat](./heartbeat.md)            |
| 同时计时、发送心跳，并处理页面隐藏 | [startActivityTracking](./activity.md) |
| 管理自定义对象的统一生命周期       | [ActivitySession](./session.md)        |
| 为服务装配 Beacon 与备用传输       | [preferBeacon](./service.md)           |

普通业务通常使用前四项，后两项用于更底层的组合。所有交互集中在最后的[完整 Demo](./demo.md)。

## 接入方式

SDK 发布 ES Module 和 IIFE 两种格式。下面的 `/sdk/` 是部署示例路径，接入时替换为你的实际地址。

::: code-group

```html [ES Module]
<script type="module">
  import { Tracking } from "/sdk/tracking.es.js";
  const tracking = new Tracking();
  tracking.record("function", "button.click", { source: "toolbar" });
</script>
```

```html [普通 script]
<script src="/sdk/tracking.js"></script>
<script>
  const tracking = new TrackingSDK.Tracking();
  tracking.record("function", "button.click", { source: "toolbar" });
</script>
```

:::

后续文档使用 ES Module。IIFE 使用同名的 `TrackingSDK` 全局导出，不需要安装 Vue，不依赖管理平台组件。

## 计时与心跳

`ActivityTimer` 负责有效时长与展示，`Heartbeat` 负责 ENTER、TICK、LEAVE，两者的间隔互相独立。`startActivityTracking` 将它们交给 `ActivitySession` 管理，默认隐藏时暂停、重新可见时恢复。

## 运行环境

- 当前通用事件接口尚未确定，普通事件只输出控制台。
- SDK 心跳要求 properties 中的 taskId、itemId 为正安全整数。本站 Demo 使用不可用演示地址，请求在 Network 可见但预期失败，不写入业务数据。
- API 基础地址在 SDK 构建时确定；同源代理、后端 CORS 和 Cookie 策略由运行环境提供。
- 浏览器支持 Beacon 时优先使用，仅不支持时使用 HTTP；Beacon 拒收或发送异常不会自动切换。
- 方法调用完成、Beacon 接收队列都不表示后端写入成功，应通过 Network 和服务端确认。
- SSR 环境在 onMounted 后启动；业务结束或组件卸载时主动销毁实例。
