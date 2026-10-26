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
  /** 页面隐藏时暂停累计时长、恢复可见时继续，默认 true；与是否发送周期心跳独立。 */
  pauseWhenHidden?: boolean;
  /** 页面隐藏时停止周期心跳，默认 true；恢复后重新等待完整间隔，不补发，不影响 start/end。 */
  suspendHeartbeatWhenHidden?: boolean;
  /** start() 时立即发送 start 记录，默认 true；关闭后仍会创建活动并开始计时。 */
  reportOnStart?: boolean;
  /** end() 时发送包含最终累计时长的 end 记录，默认 true；关闭后仍会结束并移除活动。 */
  reportOnEnd?: boolean;
  /** destroy() 时为剩余活动发送 end 记录，默认 false；独立于 reportOnEnd，不保证送达。 */
  reportOnDestroy?: boolean;
}

/** 活动句柄避免同名活动结束时发生歧义。 */
export interface HeartbeatActivity {
  readonly id: string;
  end(): void;
}
