import type {
  ActionActor,
  ActionQualityStatus,
  ActionSegment,
  AttributeValue,
  AttributeValues,
  BoundingBox,
  EmbodiedCameraRole,
  EmbodiedEpisode,
  TargetObject,
  WorkbenchContext,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./types";
import { loadEmbodiedTemplate, OPEN_EFFECTOR_LABEL_ID } from "./template";
import { getEmbodiedTask, loadEmbodiedEpisode } from "./index";

const EMBODIED_ANNOTATION_TASK_IDS = [
  "project-task-1",
  "project-task-3",
  "project-task-5",
] as const;

export interface StandardProjectEmbodiedExport {
  schema_version: "1.0.0";
  format: "embodied-annotation-project-standard-v1";
  exported_at: string;
  project: {
    project_code: string;
    project_name: string;
    task_count: number;
    episode_count: number;
  };
  tasks: Array<{
    task_id: string;
    task_name: string;
    episodes: StandardEmbodiedExport[];
  }>;
}

export type StandardActor =
  | "left_hand"
  | "right_hand"
  | "both_hands"
  | "robotic_arm"
  | "unknown";

export type StandardTaskOutcome = "completed" | "incomplete" | "unknown";

export interface StandardStreamInfo {
  camera_id: string;
  role: EmbodiedCameraRole;
  label: string;
  uri: string;
  width: number;
  height: number;
}

export interface StandardGripperPoint {
  time_ms: number;
  time_sec: number;
  frame_index: number;
  left: number;
  right: number;
}

export interface StandardActionSegment {
  segment_id: string;
  code: string;
  start_ms: number;
  end_ms: number;
  start_sec: number;
  end_sec: number;
  start_frame: number;
  end_frame: number;
  verb: string;
  narration: string;
  actor: StandardActor;
  quality_status: ActionQualityStatus;
  fail_reason?: string;
  source: "manual" | "ai";
  confirmed: boolean;
  target_track_ids: string[];
  attributes?: Record<string, unknown>;
}

export interface StandardTrackKeyframe {
  frame_index: number;
  time_ms: number;
  time_sec: number;
  visible: boolean;
  bbox_norm_xywh: [number, number, number, number];
  bbox_norm_xyxy: [number, number, number, number];
  bbox_px_xywh?: [number, number, number, number];
}

export interface StandardObjectTrack {
  track_id: string;
  role: string;
  category_export_name: string;
  name: string;
  camera_id: string;
  attributes?: Record<string, unknown>;
  keyframes: StandardTrackKeyframe[];
}

/** 通用标准具身标注导出契约（移除 UI/历史冗余字段，统一 snake_case 与双坐标系）。 */
export interface StandardEmbodiedExport {
  schema_version: "1.0.0";
  format: "embodied-annotation-standard-v1";
  exported_at: string;
  episode: {
    episode_id: string;
    project_id?: string;
    task_id?: string;
    item_id?: string;
    mode: "open-vocabulary" | "sop";
    task_name: string;
    task_description: string;
    environment?: string;
    episode_rating?: "A" | "B" | "C";
    task_outcome?: StandardTaskOutcome;
    duration_ms: number;
    duration_sec: number;
    fps: number;
    frame_count: number;
    resolution: { width: number; height: number };
    annotator?: string;
    streams: StandardStreamInfo[];
    global_annotations?: Record<string, Record<string, unknown>>;
    telemetry?: {
      gripper_samples: StandardGripperPoint[];
    };
  };
  segments: StandardActionSegment[];
  tracks: StandardObjectTrack[];
}

const ACTOR_MAP: Record<ActionActor, StandardActor> = {
  左手: "left_hand",
  右手: "right_hand",
  双手: "both_hands",
  机械臂: "robotic_arm",
  未知: "unknown",
};

const OUTCOME_MAP: Record<
  NonNullable<EmbodiedEpisode["taskOutcome"]>,
  StandardTaskOutcome
> = {
  已完成: "completed",
  未完成: "incomplete",
  无法判断: "unknown",
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/** 从毫秒位置对齐源视频有效帧号，越界帧索引收束在 [0, frameCount - 1]。 */
function toFrameIndex(ms: number, durationMs: number, fps: number): number {
  const safeFps = Math.max(1, fps || 30);
  const frameCount = Math.max(
    1,
    Math.ceil((Math.max(0, durationMs) * safeFps) / 1000),
  );
  const clampedMs = Math.max(0, Math.min(Math.max(0, durationMs), ms));
  return Math.min(
    frameCount - 1,
    Math.max(0, Math.round((clampedMs * safeFps) / 1000)),
  );
}

/** 从 video 元数据或 "640×480" 分辨率文本解析宽高，用于导出绝对像素框。 */
function parseResolution(episode: EmbodiedEpisode): {
  width: number;
  height: number;
} {
  if (episode.video?.width && episode.video?.height) {
    return { width: episode.video.width, height: episode.video.height };
  }
  const matched = episode.resolution?.match(/(\d+)\s*[×xX*]\s*(\d+)/);
  if (matched) {
    return { width: Number(matched[1]), height: Number(matched[2]) };
  }
  return { width: 0, height: 0 };
}

/** 清理自定义键值属性，忽略空属性名与空值，保证标准导出只包含有效补充字段。 */
function exportCustomAttributes(
  values: Record<string, string> | undefined,
): Record<string, unknown> | undefined {
  if (!values) return undefined;
  const result: Record<string, unknown> = {};
  for (const [rawKey, rawValue] of Object.entries(values)) {
    const key = rawKey.trim();
    const val = typeof rawValue === "string" ? rawValue.trim() : "";
    if (!key || !val) continue;
    result[key] = val;
  }
  return Object.keys(result).length ? result : undefined;
}

/** 合并模板导出属性与用户自定义扩展属性。 */
function mergeExportAttributes(
  templateAttrs: Record<string, unknown> | undefined,
  customAttrs: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!templateAttrs && !customAttrs) return undefined;
  return { ...templateAttrs, ...customAttrs };
}

/** 按模板属性定义转换字段名与枚举选项导出名，兼容 SOP 与开放模式。 */
function exportAttributes(
  values: AttributeValues | undefined,
  label: WorkbenchLabel | undefined,
): Record<string, unknown> | undefined {
  if (!values) return undefined;
  const result: Record<string, unknown> = {};
  for (const [attrId, rawValue] of Object.entries(values)) {
    if (rawValue === undefined || rawValue === null) continue;
    const schema = label?.attributes.find((item) => item.id === attrId);
    const key = schema?.exportName || attrId;
    result[key] = exportAttributeOptionValue(rawValue, schema);
  }
  return Object.keys(result).length ? result : undefined;
}

function exportAttributeOptionValue(
  value: AttributeValue,
  schema: WorkbenchLabel["attributes"][number] | undefined,
): unknown {
  if (!schema || schema.type !== "enum") return value;
  const mapCode = (item: string) =>
    schema.children.find((opt) => opt.value === item)?.exportName || item;
  if (typeof value === "string") return mapCode(value);
  if (Array.isArray(value)) return value.map((item) => mapCode(String(item)));
  return value;
}

/** 将百分比框 [0..100] 换算为标准 [0, 1] 归一化双格式及可选像素坐标。 */
function convertBox(
  box: BoundingBox,
  resolution: { width: number; height: number },
): Pick<
  StandardTrackKeyframe,
  "bbox_norm_xywh" | "bbox_norm_xyxy" | "bbox_px_xywh"
> {
  const nx = round4(clamp01(box.x / 100));
  const ny = round4(clamp01(box.y / 100));
  const nw = round4(clamp01(box.width / 100));
  const nh = round4(clamp01(box.height / 100));
  const nx2 = round4(clamp01(nx + nw));
  const ny2 = round4(clamp01(ny + nh));
  const base = {
    bbox_norm_xywh: [nx, ny, nw, nh] as [number, number, number, number],
    bbox_norm_xyxy: [nx, ny, nx2, ny2] as [number, number, number, number],
  };
  if (resolution.width > 0 && resolution.height > 0) {
    return {
      ...base,
      bbox_px_xywh: [
        Math.round(nx * resolution.width),
        Math.round(ny * resolution.height),
        Math.round(nw * resolution.width),
        Math.round(nh * resolution.height),
      ],
    };
  }
  return base;
}

/** 构造标准化媒体流列表，过滤视角裁剪等 UI 专属属性。 */
function buildStreams(
  episode: EmbodiedEpisode,
  resolution: { width: number; height: number },
): StandardStreamInfo[] {
  if (episode.cameras?.length) {
    return episode.cameras.map((cam) => ({
      camera_id: cam.id,
      role: cam.role,
      label: cam.label,
      uri: cam.url,
      width: resolution.width,
      height: resolution.height,
    }));
  }
  if (!episode.video?.url) return [];
  return [
    {
      camera_id: "CAM_HEAD",
      role: "head",
      label: episode.source || "RGB Camera",
      uri: episode.video.url,
      width: resolution.width,
      height: resolution.height,
    },
  ];
}

function buildSegments(
  episode: EmbodiedEpisode,
  template: WorkbenchTemplate | null,
  trackById: Map<string, TargetObject>,
): StandardActionSegment[] {
  const fps = Math.max(1, episode.fps || 30);
  return episode.actions.map((action: ActionSegment) => {
    const labelSchema = template?.labels.find(
      (item) => item.id === action.labelId,
    );
    const qualityStatus: ActionQualityStatus =
      action.qualityStatus ?? (action.status === "已跳过" ? "skip" : "valid");
    const trackIds = [
      ...new Set(
        action.targetIds
          .map((id) => trackById.get(id)?.trackId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const attrs = mergeExportAttributes(
      exportAttributes(action.attributes, labelSchema),
      exportCustomAttributes(action.customAttributes),
    );
    const segment: StandardActionSegment = {
      segment_id: action.id,
      code: action.code,
      start_ms: Math.round(action.startMs),
      end_ms: Math.round(action.endMs),
      start_sec: round3(action.startMs / 1000),
      end_sec: round3(action.endMs / 1000),
      start_frame: toFrameIndex(action.startMs, episode.durationMs, fps),
      end_frame: toFrameIndex(action.endMs, episode.durationMs, fps),
      verb: (
        action.verb ||
        action.label ||
        labelSchema?.exportName ||
        ""
      ).trim(),
      narration: (action.narration || action.description || "").trim(),
      actor: ACTOR_MAP[action.actor] ?? "unknown",
      quality_status: qualityStatus,
      ...(qualityStatus === "failed" && action.failReason?.trim()
        ? { fail_reason: action.failReason.trim() }
        : {}),
      source: action.source ?? "manual",
      confirmed: action.status === "已完成" || action.status === "已保存",
      target_track_ids: trackIds,
      ...(attrs ? { attributes: attrs } : {}),
    };
    return segment;
  });
}

function buildTracks(
  episode: EmbodiedEpisode,
  template: WorkbenchTemplate | null,
  resolution: { width: number; height: number },
): StandardObjectTrack[] {
  const defaultCameraId = episode.cameras?.[0]?.id || "CAM_HEAD";
  return episode.targets.map((target) => {
    const labelSchema = template?.labels.find(
      (item) => item.id === target.labelId,
    );
    const fallbackCategory =
      target.labelId === OPEN_EFFECTOR_LABEL_ID
        ? "effector"
        : target.roleKind === "effector"
          ? "effector"
          : "interactive_object";
    const categoryExportName = labelSchema?.exportName || fallbackCategory;
    const attrs = mergeExportAttributes(
      exportAttributes(target.attributes, labelSchema),
      exportCustomAttributes(target.customAttributes),
    );
    return {
      track_id: target.trackId || target.id,
      role: target.roleKind ?? categoryExportName,
      category_export_name: categoryExportName,
      name: target.name.trim(),
      camera_id: target.cameraId || defaultCameraId,
      ...(attrs ? { attributes: attrs } : {}),
      keyframes: [...target.keyframes]
        .sort((a, b) => a.timeMs - b.timeMs)
        .map((frame) => ({
          frame_index: frame.frame,
          time_ms: Math.round(frame.timeMs),
          time_sec: round3(frame.timeMs / 1000),
          visible: frame.visible,
          ...convertBox(frame.box, resolution),
        })),
    };
  });
}

/**
 * 将工作台内部快照转换为通用标准具身标注 JSON。
 * 移除界面展示状态与历史兼容冗余字段，输出标准化时间、帧边界、归一化/像素框与模板导出名。
 */
export function buildStandardEmbodiedExport(
  episode: EmbodiedEpisode,
  template: WorkbenchTemplate | null,
  context?: Partial<WorkbenchContext>,
): StandardEmbodiedExport {
  const fps = Math.max(1, episode.fps || 30);
  const frameCount = Math.max(
    1,
    Math.ceil((Math.max(0, episode.durationMs) * fps) / 1000),
  );
  const resolution = parseResolution(episode);
  const trackById = new Map(
    episode.targets.map((target) => [target.id, target]),
  );

  // 全局属性仅导出存在实际填答的条目，并优先使用模板配置的 exportName。
  const globalAnnotations: Record<string, Record<string, unknown>> = {};
  for (const [labelId, values] of Object.entries(
    episode.globalAttributes ?? {},
  )) {
    const schema = template?.globalLabels.find((item) => item.id === labelId);
    const key = schema?.exportName || labelId;
    const exported = exportAttributes(values, schema);
    if (exported) globalAnnotations[key] = exported;
  }
  const customGlobal = exportCustomAttributes(episode.customAttributes);
  if (customGlobal) {
    globalAnnotations.custom_attributes = customGlobal;
  }

  return {
    schema_version: "1.0.0",
    format: "embodied-annotation-standard-v1",
    exported_at: new Date().toISOString(),
    episode: {
      episode_id: episode.id,
      ...(context?.projectId ? { project_id: context.projectId } : {}),
      ...(context?.taskId ? { task_id: context.taskId } : {}),
      ...(context?.itemId ? { item_id: context.itemId } : {}),
      mode:
        episode.embodiedMode === "open-vocabulary" ? "open-vocabulary" : "sop",
      task_name: episode.taskName,
      task_description: episode.taskDescription,
      ...(episode.environment ? { environment: episode.environment } : {}),
      ...(episode.episodeRating
        ? { episode_rating: episode.episodeRating }
        : {}),
      ...(episode.taskOutcome
        ? { task_outcome: OUTCOME_MAP[episode.taskOutcome] }
        : {}),
      duration_ms: Math.round(episode.durationMs),
      duration_sec: round3(episode.durationMs / 1000),
      fps,
      frame_count: frameCount,
      resolution,
      ...(episode.annotator ? { annotator: episode.annotator } : {}),
      streams: buildStreams(episode, resolution),
      ...(Object.keys(globalAnnotations).length
        ? { global_annotations: globalAnnotations }
        : {}),
      ...(episode.gripperSeries?.length
        ? {
            telemetry: {
              gripper_samples: episode.gripperSeries.map((point) => ({
                time_ms: Math.round(point.timeMs),
                time_sec: round3(point.timeMs / 1000),
                frame_index: toFrameIndex(
                  point.timeMs,
                  episode.durationMs,
                  fps,
                ),
                left: point.left,
                right: point.right,
              })),
            },
          }
        : {}),
    },
    segments: buildSegments(episode, template, trackById),
    tracks: buildTracks(episode, template, resolution),
  };
}

/** 在项目管理中下载生成的标注交付文件。 */
function triggerJsonDownload(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** 读取指定具身 Mock 项目下全部标注任务与样本快照，组装项目级标准导出数据。 */
export async function buildProjectStandardExport(
  projectCode: string,
  projectName: string,
): Promise<StandardProjectEmbodiedExport> {
  const tasks: StandardProjectEmbodiedExport["tasks"] = [];
  let episodeCount = 0;

  for (const taskId of EMBODIED_ANNOTATION_TASK_IDS) {
    const task = await getEmbodiedTask(projectCode, taskId);
    if (!task) continue;
    const episodes: StandardEmbodiedExport[] = [];
    for (const itemId of task.sampleIds) {
      const ctx = { projectId: projectCode, taskId, itemId };
      const [snapshot, template] = await Promise.all([
        loadEmbodiedEpisode(ctx),
        loadEmbodiedTemplate(ctx),
      ]);
      episodes.push(
        buildStandardEmbodiedExport(snapshot.episode, template, ctx),
      );
    }
    episodeCount += episodes.length;
    tasks.push({
      task_id: taskId,
      task_name: task.taskName,
      episodes,
    });
  }

  return {
    schema_version: "1.0.0",
    format: "embodied-annotation-project-standard-v1",
    exported_at: new Date().toISOString(),
    project: {
      project_code: projectCode,
      project_name: projectName,
      task_count: tasks.length,
      episode_count: episodeCount,
    },
    tasks,
  };
}

/** 触发浏览器下载指定具身 Mock 项目的完整标准标注 JSON 文件。 */
export async function downloadProjectStandardExport(
  projectCode: string,
  projectName: string,
): Promise<StandardProjectEmbodiedExport> {
  const payload = await buildProjectStandardExport(projectCode, projectName);
  triggerJsonDownload(`${projectCode}.annotations.standard.json`, payload);
  return payload;
}
