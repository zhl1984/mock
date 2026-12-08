import {
  createInitialImageAnnotationComments,
  createInitialImageAnnotationResults,
} from "@/views/image-annotation-workbench/mock-data";
import type {
  AnnotationSequence,
  ImageAnnotationComment,
  ImageAnnotationResult,
  ImageAnnotationReview,
} from "@/views/image-annotation-workbench/types";
import {
  createDefaultEnvironmentAttributes,
  createDefaultRoadAttributes,
  environmentAttributeKeys,
  environmentAttributeOptions,
  helmetOptions,
  maskOptions,
  occlusionOptions,
  openDoorOptions,
  roadAttributeKeys,
  roadAttributeOptions,
} from "@/views/image-annotation-workbench/annotationAttributes";
import utils from "@/utils";
import { isMaskData } from "@/views/image-annotation-workbench/mask";
import { isGuideHandleScales } from "@/views/image-annotation-workbench/guideLine";
import { readMockStorage, writeMockStorage } from "./mock-storage";

// 本工作台按用户要求自动暂存到浏览器；版本前缀避免迁移旧 mock 记录。
const draftStoragePrefix = "image-annotation-draft:v1:";
const positionStorageKey = "image-annotation-position:v1";
const sessionSnapshots = new Map<string, ImageAnnotationSnapshot>();

/** 刷新后返回上次查看的样本和帧，避免已保留的标注因定位变化而不可见。 */
export interface ImageAnnotationPosition {
  sampleId: string;
  frame: number;
}

/** 定位偏好损坏时回到默认位置，不阻断有效标注快照的读取。 */
export function readImageAnnotationPosition():
  | ImageAnnotationPosition
  | undefined {
  try {
    const position: unknown = JSON.parse(
      localStorage.getItem(positionStorageKey) ?? "null",
    );
    if (
      isRecord(position) &&
      typeof position.sampleId === "string" &&
      typeof position.frame === "number" &&
      Number.isInteger(position.frame) &&
      position.frame >= 1 &&
      position.frame <= 16
    )
      return { sampleId: position.sampleId, frame: position.frame };
  } catch {
    // 仅丢弃无法读取的定位偏好，标注内容仍通过严格校验独立恢复。
    return undefined;
  }
  return undefined;
}

/** 仅更新查看位置，切帧不改变标注提交状态。 */
export function saveImageAnnotationPosition(
  position: ImageAnnotationPosition,
): void {
  localStorage.setItem(positionStorageKey, JSON.stringify(position));
}

/** 每个样本独立保存结果、批注、标注提交状态和最近质检结论。 */
export interface ImageAnnotationSnapshot {
  sequence?: AnnotationSequence;
  results: ImageAnnotationResult[];
  comments: ImageAnnotationComment[];
  activeReview?: ImageAnnotationReview;
  status: "draft" | "saved" | "submitted";
  review?: {
    decision: "pass" | "reject";
    reason: string;
    type: ImageAnnotationComment["type"];
  };
}

/** 收窄未知缓存，后续字段检查不依赖类型断言。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isChoiceAttributes(value: unknown): boolean {
  return (
    isRecord(value) &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (option) =>
        typeof option === "string" ||
        (Array.isArray(option) &&
          option.every((item) => typeof item === "string")),
    )
  );
}

function isSubLineList(value: unknown, points: unknown): boolean {
  if (!Array.isArray(value) || value.length < 2 || !Array.isArray(points))
    return false;
  let previous = 0;
  for (const segment of value) {
    if (
      !isRecord(segment) ||
      typeof segment.endIndex !== "number" ||
      !Number.isInteger(segment.endIndex) ||
      segment.endIndex <= previous ||
      segment.endIndex >= points.length ||
      !isChoiceAttributes(segment.choiceAttributes)
    )
      return false;
    previous = segment.endIndex;
  }
  return previous === points.length - 1;
}

/** 截取范围沿基线方向保存为两个不同的弧长比例。 */
function isLineRange(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (position) => typeof position === "number" && Number.isFinite(position),
    ) &&
    value[0] >= 0 &&
    value[0] < value[1] &&
    value[1] <= 1
  );
}

/** 自动更新需要两个不同的基线 ID 和有效图片比例。 */
function isCenterLineSource(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.boundaryIds) &&
    value.boundaryIds.length === 2 &&
    value.boundaryIds.every((id) => typeof id === "string" && id.length > 0) &&
    value.boundaryIds[0] !== value.boundaryIds[1] &&
    typeof value.imageAspectRatio === "number" &&
    Number.isFinite(value.imageAspectRatio) &&
    value.imageAspectRatio > 0
  );
}

/** 单边中心线保存独立的像素尺寸及偏移配置。 */
function isSingleCenterLineSource(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.boundaryId === "string" &&
    value.boundaryId.length > 0 &&
    [value.imageWidth, value.imageHeight].every(
      (size) => typeof size === "number" && Number.isFinite(size) && size > 0,
    ) &&
    (value.side === "left" || value.side === "right") &&
    typeof value.distance === "number" &&
    Number.isFinite(value.distance) &&
    value.distance >= 0
  );
}

/** 校验图形基础字段及可选坐标，避免损坏数据进入画布。 */
function isResult(value: unknown): value is ImageAnnotationResult {
  if (!isRecord(value)) return false;
  const point = (item: unknown): boolean =>
    isRecord(item) && typeof item.x === "number" && typeof item.y === "number";
  return (
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    ["order", "x", "y", "width", "height"].every(
      (key) => typeof value[key] === "number",
    ) &&
    typeof value.visible === "boolean" &&
    typeof value.isAiSuggestion === "boolean" &&
    roadAttributeKeys.every(
      (key) =>
        value[key] === undefined ||
        roadAttributeOptions[key].some((option) => option === value[key]),
    ) &&
    (value.laneCount === undefined ||
      (typeof value.laneCount === "number" &&
        Number.isSafeInteger(value.laneCount) &&
        value.laneCount >= 1)) &&
    environmentAttributeKeys.every(
      (key) =>
        value[key] === undefined ||
        environmentAttributeOptions[key].some(
          (option) => option === value[key],
        ),
    ) &&
    (value.occlusion === undefined ||
      occlusionOptions.includes(
        String(value.occlusion) as (typeof occlusionOptions)[number],
      )) &&
    (value.licensePlate === undefined ||
      typeof value.licensePlate === "string") &&
    (value.openDoors === undefined ||
      (Array.isArray(value.openDoors) &&
        value.openDoors.every(
          (item) =>
            typeof item === "string" &&
            openDoorOptions.includes(item as (typeof openDoorOptions)[number]),
        ))) &&
    (value.wearsMask === undefined ||
      maskOptions.includes(
        String(value.wearsMask) as (typeof maskOptions)[number],
      )) &&
    (value.wearsHelmet === undefined ||
      helmetOptions.includes(
        String(value.wearsHelmet) as (typeof helmetOptions)[number],
      )) &&
    ["labelName", "customText1", "customText2", "customRadio"].every(
      (key) => value[key] === undefined || typeof value[key] === "string",
    ) &&
    (value.choiceAttributes === undefined ||
      isChoiceAttributes(value.choiceAttributes)) &&
    (value.subLines === undefined ||
      (value.shape === "line" &&
        isSubLineList(value.subLines, value.points))) &&
    (value.centerLineSource === undefined ||
      (value.shape === "line" &&
        isRecord(value.centerLineSource) &&
        isCenterLineSource(value.centerLineSource) &&
        (value.centerLineSource.ranges === undefined ||
          (Array.isArray(value.centerLineSource.ranges) &&
            value.centerLineSource.ranges.length === 2 &&
            value.centerLineSource.ranges.every(isLineRange))))) &&
    (value.singleCenterLineSource === undefined ||
      (value.shape === "line" &&
        isRecord(value.singleCenterLineSource) &&
        isSingleCenterLineSource(value.singleCenterLineSource) &&
        (value.singleCenterLineSource.range === undefined ||
          isLineRange(value.singleCenterLineSource.range)))) &&
    (value.guideLineSource === undefined ||
      (value.shape === "line" &&
        Array.isArray(value.points) &&
        value.points.length === 4 &&
        isRecord(value.guideLineSource) &&
        isCenterLineSource(value.guideLineSource) &&
        (value.guideLineSource.handleScales === undefined ||
          isGuideHandleScales(value.guideLineSource.handleScales)))) &&
    (value.isGlobalTag === undefined ||
      typeof value.isGlobalTag === "boolean") &&
    (value.shape === undefined ||
      [
        "rectangle",
        "point",
        "skeleton",
        "line",
        "polygon",
        "mask",
        "cuboid",
      ].includes(String(value.shape))) &&
    (value.points === undefined ||
      (Array.isArray(value.points) && value.points.every(point))) &&
    (value.rotation === undefined ||
      (value.shape === "rectangle" && Number.isFinite(value.rotation))) &&
    (value.rectangleKeypoints === undefined ||
      (value.shape === "rectangle" &&
        Array.isArray(value.rectangleKeypoints) &&
        value.rectangleKeypoints.every(
          (item) =>
            isRecord(item) &&
            typeof item.x === "number" &&
            typeof item.y === "number" &&
            item.x >= 0 &&
            item.x <= 1 &&
            item.y >= 0 &&
            item.y <= 1,
        ))) &&
    // 可选字段兼容旧骨骼；拒绝损坏状态，避免保存后静默丢失点信息。
    (value.skeletonPointStates === undefined ||
      (isRecord(value.skeletonPointStates) &&
        Object.values(value.skeletonPointStates).every(
          (state) =>
            typeof state === "string" &&
            ["predicted", "occluded", "visible"].includes(state),
        ))) &&
    (value.mask === undefined || isMaskData(value.mask)) &&
    (value.shape !== "mask" || isMaskData(value.mask)) &&
    (value.depthOffset === undefined || point(value.depthOffset)) &&
    (value.customCheckboxes === undefined ||
      (Array.isArray(value.customCheckboxes) &&
        value.customCheckboxes.every((item) => typeof item === "string")))
  );
}

/** 审核批次必须有完整元数据，旧版无批次的批注仍由调用处兼容。 */
function isReview(value: unknown): value is ImageAnnotationReview {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt)) &&
    typeof value.reviewer === "string"
  );
}

/** 校验右侧批注及可选审核元数据，空列表属于有效保存结果。 */
function isComment(value: unknown): value is ImageAnnotationComment {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.order === "number" &&
    typeof value.labelName === "string" &&
    typeof value.reason === "string" &&
    (value.type === "must-fix" || value.type === "suggestion") &&
    (value.point === undefined ||
      (isRecord(value.point) &&
        typeof value.point.x === "number" &&
        Number.isFinite(value.point.x) &&
        typeof value.point.y === "number" &&
        Number.isFinite(value.point.y))) &&
    (value.review === undefined || isReview(value.review))
  );
}

/** 跨帧轨迹需完整校验，旧单帧文件仍能按原结果恢复。 */
function isSequence(value: unknown): value is AnnotationSequence {
  if (
    !isRecord(value) ||
    !Array.isArray(value.globals) ||
    !Array.isArray(value.tracks)
  )
    return false;
  return (
    value.globals.every(isResult) &&
    value.tracks.every((track: unknown) => {
      if (!isRecord(track) || typeof track.id !== "string") return false;
      return [track.keyframes, track.interpolated].every(
        (frames) =>
          isRecord(frames) &&
          Object.entries(frames).every(
            ([frame, result]) =>
              Number.isInteger(Number(frame)) &&
              Number(frame) > 0 &&
              isResult(result),
          ),
      );
    })
  );
}

/** 校验样本快照；损坏记录交由页面反馈，不回填默认样例。 */
function isSnapshot(value: unknown): value is ImageAnnotationSnapshot {
  if (!isRecord(value)) return false;
  const review = value.review;
  return (
    (value.sequence === undefined || isSequence(value.sequence)) &&
    Array.isArray(value.results) &&
    value.results.every(isResult) &&
    Array.isArray(value.comments) &&
    value.comments.every(isComment) &&
    (value.activeReview === undefined || isReview(value.activeReview)) &&
    (value.status === "draft" ||
      value.status === "saved" ||
      value.status === "submitted") &&
    (review === undefined ||
      (isRecord(review) &&
        (review.decision === "pass" || review.decision === "reject") &&
        typeof review.reason === "string" &&
        (review.type === "must-fix" || review.type === "suggestion")))
  );
}

/** 兼容旧天气和事件标签，保留稳定 ID、已有属性与所有标注几何。 */
function normalizeGlobalResult(
  result: ImageAnnotationResult,
): ImageAnnotationResult {
  if (!result.isGlobalTag) return result;
  if (result.id === "global-event")
    return {
      ...result,
      label: "道路",
      // 仅迁移旧默认名，保留用户显式清空或自定义的对象名称草稿。
      labelName:
        result.labelName === "事件" ? "道路" : (result.labelName ?? "道路"),
      ...createDefaultRoadAttributes(result),
    };
  if (result.id === "global-weather")
    return {
      ...result,
      label: "环境",
      labelName:
        result.labelName === "天气" ? "环境" : (result.labelName ?? "环境"),
      ...createDefaultEnvironmentAttributes(result),
    };
  return result;
}

/** 同时迁移当前结果及跨帧全局数据，避免 sequence 恢复时覆盖更名。 */
function normalizeGlobalSnapshot(
  snapshot: ImageAnnotationSnapshot,
): ImageAnnotationSnapshot {
  const copy = utils.cloneDeep(snapshot);
  const globals = [...copy.results, ...(copy.sequence?.globals ?? [])].filter(
    (result) => result.isGlobalTag,
  );
  const hasEnvironment = globals.some(
    (result) => result.id === "global-weather",
  );
  const hasRoad = globals.some((result) => result.id === "global-event");
  copy.results = copy.results.map(normalizeGlobalResult);
  if (copy.sequence)
    copy.sequence.globals = copy.sequence.globals.map(normalizeGlobalResult);
  // 旧全局批注以名称关联对象，更名时只更新关联名称，保留审核信息和正文。
  copy.comments = copy.comments.map((comment) => {
    if (hasEnvironment && comment.labelName === "天气")
      return { ...comment, labelName: "环境" };
    if (hasRoad && comment.labelName === "事件")
      return { ...comment, labelName: "道路" };
    return comment;
  });
  return copy;
}

/** 优先恢复浏览器暂存；所有来源均兼容旧全局标签及缺失属性。 */
export async function readImageAnnotationMock(
  sampleId: string,
): Promise<ImageAnnotationSnapshot> {
  const sessionSnapshot = sessionSnapshots.get(sampleId);
  if (sessionSnapshot) return normalizeGlobalSnapshot(sessionSnapshot);
  const storedDraft = localStorage.getItem(draftStoragePrefix + sampleId);
  if (storedDraft !== null) {
    const snapshot: unknown = JSON.parse(storedDraft);
    if (!isSnapshot(snapshot))
      throw new Error("Invalid image annotation draft");
    const restored = normalizeGlobalSnapshot(snapshot);
    sessionSnapshots.set(sampleId, utils.cloneDeep(restored));
    return restored;
  }
  const initialSnapshot = (await readMockStorage(
    `image-annotation-mock:${sampleId}`,
    isSnapshot,
  )) ?? {
    results: createInitialImageAnnotationResults(),
    comments: createInitialImageAnnotationComments(),
    status: "draft",
  };
  // 旧文件可能存有已删除的批注，演示初始状态始终恢复固定的两张审核卡片。
  const snapshot = normalizeGlobalSnapshot({
    ...initialSnapshot,
    comments: createInitialImageAnnotationComments(),
    activeReview: undefined,
  });
  sessionSnapshots.set(sampleId, utils.cloneDeep(snapshot));
  return snapshot;
}

/** 同步暂存完整快照，刷新前即完成写入；失败不覆盖内存中的上次成功数据。 */
export function saveImageAnnotationDraft(
  sampleId: string,
  snapshot: ImageAnnotationSnapshot,
): void {
  const copy = utils.cloneDeep(snapshot);
  localStorage.setItem(draftStoragePrefix + sampleId, JSON.stringify(copy));
  sessionSnapshots.set(sampleId, copy);
}

/** 显式保存与自动暂存共用存储，保留现有异步 API 接口。 */
export async function saveImageAnnotationMock(
  sampleId: string,
  snapshot: ImageAnnotationSnapshot,
): Promise<void> {
  saveImageAnnotationDraft(sampleId, snapshot);
}

/** 车道线标注按样本读取独立快照，新样本从空标注开始。 */
export async function readLaneLineAnnotationMock(
  sampleId: string,
): Promise<ImageAnnotationSnapshot> {
  return (
    (await readMockStorage(
      `lane-line-annotation-v1:${sampleId}`,
      isSnapshot,
    )) ?? { results: [], comments: [], status: "draft" }
  );
}

/** 显式保存车道线快照，沿用项目的本地文件和发布版会话存储。 */
export async function saveLaneLineAnnotationMock(
  sampleId: string,
  snapshot: ImageAnnotationSnapshot,
): Promise<void> {
  await writeMockStorage(`lane-line-annotation-v1:${sampleId}`, snapshot);
}
