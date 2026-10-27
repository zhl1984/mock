import type { DynamicFormField } from "@/dynamic-form/types";
import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
} from "../../type";

/** 面板会话上下文；revision 由宿主在整个样本会话内单调递增。 */
export interface RoadContext {
  taskId: string;
  itemId: string;
  frameId: string;
  revision: number;
}

/** 道路标签的表单配置，几何及工具配置不进入公共模板。 */
export interface RoadLabel extends ScenarioLabelPanelLabel {
  schema: DynamicFormField[];
}

/** 宿主提供的当前帧 UI 快照，不是标注保存 DTO。 */
export interface RoadPropertyPanel {
  title: string;
  source: string;
  annotator: string;
  createdAt: string;
  trackId: string;
  showTrackId: boolean;
  showClose: boolean;
  canQualityComment: boolean;
}

/** 结果来源与质量筛选的展示快照；筛选状态由宿主数据层执行。 */
export interface RoadResultFilters {
  sourceCategory: "all" | "human" | "ai";
  confidence: "all" | "high" | "medium" | "low";
  occlusion: "all" | "yes" | "no";
  annotator: string;
  annotators: { value: string; label: string }[];
}

/** 宿主只提供原始来源和未过滤帧对象，road 负责筛选业务规则。 */
export interface RoadResultFilterData {
  sources: { sourceId: string; sourceType: string }[];
  sourceFilters: string[];
  filterAll: string;
  withoutTaskId: string;
  activeSourceData: string;
  qualityFilters: { confidence: string; occlusion: string; annotator: string };
  objects: Record<string, unknown>[];
  disabled: boolean;
}

/** road 解析后的条件，宿主只应用到运行时并刷新画布。 */
export interface RoadResolvedFilters {
  sourceFilters: string[];
  qualityFilters: { confidence: string; occlusion: string; annotator: string };
  activeSourceData: string;
}

export interface RoadClassification {
  id: string;
  attrs: DynamicFormField[];
}

/** 可选完整属性面板信息兼容原有单独表单调试快照。 */
export interface RoadSnapshot {
  context: RoadContext;
  labels: RoadLabel[];
  objects: ScenarioLabelPanelObject[];
  labelId: number | null;
  objectId: string | number | null;
  annotationId: string | number | null;
  readOnly: boolean;
  dirty: boolean;
  propertyPanel?: RoadPropertyPanel;
  resultFilterData?: RoadResultFilterData;
  classifications?: RoadClassification[];
  classificationDisabled?: boolean;
  hasClassifications?: boolean;
}

/** UI 仅发出意图，宿主执行后用全量快照确认结果。 */
export type RoadAction =
  | {
      type: "update-classification";
      classificationId: string;
      fieldId: string;
      value: unknown;
    }
  | { type: "close-properties"; objectId: string | number }
  | { type: "copy-track-id"; objectId: string | number }
  | { type: "open-quality-comment"; objectId: string | number }
  | { type: "update-track-id"; objectId: string | number; trackId: string }
  | { type: "select-label"; labelId: number }
  | { type: "select-object"; objectId: string | number | null }
  | { type: "label-visibility"; labelId: number; visible: boolean }
  | { type: "object-visibility"; objectId: string | number; visible: boolean }
  | { type: "rename-object"; objectId: string | number; name: string }
  | { type: "delete-object"; objectId: string | number }
  | { type: "delete-label-objects"; labelId: number }
  | {
      type: "select-annotation";
      objectId: string | number;
      annotationId: string | number;
    }
  | {
      type: "delete-annotation";
      objectId: string | number;
      annotationId: string | number;
    }
  | {
      type: "update-values";
      objectId: string | number;
      values: Record<string, unknown>;
    }
  | {
      type: "update-result-filters";
      filters: RoadResolvedFilters;
    };

export interface RoadIntent {
  context: RoadContext;
  action: RoadAction;
}

/** 模拟宿主与持久层的开发接口，不实现真实几何或服务端 ID 分配。 */
export interface RoadMockHost {
  frames: { id: string; name: string }[];
  snapshot: () => RoadSnapshot;
  dispatch: (intent: RoadIntent) => RoadSnapshot;
  switchFrame: (frameId: string) => RoadSnapshot;
  save: (fail?: boolean) => Promise<RoadSnapshot>;
  reload: () => RoadSnapshot;
  validate: () => {
    snapshot: RoadSnapshot;
    errors: { field?: string; message: string }[];
  };
}
