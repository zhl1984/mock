/** 业务对象与绘图身份分开；临时绘图 ID 不作为保存接口主键。 */
export interface Drawing {
  id: string;
  drawing: StoredObject;
}
export interface StoredObject {
  [key: string]: unknown;
  id?: number | string;
  name: string | null;
  labelId: number | null;
  labelAttributes: Record<string, unknown> | null;
  trackId?: string | null;
  source?: string;
  reviewAction?: string | null;
  originObjectId?: number | string | null;
  classAttributes: Record<string, unknown> | null;
}
/** 非标签元信息保留完整 JSON；关联复制与标签切换不能覆盖本对象时间。 */
export interface ObjectMeta extends Record<string, unknown> {
  time?: number;
  frameId?: number;
  /** Actual frame sequence, separate from database identity. */
  frameIndex?: number;
}
/** 卡片表单只维护业务值；annotations 保存场景绘图及其唯一归属。 */
export interface ObjectRecord {
  key: string;
  name: string;
  labelId: number | null;
  trackId: string | null;
  /** undefined 为旧轨迹数据，null 为明确根，其余为根对象身份。 */
  relationRootId?: string | null;
  values: Record<string, unknown>;
  meta: ObjectMeta;
  annotations: Drawing[];
}
/** 保存身份与历史来源独立于实时场景快照，供人工/模型差异收集使用。 */
export interface BaselineObject {
  key: string;
  frameId: number;
  original: StoredObject;
}
export interface SegmentRange {
  start: number;
  end: number;
}
/** One edited annotation per update message. */
export interface DisplayUpdate {
  annotationId: string;
  action: "update";
  annotation: StoredObject | { trackId: string | null };
}
