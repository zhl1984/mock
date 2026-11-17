import type { ActionSegment, EmbodiedEpisode, TargetObject } from "./types";

/** 当前片段每个显式绘框一条记录；不按播放器位置推造或移动帧号。 */
export function getObjectRecordFrames(
  action: ActionSegment,
  target: TargetObject,
) {
  // 兼容旧标注：缺失排除表时，原显式帧按片段时间范围正常展示。
  const excluded = action.targetFrameExclusions?.[target.id] ?? [];
  return target.keyframes.filter(
    (frame) =>
      frame.timeMs >= action.startMs &&
      frame.timeMs <= action.endMs &&
      !excluded.includes(frame.frame),
  );
}

/** 删除一条记录，仍被其他片段引用的源框必须保留，不能全局删帧。 */
export function removeObjectRecord(
  episode: EmbodiedEpisode,
  actionId: string,
  targetId: string,
  frame: number,
): boolean {
  const action = episode.actions.find((item) => item.id === actionId);
  const target = episode.targets.find((item) => item.id === targetId);
  if (
    !action ||
    !target ||
    !action.targetIds.includes(targetId) ||
    !getObjectRecordFrames(action, target).some((item) => item.frame === frame)
  )
    return false;
  // 帧本身可被多个片段共享，先记录本片段的排除关系。
  action.targetFrameExclusions = {
    ...action.targetFrameExclusions,
    [targetId]: [
      ...new Set([...(action.targetFrameExclusions?.[targetId] ?? []), frame]),
    ],
  };
  // 同一对象还有其他有效帧时，片段的对象身份引用继续保留。
  if (!getObjectRecordFrames(action, target).length)
    action.targetIds = action.targetIds.filter((id) => id !== targetId);
  const shared = episode.actions.some(
    (item) =>
      item.id !== actionId &&
      item.targetIds.includes(targetId) &&
      getObjectRecordFrames(item, target).some((row) => row.frame === frame),
  );
  // 当前记录不再使用且无其他引用时，才真正删除源框与空对象。
  if (!shared)
    target.keyframes = target.keyframes.filter((item) => item.frame !== frame);
  if (
    !target.keyframes.length &&
    !episode.actions.some((item) => item.targetIds.includes(targetId))
  )
    // 只清理已经没有框且无人引用的身份，避免残留空对象阻断提交。
    episode.targets = episode.targets.filter((item) => item.id !== targetId);
  action.status = "编辑中";
  return true;
}

/** 本次框复用已有Track身份，冲突不覆盖；其他片段和原身份剩余帧保持。 */
export function associateObjectRecord(
  episode: EmbodiedEpisode,
  actionId: string,
  sourceId: string,
  frame: number,
  destinationId: string,
): "associated" | "conflict" | "invalid" {
  const action = episode.actions.find((item) => item.id === actionId);
  const source = episode.targets.find((item) => item.id === sourceId);
  const destination = episode.targets.find((item) => item.id === destinationId);
  const record =
    action && source && action.targetIds.includes(sourceId)
      ? getObjectRecordFrames(action, source).find(
          (item) => item.frame === frame,
        )
      : undefined;
  if (
    !action ||
    !source ||
    !destination ||
    !record ||
    sourceId === destinationId ||
    !source.labelId ||
    source.labelId !== destination.labelId
  )
    return "invalid";
  // 任何已有同帧框都需用户先处理，关联不能隐式覆盖坐标。
  if (destination.keyframes.some((item) => item.frame === frame))
    return "conflict";
  const transferred = structuredClone(record);
  // 仅明确选择已有身份的记录回显关联，普通新绘框默认保持未选择。
  transferred.associated = true;
  // 移走的是本条记录；来源身份的其他时间、其他片段保持原状。
  removeObjectRecord(episode, actionId, sourceId, frame);
  destination.keyframes = [...destination.keyframes, transferred].sort(
    (a, b) => a.timeMs - b.timeMs,
  );
  action.targetIds = [...new Set([...action.targetIds, destinationId])];
  // 曾在本片段删除过的目标帧，明确关联回来后恢复为有效记录。
  if (action.targetFrameExclusions?.[destinationId])
    action.targetFrameExclusions[destinationId] = action.targetFrameExclusions[
      destinationId
    ].filter((value) => value !== frame);
  // 仅当前片段这一帧的历史交互跟随新身份，不重绑其他片段。
  action.events = action.events.map((event) =>
    event.targetId === sourceId && event.frame === frame
      ? { ...event, targetId: destinationId }
      : event,
  );
  return "associated";
}
