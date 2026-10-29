/** 原始采集元数据原样保留，避免丢失标定、位姿或传感器 token。 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
export interface VlaBox {
  camera: number;
  time: number;
  x: number;
  y: number;
  w: number;
  h: number;
  source?: string;
  sourceAnnotationToken?: string;
}
export interface VlaObject {
  id: string;
  name: string;
  labelId: string;
  attributes: Record<string, string | number | boolean>;
  frames: VlaBox[];
  sourceAnnotationToken?: string;
  instanceToken?: string;
}
export interface VlaQuestion {
  id: string;
  kind: string;
  time: number;
  question: string;
  answer: string;
  dependsOn: string[];
}
export interface VlaSegment {
  id: string;
  start: number;
  end: number;
  cutoff: number;
  title: string;
  confirmed: boolean;
  objects: string[];
  evidence: { id: string; camera: number; time: number; object?: string }[];
  values: Record<string, string>;
  qa: VlaQuestion[];
  checks: { grounded: boolean; noFuture: boolean; source: boolean };
  review: string;
}
export interface VlaCamera {
  channel: string;
  path: string;
  token: string;
  timestampUs: number;
  originalPath: string;
  width: number;
  height: number;
  calibration: Record<string, JsonValue>;
  egoPose: Record<string, JsonValue>;
}
export interface VlaFrame {
  sampleToken: string;
  timestampUs: number;
  offsetMs: number;
  cameras: VlaCamera[];
  lidar: {
    path: string;
    token: string;
    timestampUs: number;
    originalPath: string;
    pointCount: number;
    coordinateFrame: string;
    calibration: Record<string, JsonValue>;
    egoPose: Record<string, JsonValue>;
  };
}
export interface VlaSample {
  itemId: string;
  episodeId: string;
  name: string;
  submitted: boolean;
  durationMs: number;
  source: {
    dataset: string;
    sceneName: string;
    sceneToken: string;
    description: string;
    annotationSource: string;
    reference: string;
    mediaSource: string;
    notice: string;
  };
  context: Record<string, string>;
  media: { frames: VlaFrame[] };
  segments: VlaSegment[];
  objects: VlaObject[];
}
export interface VlaTask {
  schemaVersion: number;
  samples: VlaSample[];
}
export interface VlaIssue {
  segment?: string;
  field: string;
  step: string;
  level: string;
  message: string;
}
