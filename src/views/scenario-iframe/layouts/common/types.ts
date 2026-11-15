import type { DynamicFormField } from "@/dynamic-form/types";
import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
} from "../../type";

/** 宿主在样本会话内单调递增版本；帧身份与样本身份独立。 */
export interface ControlledPanelContext {
  taskId: string;
  itemId: string;
  frameId: string;
  revision: number;
}

/** 新接入方使用标准对象关系；旧 2D 的原始标注消息入口保持不变。 */
export interface ControlledPanelSnapshot {
  context: ControlledPanelContext;
  labels: (ScenarioLabelPanelLabel & { schema?: DynamicFormField[] })[];
  objects: ScenarioLabelPanelObject[];
  labelId: number | null;
  objectId: string | number | null;
  annotationId: string | number | null;
  readOnly: boolean;
  /** 宿主可提供标注名称；缺失时展示真实标识，不猜测业务名称。 */
  annotationNames?: Record<string, string>;
  /** 一个配置同时控制新增归属和标注子层级；缺省值由接入方确定。 */
  allowMultipleAnnotationsPerObject?: boolean;
}

/** 通用对象操作只表达意图，运行时命令与成功快照由宿主负责。 */
export type ControlledPanelAction =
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
    };
