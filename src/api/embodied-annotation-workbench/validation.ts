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

/**
 * 按实际时间检查动作和目标，返回片段、对象及字段定位信息。
 * 不要求目标数量或人工确认状态；保留新界面仍能处理的人工问题。
 * 时间检查不改变原始排序或标注时间，避免校验产生隐式业务修改。
 */
export function validateEpisode(episode: EmbodiedEpisode): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const isOpenVocabulary = episode.embodiedMode === "open-vocabulary";
  const actions = episode.actions
    .filter((action) => action.status !== "已跳过")
    .sort((a, b) => a.startMs - b.startMs);
  /** 开放模式下保留“无效静止”片段的时间轴防重叠检查，但跳过语义填写校验。 */
  const timelineActions = isOpenVocabulary
    ? [...episode.actions].sort((a, b) => a.startMs - b.startMs)
    : actions;
  /**
   * 规则结果携带稳定对象与字段 ID，界面无需解析提示文本定位。
   * 常规文案继续复用既有国际化键，保持旧调用方错误展示一致。
   */
  function add(
    id: string,
    rule: string,
    code: string,
    navigation: Pick<
      QualityIssue,
      "actionId" | "targetId" | "field" | "frame"
    > = {},
    level: QualityIssue["level"] = "error",
  ) {
    issues.push({
      id,
      level,
      type: ["label", "result"].includes(rule)
        ? "动作语义"
        : ["target", "keyframe"].includes(rule)
          ? "目标框"
          : rule === "description"
            ? "描述不完整"
            : "时间边界",
      message: i18n.global.t(`embodiedWorkbench.validation.${rule}`, { code }),
      ...navigation,
      resolved: false,
    });
  }
  if (!actions.length) add("episode-empty", "empty", "", { field: "actions" });
  timelineActions.forEach((action, index) => {
    /** 同一动作的常规字段问题使用相同定位约定。 */
    function addAction(
      rule: string,
      field: string,
      level: QualityIssue["level"] = "error",
    ) {
      add(
        `${action.id}-${rule}`,
        rule,
        action.code,
        { actionId: action.id, field },
        level,
      );
    }
    const isSkipped =
      action.status === "已跳过" || action.qualityStatus === "skip";
    if (!isSkipped) {
      if (isOpenVocabulary) {
        if (!(action.verb ?? action.label).trim()) addAction("label", "verb");
        if (!(action.narration ?? action.description).trim())
          addAction("description", "narration");
        if (
          action.qualityStatus === "failed" &&
          !(action.failReason ?? "").trim()
        )
          addAction("failReason", "failReason");
      } else {
        if (!action.label.trim()) addAction("label", "label");
        if (!action.labelId && action.result === "无法判断")
          addAction("result", "result");
        if (!action.labelId && !action.description.trim())
          addAction("description", "description");
      }
    }
    // 非有限数与逆序区间均阻止提交，不依赖播放器自行修正输入。
    if (
      !Number.isFinite(action.startMs) ||
      !Number.isFinite(action.endMs) ||
      action.startMs >= action.endMs
    )
      addAction("range", "startMs");
    if (action.startMs < 0 || action.endMs > episode.durationMs)
      addAction("bounds", action.startMs < 0 ? "startMs" : "endMs");
    // 不要求目标数量，但任何已关联目标都必须存在且有明确关键帧。
    if (!isSkipped) {
      action.targetIds.forEach((id) => {
        if (
          !episode.targets.find((target) => target.id === id)?.keyframes.length
        )
          add(`${action.id}-${id}-keyframe`, "keyframe", action.code, {
            actionId: action.id,
            targetId: id,
            field: "keyframes",
          });
      });
    }
    const previous = timelineActions[index - 1];
    if (previous && action.startMs < previous.endMs)
      add(`${action.id}-overlap`, "overlap", action.code, {
        actionId: action.id,
        field: "startMs",
        frame: Math.round((action.startMs * episode.fps) / 1000),
      });
    // 新片段以结束时间 +1ms 创建，允许该边界精度差，不改变原始时间。
    if (previous && action.startMs - previous.endMs > 1)
      add(
        `${action.id}-gap`,
        "gap",
        action.code,
        {
          actionId: action.id,
          field: "startMs",
          frame: Math.round((previous.endMs * episode.fps) / 1000),
        },
        "warning",
      );
  });
  // 没有关联片段的已建对象也不能以空关键帧通过提交；开放模式还要求显式命名。
  for (const target of episode.targets) {
    if (isOpenVocabulary && !target.name.trim()) {
      add(`${target.id}-name`, "targetName", target.trackId || target.id, {
        targetId: target.id,
        field: "name",
      });
    }
    if (
      !target.keyframes.length &&
      !issues.some((issue) => issue.targetId === target.id)
    )
      add(`${target.id}-keyframe`, "keyframe", target.name || target.trackId, {
        targetId: target.id,
        field: "keyframes",
      });
  }
  return [
    ...issues,
    ...episode.actions
      .filter((action) => action.status !== "已跳过")
      .flatMap((action) =>
        action.issues
          .filter(
            (issue) =>
              !issue.resolved &&
              issue.type !== "多模态" &&
              !issue.field?.startsWith("events") &&
              !issue.id.startsWith("event-") &&
              // 历史样例 issue-07 专门校验已移除的释放/放置事件先后顺序。
              issue.id !== "issue-07",
          )
          .map((issue) => ({
            ...issue,
            actionId: issue.actionId ?? action.id,
          })),
      ),
  ];
}
