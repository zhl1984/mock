import type { AnnotationConfig } from "../annotationConfig";

// V2 只存标注及真实帧描述，不含 File、对象 URL 或解码资源。
// 时间单位由 timescale 解释，帧编号为呈现顺序而非解码顺序。
export type BoundingBox = [number, number, number, number];
export interface SourceFrame {
  ptsTicks: number;
  durationTicks: number;
}
/** 该表只接收媒体适配器已经规范化到零起点的连续呈现区间。 */
export interface FrameTable {
  timescale: number;
  frames: SourceFrame[];
}
export interface FrameReference {
  index: number;
  ptsTicks: number;
}
export interface TargetAnnotation {
  id: string;
  classValue: string;
  name: string;
  bbox: BoundingBox | null;
}
/** 结束端不包含；关键帧独立于目标，显式无目标也可以拥有关键帧。 */
export interface ClipAnnotation {
  id: string;
  startFrame: number;
  endFrameExclusive: number;
  keyframe: FrameReference | null;
  actionValue: string;
  reasoning: string;
  targetMode: "unspecified" | "objects" | "none";
  targets: TargetAnnotation[];
  // 编辑内容和用户确认分开；自动保存不会改变确认版本。
  editRevision: number;
  confirmedRevision: number | null;
}
export interface MediaDescriptor {
  fileName: string;
  size: number;
  lastModified: number;
  fingerprintAlgorithm: "chunked-sha256-v1";
  fingerprint: string;
  width: number;
  height: number;
  codec: string;
  // 索引来自原视频样本，重新关联时必须复核，不能只信任 JSON。
  frameTable: FrameTable;
}
export interface AnnotationEpisode {
  id: string;
  taskId: string;
  name: string;
  media: MediaDescriptor;
  clips: ClipAnnotation[];
  // 尚未创建动作的拆分边界，旧文档省略时视为空。
  splitFrames?: number[];
  source?: { taskId: string; episodeId: string; schemaVersion: 1 | 2 };
}
/** 同任务共享配置，Episode 顺序按导入顺序维护。 */
export interface AnnotationTask {
  id: string;
  name: string;
  description: string;
  config: AnnotationConfig;
  configRevision: number;
  episodeIds: string[];
  // 持久化 revision 单调增加，不随标注撤销而倒退。
  revision: number;
}
/** 存储事务与导出使用普通数据副本，不接收 Vue Proxy。 */
export interface TaskSnapshot {
  task: AnnotationTask;
  episodes: AnnotationEpisode[];
}
