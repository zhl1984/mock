/**
 * 埋点能力统一入口，项目内从 @/utils/tracking 引入，外部应用从 SDK 引入。
 * 所有采集均由调用方主动启动，不会因导入模块自动记录事件。
 *
 * 选择方式：
 * - 记录页面访问、按钮操作等单次事件：Tracking。
 * - 独立发送分段心跳：Heartbeat。
 * - 只统计时长、刷新界面：ActivityTimer。
 * - 同时统计时长、发送心跳、处理页面隐藏：startActivityTracking。
 * - 协调自定义对象的统一生命周期：ActivitySession。
 */

/**
 * 手动埋点入口，无需传构造参数；事件类型决定使用的接口。
 * @example
 * const tracking = new Tracking();
 * tracking.record("function", "button.click", { source: "toolbar" });
 * // 参数依次为类型、事件 key、附带信息（默认 {}）、页面地址（默认 location.href）。
 */
export { Tracking } from "./tracking";

/**
 * 独立心跳：start 发送 ENTER，周期发送 TICK；pause 发送 LEAVE，resume 重新发送 ENTER。
 * 不管理页面可见性或展示计时。活动句柄的 end() 结束单个活动，destroy() 清理实例。
 * @example
 * const heartbeat = new Heartbeat({ intervalMs: 60000 });
 * const activity = heartbeat.start("annotation.working", { taskId: 12, itemId: 34 });
 * heartbeat.pause();
 * heartbeat.resume();
 * activity.end();
 * heartbeat.destroy();
 */
export { Heartbeat } from "./heartbeat";

/**
 * 通用生命周期协调器，接收实现 start/pause/resume/destroy 的外部对象。
 * start() 启动，pause()/resume() 手动切换，destroy() 清理；默认隐藏时暂停。
 * 仅需要计时与心跳组合时，优先使用 startActivityTracking，避免重复编写适配器。
 */
export { ActivitySession } from "./session";
/** 协调器配置及被管理对象必须实现的生命周期契约。 */
export type { ActivitySessionOptions, ManagedActivity } from "./session";

/**
 * 独立有效时长计时器，构造后通过 resume() 启动，pause() 暂停，destroy() 结束。
 * 恢复保留剩余刷新间隔；销毁时额外输出一次最终快照。默认格式 HH:mm:ss。
 * @example
 * const timer = new ActivityTimer({ intervalMs: 1000, onTick: ({ formatted }) => {
 *   output.textContent = formatted;
 * } });
 * timer.resume();
 * // 可直接读取 timer.seconds、timer.formatted 或 timer.elapsed()（毫秒）。
 * timer.destroy();
 */
export { ActivityTimer } from "./timer";
/** 展示刷新间隔、格式化和回调配置，以及回调的 seconds/formatted 快照。 */
export type { ActivityTimerOptions, TimerSnapshot } from "./timer";

/**
 * 活动统计业务入口，调用即启动计时、心跳和可见性管理，返回幂等 destroy 函数。
 * 默认隐藏时暂停计时并结束心跳段，恢复可见时继续计时并开启新心跳段。
 * 调用方需在业务结束或组件卸载时调用 destroy()。
 * @example
 * const destroy = startActivityTracking({
 *   eventKey: "annotation.working",
 *   properties: { taskId: 12, itemId: 34 },
 *   heartbeat: { intervalMs: 60000 },
 *   timer: { intervalMs: 1000, onTick: ({ formatted }) => {
 *     output.textContent = formatted;
 *   } },
 *   pauseWhenHidden: true,
 * });
 * destroy();
 */
export { startActivityTracking } from "./activity";
/** 活动事件参数、独立心跳/展示配置及页面隐藏策略。 */
export type { ActivityTrackingOptions } from "./activity";

/**
 * 服务装配工具：preferBeacon(beaconService, httpService)。通常由 SDK 或 API 集成层使用。
 * 浏览器支持 sendBeacon 时直接选择 Beacon，仅不支持时使用备用服务；发送失败不自动切换。
 */
export { preferBeacon } from "./service";
/** 通用事件与服务契约，以及独立心跳的配置、句柄和生命周期类型。 */
export type {
  JsonValue,
  EventProperties,
  TrackingEvent,
  TrackingService,
  HeartbeatOptions,
  HeartbeatActivity,
  HeartbeatInfo,
  HeartbeatType,
} from "./types";
