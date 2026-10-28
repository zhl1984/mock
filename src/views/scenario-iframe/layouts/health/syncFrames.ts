/** 从宿主全量同步中取出可直接保存的帧；其他动作不覆盖上一次完整快照。 */
export function readSyncedFrames(payload: unknown): unknown[] | undefined {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
  const data = payload as { action?: unknown; frames?: unknown };
  if (data.action !== "sync" || !Array.isArray(data.frames)) return;
  return data.frames;
}
