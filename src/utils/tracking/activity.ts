import { Heartbeat } from "./heartbeat";
import { ActivitySession } from "./session";
import { ActivityTimer } from "./timer";
import type { ActivitySessionOptions, ManagedActivity } from "./session";
import type { ActivityTimerOptions, TimerSnapshot } from "./timer";
import type { EventProperties, HeartbeatOptions } from "./types";

/** 计时统计业务的统一配置，封装事件、心跳、计时和页面隐藏策略。 */
export interface ActivityTrackingOptions {
  /** 心跳事件的业务标识。 */
  eventKey?: string;
  /** 心跳事件附带的业务信息。 */
  properties?: EventProperties;
  /** 事件所属页面地址，默认使用当前地址。 */
  pagePath?: string;
  /** 心跳发送配置。 */
  heartbeat?: HeartbeatOptions;
  /** 计时展示配置。 */
  timer?: Omit<ActivityTimerOptions, "onTick"> & {
    /** 计时刷新时回调当前秒数和格式化文本。 */
    onTick?: (snapshot: TimerSnapshot) => void;
  };
  /** 页面隐藏时是否暂停计时和心跳，默认 true。 */
  pauseWhenHidden?: ActivitySessionOptions["pauseWhenHidden"];
}

/**
 * 启动一次带计时和心跳的业务统计。
 * 返回的销毁函数会结束心跳活动、停止计时并移除可见性监听。
 */
export function startActivityTracking(
  options: ActivityTrackingOptions,
): () => void {
  const heartbeat = new Heartbeat(options.heartbeat);
  const activity = heartbeat.start(
    options.eventKey ?? "task.Item.duration",
    options.properties,
    options.pagePath,
  );
  const timer = new ActivityTimer(options.timer);
  const timerActivity: ManagedActivity = {
    start: () => timer.resume(),
    pause: () => timer.pause(),
    resume: () => timer.resume(),
    destroy: () => timer.destroy(),
  };
  const heartbeatActivity: ManagedActivity = {
    start: () => undefined,
    pause: () => heartbeat.pause(),
    resume: () => heartbeat.resume(),
    destroy: () => {
      activity.end();
      heartbeat.destroy();
    },
  };
  const session = new ActivitySession({
    activities: [timerActivity, heartbeatActivity],
    pauseWhenHidden: options.pauseWhenHidden,
  });
  try {
    session.start();
  } catch (error) {
    // 组合器启动失败时释放已创建的心跳和计时资源，再保留原始异常。
    try {
      session.destroy();
    } catch {
      // 原始启动异常更有助于定位配置或宿主环境问题。
    }
    throw error;
  }
  let destroyed = false;
  return () => {
    if (destroyed) return;
    destroyed = true;
    session.destroy();
  };
}
