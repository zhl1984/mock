import { generateId } from "@/utils/id";
import { Tracking } from "./tracking";
import type {
  EventProperties,
  HeartbeatActivity,
  HeartbeatOptions,
  HeartbeatType,
} from "./types";
import type { HeartbeatBody } from "@/api/tracking";

interface ActiveEntry {
  /** 每个 ENTER 到 LEAVE 段独立标识，恢复时重新生成。 */
  clientId: string;
  /** 当前段下次发送的序号；ENTER 为 0，后续请求递增。 */
  requestSeq: number;
  eventKey: string;
  pagePath: string;
  properties: EventProperties;
  paused: boolean;
}

const actions: Record<HeartbeatType, HeartbeatBody["action"]> = {
  start: "ENTER",
  heartbeat: "TICK",
  end: "LEAVE",
};

/** 管理心跳活动和周期发送，不管理计时或页面可见性，与普通事件记录保持单向依赖。 */
export class Heartbeat {
  private readonly options: Required<HeartbeatOptions>;
  private readonly tracking = new Tracking();
  private readonly activities = new Map<string, ActiveEntry>();
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private deadline = 0;
  private paused = false;
  private destroyed = false;
  /** 校验发送间隔，不注册浏览器生命周期监听。 */
  constructor(options: HeartbeatOptions = {}) {
    this.options = {
      intervalMs: options.intervalMs ?? 60_000,
      reportOnStart: options.reportOnStart ?? true,
      reportOnEnd: options.reportOnEnd ?? true,
      reportOnDestroy: options.reportOnDestroy ?? true,
    };
    // 避免浏览器将非法延迟截断为高频循环。
    if (
      !Number.isFinite(this.options.intervalMs) ||
      this.options.intervalMs <= 0 ||
      this.options.intervalMs > 2147483647
    )
      throw new RangeError("intervalMs must be between 0 and 2147483647");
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
      clientId: generateId(),
      requestSeq: 0,
      eventKey,
      pagePath,
      properties: JSON.parse(JSON.stringify(properties)) as EventProperties,
      paused: this.paused,
    };
    this.activities.set(id, entry);
    if (!entry.paused && this.options.reportOnStart)
      this.report(entry, "start");
    this.ensureScheduler();
    return { id, end: () => this.end(id) };
  }

  /** 结束指定活动，未知或已结束 ID 不重复发送。 */
  end(id: string): void {
    this.finish(id, this.options.reportOnEnd);
  }

  /** 释放活动和发送调度资源；是否补发最终记录由独立配置决定。 */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.pauseScheduler();
    for (const id of this.activities.keys())
      this.finish(id, this.options.reportOnDestroy);
  }

  /** 先移除活动，再调用外部记录能力，保证重复结束幂等。 */
  private finish(id: string, report: boolean): void {
    const entry = this.activities.get(id);
    if (!entry) return;
    this.activities.delete(id);
    if (!this.activities.size) this.pauseScheduler();
    // 暂停时已关闭当前段；暂停后结束或销毁不得再次发送 LEAVE。
    if (report && !entry.paused) this.report(entry, "end");
  }

  /** 同步分配段内序号，不根据发送结果回退，避免失败请求与后续请求重号。 */
  private report(entry: ActiveEntry, type: HeartbeatType): void {
    const action = actions[type];
    this.tracking.record(
      "heartbeat",
      entry.eventKey,
      {
        ...entry.properties,
        clientId: entry.clientId,
        requestSeq: type === "start" ? 0 : ++entry.requestSeq,
        action,
      },
      entry.pagePath,
    );
  }

  /** 结束当前有效心跳段并暂停周期发送；重复暂停不重复发送 LEAVE。 */
  pause(): void {
    if (this.destroyed || this.paused) return;
    this.paused = true;
    this.pauseScheduler();
    for (const entry of this.activities.values()) {
      entry.paused = true;
      if (this.options.reportOnEnd) this.report(entry, "end");
    }
  }

  /** 开始新的有效心跳段并发送 ENTER；重复恢复不重复发送。 */
  resume(): void {
    if (this.destroyed || !this.paused) return;
    this.paused = false;
    for (const entry of this.activities.values()) {
      entry.paused = false;
      entry.clientId = generateId();
      entry.requestSeq = 0;
      if (this.options.reportOnStart) this.report(entry, "start");
    }
    this.ensureScheduler();
  }

  /** 一个实例共用 timeout，按预期时间校正耗时并跳过错过的节点。 */
  private ensureScheduler(): void {
    if (
      this.destroyed ||
      this.paused ||
      !this.activities.size ||
      this.timeout !== undefined
    )
      return;
    this.deadline = performance.now() + this.options.intervalMs;
    this.schedule();
  }

  /** 发送后沿原时间线安排下一次，回调中的暂停或结束优先于重新调度。 */
  private schedule(): void {
    this.timeout = setTimeout(
      () => {
        this.timeout = undefined;
        for (const entry of this.activities.values())
          this.report(entry, "heartbeat");
        if (
          this.destroyed ||
          this.paused ||
          !this.activities.size ||
          this.timeout !== undefined
        )
          return;
        const now = performance.now();
        this.deadline +=
          Math.max(
            1,
            Math.floor((now - this.deadline) / this.options.intervalMs) + 1,
          ) * this.options.intervalMs;
        this.schedule();
      },
      Math.max(0, this.deadline - performance.now()),
    );
  }

  /** 释放周期任务，不改变活动和发送暂停策略。 */
  private pauseScheduler(): void {
    if (this.timeout !== undefined) clearTimeout(this.timeout);
    this.timeout = undefined;
  }
}
