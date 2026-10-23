import { generateId } from "@/utils/id";
import { ActivityTimer } from "./timer";
import { Tracking } from "./tracking";
import type {
  EventProperties,
  HeartbeatActivity,
  HeartbeatOptions,
  HeartbeatType,
} from "./types";
import type { HeartbeatBody } from "@/api/tracking";

interface ActiveEntry {
  eventKey: string;
  pagePath: string;
  properties: EventProperties;
  timer: ActivityTimer;
}

const actions: Record<HeartbeatType, HeartbeatBody["action"]> = {
  start: "ENTER",
  heartbeat: "TICK",
  end: "LEAVE",
};

/** 管理计时活动、可见性和周期发送，与普通事件记录保持单向依赖。 */
export class Heartbeat {
  private readonly options: Required<HeartbeatOptions>;
  private readonly tracking = new Tracking();
  private readonly activities = new Map<string, ActiveEntry>();
  private readonly scheduler: ActivityTimer;
  private destroyed = false;
  private readonly document =
    typeof document === "undefined" ? undefined : document;

  /** 校验定时器边界并为整个实例注册一个可见性监听。 */
  constructor(options: HeartbeatOptions = {}) {
    this.options = {
      intervalMs: options.intervalMs ?? 60_000,
      pauseWhenHidden: options.pauseWhenHidden ?? true,
      suspendHeartbeatWhenHidden: options.suspendHeartbeatWhenHidden ?? true,
      reportOnStart: options.reportOnStart ?? true,
      reportOnEnd: options.reportOnEnd ?? true,
      reportOnDestroy: options.reportOnDestroy ?? false,
    };
    // 共享刷新调度使用校正漂移的 timeout；构造校验在注册浏览器监听之前完成。
    this.scheduler = new ActivityTimer({
      intervalMs: this.options.intervalMs,
      onTick: () => {
        for (const entry of this.activities.values())
          this.report(entry, "heartbeat");
      },
    });
    this.document?.addEventListener(
      "visibilitychange",
      this.handleVisibilityChange,
    );
  }

  /** 为活动快照事件标识、参数及页面地址，后续心跳与结束记录归属同一页面。 */
  start(
    eventKey: string = "heartbeat",
    properties: EventProperties = {},
    pagePath: string = location.href,
  ): HeartbeatActivity {
    if (this.destroyed) throw new Error("Heartbeat has been destroyed");
    const id = generateId();
    const entry: ActiveEntry = {
      eventKey,
      pagePath,
      properties: JSON.parse(JSON.stringify(properties)) as EventProperties,
      timer: new ActivityTimer(),
    };
    // 统计时长与周期发送独立；隐藏时是否累计由计时策略决定。
    if (!(this.document?.hidden && this.options.pauseWhenHidden))
      entry.timer.resume();
    this.activities.set(id, entry);
    if (this.options.reportOnStart) this.report(entry, "start");
    this.ensureScheduler();
    return { id, end: () => this.end(id) };
  }

  /** 结束指定活动，未知或已结束 ID 不重复发送。 */
  end(id: string): void {
    this.finish(id, this.options.reportOnEnd);
  }

  /** 释放活动和浏览器资源；是否补发最终记录由独立配置决定。 */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.document?.removeEventListener(
      "visibilitychange",
      this.handleVisibilityChange,
    );
    this.scheduler.destroy();
    for (const id of this.activities.keys())
      this.finish(id, this.options.reportOnDestroy);
  }

  /** 先移除活动，再调用外部记录能力，保证重复结束幂等。 */
  private finish(id: string, report: boolean): void {
    const entry = this.activities.get(id);
    if (!entry) return;
    entry.timer.destroy();
    this.activities.delete(id);
    if (!this.activities.size) this.pauseScheduler();
    if (report) this.report(entry, "end");
  }

  /** 将生命周期转换为 action；内部活动 ID 与计时状态不加入接口参数。 */
  private report(entry: ActiveEntry, type: HeartbeatType): void {
    const action = actions[type];
    this.tracking.record(
      "heartbeat",
      entry.eventKey,
      {
        ...entry.properties,
        action,
      },
      entry.pagePath,
    );
  }

  /** 一个实例共享周期调度，无活动或隐藏暂停发送时不保留定时器。 */
  private ensureScheduler(): void {
    if (this.destroyed || !this.activities.size) return;
    if (this.document?.hidden && this.options.suspendHeartbeatWhenHidden)
      return;
    this.scheduler.resume();
  }

  /** 清理调度引用，允许恢复可见后重新从完整周期开始。 */
  private pauseScheduler(): void {
    this.scheduler.pause();
  }

  /** 分别应用计时和发送策略，不把标签页隐藏当作活动结束。 */
  private handleVisibilityChange = (): void => {
    if (this.options.pauseWhenHidden) {
      for (const entry of this.activities.values()) {
        if (this.document?.hidden) entry.timer.pause();
        else entry.timer.resume();
      }
    }
    if (this.document?.hidden && this.options.suspendHeartbeatWhenHidden)
      this.pauseScheduler();
    else this.ensureScheduler();
  };
}
