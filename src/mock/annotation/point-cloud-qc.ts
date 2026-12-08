import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import type { IQcComment } from "@/api/point-cloud-qc-types";
import { createPointCloudQcHistory } from "@/api/point-cloud-qc-history";

/** 一个数据集的批注合并保存，清除全任务时只需一次原子写入。 */
interface QcDatasetSnapshot {
  clips: Record<string, IQcComment[]>;
  progress?: Record<string, SampleProgress>;
  /** 内置历史单独保存，清除标注与当前批注时不修改。 */
  histories?: Record<string, IQcComment[]>;
}

export interface SampleProgress {
  submitted?: boolean;
  reviewDecision?: "pass" | "reject" | null;
}

export function readPointCloudProgress(dataset: string, clipId: string): Promise<SampleProgress> {
  return inDataset(dataset, async (key) => {
    const snapshot = await readMockStorage(key, isSnapshot);
    return snapshot?.progress?.[clipId] ?? {};
  });
}

export function savePointCloudProgress(dataset: string, clipId: string, patch: SampleProgress): Promise<void> {
  return inDataset(dataset, async (key) => {
    const snapshot: QcDatasetSnapshot = (await readMockStorage(key, isSnapshot)) ?? { clips: {} };
    snapshot.progress = { ...snapshot.progress, [clipId]: { ...snapshot.progress?.[clipId], ...patch } };
    await writeMockStorage(key, snapshot);
  });
}

const pending = new Map<string, Promise<unknown>>();

/** 校验历史与新批注的必要字段，损坏的记录不以示例覆盖。 */
function isSnapshot(value: unknown): value is QcDatasetSnapshot {
  if (!value || typeof value !== "object" || !("clips" in value)) return false;
  const clips = value.clips;
  if (!clips || typeof clips !== "object" || Array.isArray(clips)) return false;
  const histories = "histories" in value ? value.histories : undefined;
  if (
    histories !== undefined &&
    (!histories || typeof histories !== "object" || Array.isArray(histories))
  )
    return false;
  return [...Object.values(clips), ...Object.values(histories ?? {})].every(
    (list) =>
      Array.isArray(list) &&
      list.every(
        (comment: unknown) =>
          !!comment &&
          typeof comment === "object" &&
          "id" in comment &&
          typeof comment.id === "string" &&
          "clipId" in comment &&
          typeof comment.clipId === "string" &&
          "scope" in comment &&
          ["clip", "object"].includes(String(comment.scope)) &&
          "content" in comment &&
          typeof comment.content === "string" &&
          "reviewerName" in comment &&
          typeof comment.reviewerName === "string" &&
          "createdAt" in comment &&
          typeof comment.createdAt === "string",
      ),
  );
}

/** 读取两轮独立的固定历史，避免清除对象后历史跟随标注种子消失。 */
export function readPointCloudQcHistoryMock(
  dataset: string,
  clipId: string,
): Promise<IQcComment[]> {
  return inDataset(dataset, async (key) => {
    const snapshot: QcDatasetSnapshot = (await readMockStorage(
      key,
      isSnapshot,
    )) ?? { clips: {} };
    const existing = snapshot.histories?.[clipId] ?? [];
    const existingIds = new Set(existing.map((comment) => comment.id));
    // 已保存的旧样例也补齐新增条目；稳定 ID 保证重复读取不叠加历史。
    const additions = createPointCloudQcHistory(clipId).filter(
      (comment) => !existingIds.has(comment.id),
    );
    if (additions.length) {
      snapshot.histories = {
        ...snapshot.histories,
        [clipId]: [...existing, ...additions],
      };
      await writeMockStorage(key, snapshot);
    }
    return structuredClone(snapshot.histories?.[clipId] ?? []);
  });
}

/** 同数据集读改写串行执行，避免多个组件或样本同时保存丢失数据。 */
function inDataset<T>(
  dataset: string,
  run: (key: string) => Promise<T>,
): Promise<T> {
  const key = `point-cloud-qc:${dataset}`;
  const previous = pending.get(key) ?? Promise.resolve();
  // 前一操作的异常交给原调用方处理，下一次操作仍允许重试。
  const result = previous.then(
    () => run(key),
    () => run(key),
  );
  const settled = result.then(
    () => undefined,
    () => undefined,
  );
  pending.set(key, settled);
  void settled.then(() => {
    if (pending.get(key) === settled) pending.delete(key);
  });
  return result;
}

/** 读取样本审核批注；仅无该样本记录时写入传入种子，空数组保持有效。 */
export function readPointCloudQcMock(
  dataset: string,
  clipId: string,
  seed: IQcComment[],
): Promise<IQcComment[]> {
  return inDataset(dataset, async (key) => {
    const snapshot = (await readMockStorage(key, isSnapshot)) ?? { clips: {} };
    if (!Object.prototype.hasOwnProperty.call(snapshot.clips, clipId)) {
      snapshot.clips[clipId] = structuredClone(seed);
      await writeMockStorage(key, snapshot);
    }
    return structuredClone(snapshot.clips[clipId]);
  });
}

/** 保存当前样本的完整批注列表；等待文件或静态演示会话写入成功。 */
export function savePointCloudQcMock(
  dataset: string,
  clipId: string,
  comments: IQcComment[],
  decision?: "pass" | "reject",
): Promise<void> {
  return inDataset(dataset, async (key) => {
    const snapshot: QcDatasetSnapshot = (await readMockStorage(key, isSnapshot)) ?? { clips: {} };
    snapshot.clips[clipId] = structuredClone(comments);
    if (decision) snapshot.progress = { ...snapshot.progress, [clipId]: { ...snapshot.progress?.[clipId], reviewDecision: decision } };
    await writeMockStorage(key, snapshot);
  });
}

/** 清空所有样本当前批注，保留两轮内置历史并阻止再次生成当前批注。 */
export function clearPointCloudQcMock(
  dataset: string,
  clipIds: string[],
): Promise<() => Promise<void>> {
  return inDataset(dataset, async (key) => {
    const snapshot: QcDatasetSnapshot = (await readMockStorage(
      key,
      isSnapshot,
    )) ?? { clips: {} };
    const original = structuredClone(snapshot);
    clipIds.forEach((clipId) => {
      // 未打开的样本也保留固定历史；不依赖仍然存在标注对象。
      if (!Object.prototype.hasOwnProperty.call(snapshot.histories ?? {}, clipId)) {
        snapshot.histories = {
          ...snapshot.histories,
          [clipId]: createPointCloudQcHistory(clipId),
        };
      }
      snapshot.clips[clipId] = [];
      if (snapshot.progress) delete snapshot.progress[clipId];
    });
    await writeMockStorage(key, snapshot);
    // 兼容旧标注存储失败时由调用方回滚，避免仅清空批注。
    return () => inDataset(dataset, () => writeMockStorage(key, original));
  });
}
