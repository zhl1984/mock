import { i18n } from "@/locales";
import type { EmbodiedEpisode, QualityIssue } from "./types";

/** 时间显示统一为分:秒.毫秒，避免解析时将格式化字符串当整数。 */
export function formatTime(timeMs: number): string {
  const safe = Math.max(0, Math.round(timeMs));
  return `${String(Math.floor(safe / 60000)).padStart(2, "0")}:${String(Math.floor((safe % 60000) / 1000)).padStart(2, "0")}.${String(safe % 1000).padStart(3, "0")}`;
}

/** 校验用户输入的时间；非法字符串交由表单反馈，禁止截取数字误读。 */
export function parseTime(value: string): number | null {
  const match = /^(\d{2,}):([0-5]\d)\.(\d{3})$/.exec(value.trim());
  return match
    ? Number(match[1]) * 60000 + Number(match[2]) * 1000 + Number(match[3])
    : null;
}

/** 按实际时间排序校验完整动作范围，同时保留尚未处理的人工问题。 */
export function validateEpisode(episode: EmbodiedEpisode): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const actions = episode.actions
    .filter((action) => action.status !== "已跳过")
    .sort((a, b) => a.startMs - b.startMs);
  /** 添加业务规则问题，文案使用全局语言包以便与属性面板共享。 */
  function add(
    id: string,
    rule: string,
    code: string,
    frame?: number,
    level: QualityIssue["level"] = "error",
  ) {
    issues.push({
      id,
      level,
      type: ["label", "result", "confidence"].includes(rule)
        ? "动作语义"
        : ["target", "keyframe"].includes(rule)
          ? "目标框"
          : rule === "description"
            ? "描述不完整"
            : "时间边界",
      message: i18n.global.t(`embodiedWorkbench.validation.${rule}`, { code }),
      frame,
      resolved: false,
    });
  }
  if (!actions.length) add("episode-empty", "empty", "");
  actions.forEach((action, index) => {
    if (!action.label.trim()) add(`${action.id}-label`, "label", action.code);
    if (
      !Number.isFinite(action.startMs) ||
      !Number.isFinite(action.endMs) ||
      action.startMs >= action.endMs
    )
      add(`${action.id}-range`, "range", action.code);
    if (action.startMs < 0 || action.endMs > episode.durationMs)
      add(`${action.id}-bounds`, "bounds", action.code);
    if (action.result === "无法判断")
      add(`${action.id}-result`, "result", action.code);
    if (!action.targetIds.length)
      add(`${action.id}-target`, "target", action.code);
    if (!action.description.trim())
      add(`${action.id}-description`, "description", action.code);
    if (action.confidence < 70)
      add(
        `${action.id}-confidence`,
        "confidence",
        action.code,
        undefined,
        "warning",
      );
    action.targetIds.forEach((id) => {
      if (!episode.targets.find((target) => target.id === id)?.keyframes.length)
        add(`${action.id}-${id}-keyframe`, "keyframe", action.code);
    });
    const previous = actions[index - 1];
    // 用户可以增删动作，不依赖数组顺序；仅比较实际相邻时间范围。
    if (previous && action.startMs < previous.endMs)
      add(
        `${action.id}-overlap`,
        "overlap",
        action.code,
        Math.round((action.startMs * episode.fps) / 1000),
      );
    if (previous && action.startMs > previous.endMs)
      add(
        `${action.id}-gap`,
        "gap",
        action.code,
        Math.round((previous.endMs * episode.fps) / 1000),
        "warning",
      );
  });
  return [
    ...issues,
    ...episode.actions.flatMap((action) =>
      action.issues.filter((issue) => !issue.resolved),
    ),
  ];
}
