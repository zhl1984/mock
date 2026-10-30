/** 界面刷新快照，秒数按真实累计毫秒向下取整。 */
export interface TimerSnapshot {
  seconds: number;
  formatted: string;
}

/** 展示刷新配置，不改变真实时长的统计方式。 */
export interface ActivityTimerOptions {
  /** 刷新间隔，默认 1000 毫秒，须为不超过 2147483647 的有限正数。 */
  intervalMs?: number;
  /** 自定义累计秒数的展示方式，默认 HH:mm:ss，小时不按 24 小时归零。 */
  format?: (seconds: number) => string;
  /** 周期刷新回调；销毁时立即输出一次最终快照，未配置时不创建定时器。 */
  onTick?: (snapshot: TimerSnapshot) => void;
}

/** 默认格式仅表示时长，不受日期、时区和一天长度限制。 */
function formatDuration(seconds: number): string {
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

/** 使用单调时钟累计有效时长；递归 timeout 只负责展示刷新，不按次数累计。 */
export class ActivityTimer {
  private accumulated = 0;
  private startedAt: number | undefined;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private deadline = 0;
  private destroyed = false;
  private readonly intervalMs: number;
  private readonly format: (seconds: number) => string;
  private readonly onTick: ActivityTimerOptions["onTick"];

  /** 默认暂停；兼容心跳内部的初始运行标志，配置对象用于独立展示计时。 */
  constructor(options: ActivityTimerOptions | boolean = {}) {
    const config = typeof options === "boolean" ? {} : options;
    this.intervalMs = config.intervalMs ?? 1000;
    this.format = config.format ?? formatDuration;
    this.onTick = config.onTick;
    // 拒绝浏览器会截断或溢出的延迟，避免形成高频空转。
    if (
      !Number.isFinite(this.intervalMs) ||
      this.intervalMs <= 0 ||
      this.intervalMs > 2147483647
    ) {
      throw new RangeError("intervalMs must be between 0 and 2147483647");
    }
    if (options === true) this.resume();
  }

  /** 幂等恢复，保留之前累计的有效时长。 */
  resume(): void {
    if (this.destroyed || this.startedAt !== undefined) return;
    this.startedAt = performance.now();
    // 使用有效时长对齐刷新节点，暂停经过的墙钟时间不消耗剩余间隔。
    this.deadline =
      this.startedAt + this.intervalMs - (this.accumulated % this.intervalMs);
    this.schedule();
  }

  /** 暂停时结算本段时间，避免隐藏时长被累计。 */
  pause(): void {
    this.accumulated = this.elapsed();
    this.startedAt = undefined;
    if (this.timeout !== undefined) clearTimeout(this.timeout);
    this.timeout = undefined;
  }

  /** 返回完整累计秒数，刷新间隔不影响取值精度。 */
  get seconds(): number {
    return Math.floor(this.elapsed() / 1000);
  }

  /** 按当前累计秒数生成展示文本。 */
  get formatted(): string {
    return this.format(this.seconds);
  }

  /** 结算并释放调度资源，只回调一次最终快照；回调中也不能恢复或重复销毁。 */
  destroy(): void {
    if (this.destroyed) return;
    this.pause();
    this.destroyed = true;
    const seconds = this.seconds;
    this.onTick?.({ seconds, formatted: this.format(seconds) });
  }

  /** 用预期时间线校正回调耗时，阻塞后跳过错过的节点，不密集补发。 */
  private schedule(): void {
    if (
      !this.onTick ||
      this.destroyed ||
      this.startedAt === undefined ||
      this.timeout !== undefined
    )
      return;
    this.timeout = setTimeout(
      () => {
        this.timeout = undefined;
        const seconds = this.seconds;
        try {
          this.onTick?.({ seconds, formatted: this.format(seconds) });
        } finally {
          // 回调可能主动暂停、恢复或销毁，不能覆盖其新建的调度。
          if (
            this.startedAt !== undefined &&
            !this.destroyed &&
            this.timeout === undefined
          ) {
            const now = performance.now();
            this.deadline +=
              Math.max(
                1,
                Math.floor((now - this.deadline) / this.intervalMs) + 1,
              ) * this.intervalMs;
            this.schedule();
          }
        }
      },
      Math.max(0, this.deadline - performance.now()),
    );
  }

  /** 返回累计毫秒数，不修改计时状态。 */
  elapsed(): number {
    return (
      this.accumulated +
      (this.startedAt === undefined
        ? 0
        : Math.max(0, performance.now() - this.startedAt))
    );
  }
}
