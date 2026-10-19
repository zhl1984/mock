import { parseAnnotationConfig } from "../annotationConfig";
import { createClip, validBox } from "../domain/clips";
import { boundaryTicks, frameAtSeconds } from "../domain/frames";
import type {
  AnnotationEpisode,
  TaskSnapshot,
  BoundingBox,
} from "../domain/model";

interface LegacyClip {
  id: string;
  label: string;
  start: number;
  end: number;
  reasoning: string;
  target?: {
    className: string;
    name: string;
    keyframe: number;
    bbox: BoundingBox;
  };
}
export interface LegacyDocument {
  schemaVersion: 1;
  task: { name: string; description: string };
  episode: { id: string; taskId?: string };
  config: ReturnType<typeof parseAnnotationConfig>;
  clips: LegacyClip[];
}
/** 老文件先完整校验；不使用 fps、status 或旧关键帧冒充真实源帧。 */
export function parseLegacyDocument(value: unknown): LegacyDocument {
  const input = object(value);
  if (input.schemaVersion !== 1) throw new Error("Unsupported legacy version");
  const task = object(input.task),
    episode = object(input.episode);
  if (!Array.isArray(input.clips))
    throw new Error("Legacy clips must be an array");
  const clips = input.clips.map((raw): LegacyClip => {
    const clip = object(raw);
    const start = number(clip.start),
      end = number(clip.end);
    if (start < 0 || end <= start) throw new Error("Invalid legacy range");
    const result: LegacyClip = {
      id: text(clip.id),
      label: text(clip.label),
      reasoning: text(clip.reasoning),
      start,
      end,
    };
    if (clip.target !== undefined && clip.target !== null) {
      const target = object(clip.target);
      const box = target.bbox;
      if (
        !Array.isArray(box) ||
        box.length !== 4 ||
        !box.every((item) => typeof item === "number") ||
        !validBox(box as BoundingBox)
      )
        throw new Error("Invalid legacy box");
      result.target = {
        className: text(target.className),
        name: text(target.name),
        keyframe: number(target.keyframe),
        bbox: box as BoundingBox,
      };
    }
    return result;
  });
  if (new Set(clips.map((clip) => clip.id)).size !== clips.length)
    throw new Error("Duplicate legacy clip IDs");
  return {
    schemaVersion: 1,
    task: { name: text(task.name), description: text(task.description) },
    episode: {
      id: text(episode.id),
      taskId: typeof episode.taskId === "string" ? episode.taskId : undefined,
    },
    config: parseAnnotationConfig(input.config),
    clips,
  };
}
/**
 * 用户明确选择原视频并同意复核后转换为独立任务。
 * 旧秒数只用于建议范围；真实边界来自已解析源视频，所有片段待确认。
 * 旧框和关键帧不可证明对应哪一源帧，因此保留目标文字并要求重新框选。
 * 原 JSON 不被修改，来源 ID 随新 Episode 留存。
 */
export function migrateLegacyDocument(
  legacy: LegacyDocument,
  source: AnnotationEpisode,
  makeId: () => string = () => crypto.randomUUID(),
): TaskSnapshot {
  const taskId = makeId(),
    episodeId = makeId();
  const table = source.media.frameTable;
  const duration = boundaryTicks(table, table.frames.length) / table.timescale;
  const episode: AnnotationEpisode = {
    ...structuredClone(source),
    id: episodeId,
    taskId,
    source: {
      taskId: legacy.episode.taskId || legacy.episode.id,
      episodeId: legacy.episode.id,
      schemaVersion: 1,
    },
    clips: legacy.clips.map((old) => {
      if (old.start >= duration || old.end > duration + 0.000001)
        throw new Error("Legacy range exceeds selected source video");
      const start = frameAtSeconds(table, old.start);
      const atEnd = frameAtSeconds(table, old.end);
      const end =
        old.end >= duration
          ? table.frames.length
          : Math.max(
              start + 1,
              table.frames[atEnd]!.ptsTicks / table.timescale >= old.end
                ? atEnd
                : atEnd + 1,
            );
      return {
        ...createClip(start, end, table, makeId()),
        actionValue: old.label,
        reasoning: old.reasoning,
        targetMode: old.target
          ? ("objects" as const)
          : ("unspecified" as const),
        targets: old.target
          ? [
              {
                id: makeId(),
                classValue: old.target.className,
                name: old.target.name,
                bbox: null,
              },
            ]
          : [],
      };
    }),
  };
  return {
    task: {
      id: taskId,
      name: legacy.task.name,
      description: legacy.task.description,
      config: structuredClone(legacy.config),
      configRevision: 0,
      episodeIds: [episodeId],
      revision: 0,
    },
    episodes: [episode],
  };
}
/** 结构校验避免把数组、null 或未知值当作旧实体。 */
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid legacy object");
  return value as Record<string, unknown>;
}
/** 草稿允许空业务文字，但不能把对象隐式转字符串。 */
function text(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid legacy text");
  return value;
}
/** 旧秒数必须有限，不信任 NaN 或数字字符串。 */
function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new Error("Invalid legacy time");
  return value;
}
