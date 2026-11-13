import type { ObjectRecord } from "./types";

/** 未关联对象视为各自独立分组，不能把所有 null 当成同一条轨迹。 */
export function trackKey(item: ObjectRecord): string {
  return item.trackId === null ? `object:${item.key}` : `track:${item.trackId}`;
}
/**
 * 按其他帧同标签 track 去重；当前帧占用的实体不可再次关联。
 * 未关联对象先作为独立候选，真正选择时才分配 trackId。
 * 代表只影响下拉显示，不改变整条 track 中各对象的名称。
 */
export function relationOptions(items: ObjectRecord[], current: ObjectRecord) {
  const occupied = new Set(
    items
      .filter(
        (item) =>
          item.key !== current.key &&
          item.meta.frameId === current.meta.frameId,
      )
      .map(trackKey),
  );
  const representatives = new Map<string, ObjectRecord>();
  const currentTrack = trackKey(current);
  const movingFrames = new Set(
    items
      .filter((item) => trackKey(item) === currentTrack)
      .map((item) => item.meta.frameId),
  );
  // 最早帧作为稳定代表；未分配帧号的草稿暂不提供关联候选。
  const sorted = [...items].sort(
    (a, b) => (a.meta.frameId ?? Infinity) - (b.meta.frameId ?? Infinity),
  );
  for (const item of sorted) {
    if (
      item.key === current.key ||
      item.labelId !== current.labelId ||
      item.meta.frameId === undefined ||
      item.meta.frameId === current.meta.frameId
    )
      continue;
    const key = trackKey(item);
    if (occupied.has(key) || representatives.has(key)) continue;
    // 整条轨迹合并时也不能与目标轨迹在其他帧发生占用冲突。
    if (
      key !== currentTrack &&
      items.some(
        (member) =>
          trackKey(member) === key && movingFrames.has(member.meta.frameId),
      )
    )
      continue;
    representatives.set(key, item);
  }
  return [...representatives.values()].map((item) => ({
    value: item.key,
    label: item.name,
  }));
}
/**
 * 当前关联以其他帧代表显示，单独 track 或关联目标已删除则显示未选择。
 * 不持久化代表对象 ID，删除代表后可以自动使用同 track 的其他帧。
 */
export function selectedRelation(
  items: ObjectRecord[],
  current: ObjectRecord,
): string | undefined {
  if (current.trackId === null) return;
  return relationOptions(items, current).find(
    (option) =>
      items.find((item) => item.key === option.value)?.trackId ===
      current.trackId,
  )?.value;
}
