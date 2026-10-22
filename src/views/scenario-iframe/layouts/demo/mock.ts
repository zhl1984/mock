import type { DemoLabel } from "@/views/scenario-iframe/layouts/demo/types";
import type { ScenarioLabelPanelObject } from "../../type";
import { createFormDebugLabel, createFormDebugObject } from "./formDebugMock";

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
