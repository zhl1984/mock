/** 限定事件参数为可序列化的 JSON 数据。 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
export type EventProperties = Record<string, JsonValue>;
export type HeartbeatType = "start" | "heartbeat" | "end";

/** 每条心跳可独立解释，不依赖开始和结束记录完整送达。 */
export interface HeartbeatInfo {
  activityId: string;
  type: HeartbeatType;
  elapsedMs: number;
}

/** 通用业务事件，不携带认证或隐式用户上下文。 */
export interface TrackingEvent {
  /** 调用方定义的事件分类，Tracking 不解释其业务含义。 */
  eventType: string;
  /** 稳定的事件标识，供后端统计与检索。 */
  eventKey: string;
  /** 事件附带信息，由对应接口适配器解释。 */
  properties: EventProperties;
  /** 完整页面地址，可由调用方覆盖；默认取发送时 location.href。 */
  pagePath: string;
}

/** 返回值仅供处理传输异常，不代表后端写入成功。 */
export interface TrackingService {
  /** 通用事件写入接口，当前后端未提供时只输出控制台。 */
  recordEvent(event: TrackingEvent): void | Promise<unknown>;
  /** 计时接口，仅适配自己的参数与后端协议，不判断事件分类。 */
  recordHeartbeat(event: TrackingEvent): void | Promise<unknown>;
}

export interface HeartbeatOptions {
  /** 周期心跳间隔，默认 60000 毫秒；必须为有限正数且不超过 2147483647。浏览器后台调度可能延迟。 */
  intervalMs?: number;
  /** start()/resume() 开启有效段时发送 ENTER，默认 true；暂停中创建的活动等恢复再发送。 */
  reportOnStart?: boolean;
  /** pause()/end() 关闭运行段时发送 LEAVE，默认 true；已暂停的活动不重复发送。 */
  reportOnEnd?: boolean;
  /** destroy() 时为仍在运行的活动发送 LEAVE，默认 true；暂停活动不会重复发送。 */
  reportOnDestroy?: boolean;
}

/** 活动句柄避免同名活动结束时发生歧义。 */
export interface HeartbeatActivity {
  readonly id: string;
  end(): void;
}
