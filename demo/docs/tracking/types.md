# 公共类型

公开类型随源代码入口导出；当前浏览器产物是 JavaScript，未包含独立的 npm 包或声明文件发布流程。下列签名用于说明契约，不能直接从 .js 产物导入 TypeScript 类型。

## 事件模型

```ts
type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
type EventProperties = Record<string, JsonValue>;

interface TrackingEvent {
  eventType: string;
  eventKey: string;
  properties: EventProperties;
  pagePath: string;
}

interface TrackingService {
  recordEvent(event: TrackingEvent): void | Promise<unknown>;
  recordHeartbeat(event: TrackingEvent): void | Promise<unknown>;
}
```

服务返回值不能作为后端成功回执；通用事件不包含认证上下文。

## 心跳相关

```ts
type HeartbeatType = "start" | "heartbeat" | "end";
interface HeartbeatInfo {
  activityId: string;
  type: HeartbeatType;
  elapsedMs: number;
}
interface HeartbeatActivity {
  readonly id: string;
  end(): void;
}
interface HeartbeatOptions {
  intervalMs?: number;
  reportOnStart?: boolean;
  reportOnEnd?: boolean;
  reportOnDestroy?: boolean;
}
```

HeartbeatInfo 是公开的通用模型，不是当前心跳 HTTP 请求体；当前请求实际使用 taskId、itemId、clientId、requestSeq、action，由 SDK 的接口层转换。

## 配置与快照

| 类型                    | 作用                                        | 完整说明                  |
| ----------------------- | ------------------------------------------- | ------------------------- |
| TimerSnapshot           | `{ seconds: number; formatted: string }`    | [计时器](./timer.md)      |
| ActivityTimerOptions    | 刷新间隔、格式化、onTick                    | [计时器](./timer.md)      |
| ManagedActivity         | start、pause、resume、destroy、可选隐藏策略 | [生命周期](./session.md)  |
| ActivitySessionOptions  | 被管理对象列表与隐藏策略                    | [生命周期](./session.md)  |
| ActivityTrackingOptions | 事件参数、心跳、计时和隐藏策略              | [活动统计](./activity.md) |
