import type { DemoLabel } from "@/views/scenario-iframe/layouts/demo/types";
import type { ScenarioLabelPanelObject } from "../../type";
import { createFormDebugLabel, createFormDebugObject } from "./formDebugMock";
import type { QualityHistoryRecord } from "../../templates/qualityComment";

/** 公共质检调试记录独立于原 Demo 数据，每次提供当前样本的快照。 */
export function createQualityHistory(itemId: string): QualityHistoryRecord[] {
  return [
    {
      qcId: "demo-qc-1",
      annotationId: "demo-annotation-1",
      createdAt: "2026-10-22 10:00:00",
      reviewerName: "示例质检员一",
      content: "标注边界需要调整\n请检查车身边缘，避免包含相邻对象。",
      severity: "MUST_FIX",
      target: {
        scope: "OBJECT",
        objectId: "demo-object-1",
        objectName: "对象1",
        labelId: 1,
        labelName: "示例标签一",
        annotationIds: ["demo-annotation-1"],
      },
    },
    {
      qcId: "demo-qc-2",
      annotationId: "",
      createdAt: "2026-10-22 10:05:00",
      reviewerName: "示例质检员二",
      content: "建议复查样本整体完整性，确认远处及遮挡区域中的对象均已检查。",
      severity: "SUGGESTION",
      target: { scope: "SAMPLE", itemId },
    },
    {
      qcId: "demo-qc-3",
      annotationId: "",
      createdAt: "2026-10-22 10:10:00",
      reviewerName: "示例质检员一",
      objectExists: false,
      content:
        "此对象已移除，保留原质检意见供查看。\n对象不存在时不再请求定位。",
      severity: "MUST_FIX",
      target: {
        scope: "OBJECT",
        objectId: "demo-object-removed",
        objectName: "已移除的示例对象",
        labelId: 1,
        labelName: "示例标签一",
        annotationIds: [],
      },
    },
  ];
}

/** 固定历史，一条标注级、一条样本级；不依赖后端数据。 */
export const DEMO_QUALITY_HISTORY = [
  {
    qcId: "demo-qc-1",
    annotationId: "demo-annotation-1",
    opinion: "标注边界需要调整",
    createdAt: "2026-10-19 10:00",
  },
  {
    qcId: "demo-qc-2",
    annotationId: "",
    opinion: "请检查样本整体完整性",
    createdAt: "2026-10-19 10:05",
  },
];

/** 返回独立配置，避免编辑污染后续加载。 */
export function createDemoLabels(): DemoLabel[] {
  return [
    {
      labelId: 1,
      labelName: "示例标签一",
      attributes: [
        {
          attributeId: 1,
          attributeName: "时间",
          toolBindings: [],
          config: {
            valueType: "TIME",
            defaultValue: "09:00:00",
            required: false,
            readOnly: false,
          },
        },
        {
          attributeId: 2,
          attributeName: "备注",
          toolBindings: [],
          config: {
            valueType: "TEXT",
            defaultValue: "",
            required: false,
            readOnly: false,
          },
        },
      ],
    },
    {
      labelId: 2,
      labelName: "示例标签二",
      attributes: [
        {
          attributeId: 3,
          attributeName: "尺寸",
          toolBindings: [],
          config: {
            valueType: "NUMBER",
            defaultValue: 10,
            required: false,
            readOnly: false,
            constraint: { min: 0 },
          },
        },
        {
          attributeId: 4,
          attributeName: "备注",
          toolBindings: [],
          config: {
            valueType: "TEXT",
            defaultValue: "",
            required: false,
            readOnly: false,
          },
        },
      ],
    },
    createFormDebugLabel(),
  ];
}

/** 保留四个原示例并追加全类型对象，每次加载均返回独立属性和标注关联。 */
export function createDemoObjects(): ScenarioLabelPanelObject[] {
  return [
    {
      id: "demo-object-1",
      label: "对象1",
      labelKey: 1,
      annotations: ["demo-annotation-1"],
      form: { "1": "09:00:00", "2": "第一条时间记录" },
    },
    {
      id: "demo-object-2",
      label: "对象2",
      labelKey: 1,
      annotations: ["demo-annotation-2"],
      form: { "1": "10:30:00", "2": "第二条时间记录" },
    },
    {
      id: "demo-object-3",
      label: "对象1",
      labelKey: 2,
      annotations: ["demo-annotation-3"],
      form: { "3": 10, "4": "第一条尺寸记录" },
    },
    {
      id: "demo-object-4",
      label: "对象2",
      labelKey: 2,
      annotations: ["demo-annotation-4"],
      form: { "3": 20, "4": "第二条尺寸记录" },
    },
    createFormDebugObject(),
  ];
}
