/** 被协调对象的统一同步生命周期，业务参数由外部适配器闭包保存。 */
export interface ManagedActivity {
  /** 开始一次活动。 */
  start(): void;
  /** 暂停活动，不表示结束。 */
  pause(): void;
  /** 继续已暂停的活动。 */
  resume(): void;
  /** 最终结束并释放资源，业务结束动作由实现决定。 */
  destroy(): void;
  /** 覆盖会话的隐藏暂停策略；未配置时继承会话默认值。 */
  pauseWhenHidden?: boolean;
}

/** 通用协调配置，不包含计时或心跳业务。 */
export interface ActivitySessionOptions {
  /** 要管理的生命周期对象，按数组顺序启动和切换状态。 */
  activities: readonly ManagedActivity[];
  /** 页面隐藏时暂停对象，默认 true；允许每个对象独立覆盖。 */
  pauseWhenHidden?: boolean;
}

interface ActivityEntry {
  target: ManagedActivity;
  pauseWhenHidden: boolean;
  paused: boolean;
}

/** 协调外部对象的生命周期及可见性，不创建业务对象或代理其数据。 */
export class ActivitySession {
  private readonly entries: ActivityEntry[];
  private readonly document =
    typeof document === "undefined" ? undefined : document;
  private started = false;
  private destroyed = false;
  private paused = false;

  /** 先完整校验所有方法，再保存配置；无效对象不会触发任何业务调用。 */
  constructor(options: ActivitySessionOptions) {
    if (!Array.isArray(options?.activities))
      throw new TypeError("activities must be an array");
    this.entries = options.activities.map((target, index) => {
      for (const method of ["start", "pause", "resume", "destroy"] as const) {
        if (!target || typeof target[method] !== "function") {
          throw new TypeError(
            `activities[${index}].${method} must be a function`,
          );
        }
      }
      return {
        target,
        pauseWhenHidden:
          target.pauseWhenHidden ?? options.pauseWhenHidden ?? true,
        paused: false,
      };
    });
  }

  /** 启动一次会话；部分启动失败时清理全部对象，防止遗留资源。 */
  start(): void {
    if (this.started || this.destroyed)
      throw new Error("ActivitySession cannot be started again");
    this.started = true;
    try {
      for (const entry of this.entries) entry.target.start();
      this.document?.addEventListener(
        "visibilitychange",
        this.handleVisibilityChange,
      );
      this.applyPolicy();
    } catch (error) {
      // 清理失败不覆盖原始启动错误，但仍保留控制台诊断。
      try {
        this.destroy();
      } catch (cleanupError) {
        console.error("[ActivitySession]", cleanupError);
      }
      throw error;
    }
  }

  /** 手动暂停所有对象，不被页面重新可见自动解除。 */
  pause(): void {
    this.paused = true;
    this.applyPolicy();
  }

  /** 解除手动暂停，仍尊重每个对象的隐藏策略。 */
  resume(): void {
    this.paused = false;
    this.applyPolicy();
  }

  /** 幂等清理全部对象，即使某个对象抛错也继续清理其余对象。 */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.document?.removeEventListener(
      "visibilitychange",
      this.handleVisibilityChange,
    );
    const errors: unknown[] = [];
    for (const entry of this.entries) {
      try {
        entry.target.destroy();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw Object.assign(new Error("ActivitySession cleanup failed"), {
        errors,
      });
  }

  /** 仅响应可见性变化，不直接决定业务结束动作。 */
  private handleVisibilityChange = (): void => {
    this.applyPolicy();
  };

  /** 只在状态变化时调用方法，避免重复可见性事件造成重复恢复。 */
  private applyPolicy(): void {
    if (!this.started || this.destroyed) return;
    const errors: unknown[] = [];
    for (const entry of this.entries) {
      const paused =
        this.paused || (!!this.document?.hidden && entry.pauseWhenHidden);
      if (paused === entry.paused) continue;
      try {
        entry.target[paused ? "pause" : "resume"]();
        entry.paused = paused;
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      // 使用普通 Error 附带原始异常，兼容未提供 ES2021 AggregateError 的环境。
      throw Object.assign(
        new Error("ActivitySession state transition failed"),
        { errors },
      );
  }
}
