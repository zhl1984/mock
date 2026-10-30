import type {
  DynamicFormField,
  DynamicFormFieldType,
  DynamicFormValues,
} from "@/dynamic-form/types";
import type {
  ScenarioAnnotation,
  ScenarioLabelPanelObject,
} from "@/views/scenario-iframe/type";
import type { DemoLabel, DemoLabelAttribute } from "./types";

/** 仅用于旧 demo 的兼容展示，不代表后端 config 的正式转换协议。 */
const demoValueTypes: Record<
  DynamicFormFieldType,
  DemoLabelAttribute["config"]["valueType"]
> = {
  RADIO: "ENUM",
  MULTI_SELECTION: "JSON",
  DROPDOWN: "ENUM",
  TEXT: "TEXT",
  NUMBER: "NUMBER",
  DATE: "TEXT",
  BOOLEAN: "BOOLEAN",
  JSON: "JSON",
};

/** 每次新建 schema 和嵌套选项，七类主字段均不依赖其他字段的显示条件。 */
function createDebugSchema(): DynamicFormField[] {
  return [
    {
      id: "101",
      type: "RADIO",
      name: "对象类别",
      required: true,
      options: [
        { value: "vehicle", label: "车辆" },
        { value: "pedestrian", label: "行人" },
      ],
    },
    {
      id: "102",
      type: "MULTI_SELECTION",
      name: "可见部位",
      required: true,
      options: [
        { value: "front", label: "车头" },
        { value: "side", label: "侧面" },
        { value: "rear", label: "车尾" },
      ],
    },
    {
      id: "103",
      type: "DROPDOWN",
      name: "遮挡等级",
      required: true,
      // 数字枚举用于确认输入与回传不会把 0 转为字符串。
      options: [
        { value: 0, label: "无遮挡" },
        { value: 1, label: "部分遮挡" },
        { value: 2, label: "严重遮挡" },
      ],
    },
    { id: "104", type: "TEXT", name: "对象备注", required: true },
    {
      id: "105",
      type: "NUMBER",
      name: "行驶速度",
      required: true,
      minValue: 0,
      maxValue: 200,
      unit: "km/h",
    },
    { id: "106", type: "DATE", name: "采集时间", required: true },
    { id: "107", type: "BOOLEAN", name: "是否运动", required: true },
    { id: "108", type: "TEXT", name: "采集批次", readOnly: true },
    { id: "109", type: "TEXT", name: "补充说明" },
    {
      id: "110",
      type: "TEXT",
      name: "车辆补充信息",
      // 条件字段保持可选，避免旧校验器校验隐藏字段时阻塞其他类型调试。
      parent: "101",
      parentValue: "vehicle",
    },
  ];
}

/** 初始值直接放入对象 form，保证控件回显与后续收集的数据一致。 */
function createDebugValues(): DynamicFormValues {
  return {
    "101": "vehicle",
    "102": ["front", "side"],
    "103": 0,
    "104": "全类型属性表单调试对象",
    "105": 0,
    "106": "2026-10-21 09:30:15",
    "107": false,
    "108": "DEMO-BATCH-001",
    "109": "",
    "110": "切换对象类别为行人时隐藏此字段",
  };
}

/** 为原 demo 保留只读多选和日期时间展示，避免简化控件破坏原始值类型。 */
function createCompatibleAttributes(
  schema: DynamicFormField[],
): DemoLabelAttribute[] {
  return schema.map((field) => ({
    attributeId: Number(field.id),
    attributeName: field.name,
    toolBindings: [],
    config: {
      valueType: demoValueTypes[field.type],
      required: field.required === true,
      readOnly:
        field.readOnly === true ||
        field.type === "MULTI_SELECTION" ||
        field.type === "DATE",
      constraint: {
        min: typeof field.minValue === "number" ? field.minValue : undefined,
        max: typeof field.maxValue === "number" ? field.maxValue : undefined,
        // 原 demo 的枚举只支持字符串或数字，过滤其他类型而不强制转字符串。
        options: field.options?.flatMap(({ value, label }) =>
          typeof value === "string" || typeof value === "number"
            ? [{ value, label }]
            : [],
        ),
      },
    },
  }));
}

/** 返回独立的第三个标签；公共模板读取 schema，原 demo 读取兼容 attributes。 */
export function createFormDebugLabel(): DemoLabel {
  const schema = createDebugSchema();
  return {
    labelId: 3,
    labelName: "全类型调试",
    schema,
    attributes: createCompatibleAttributes(schema),
  };
}

/** 第五个对象独立持有数组和值，并与宿主第五条标注保持稳定关联。 */
export function createFormDebugObject(): ScenarioLabelPanelObject {
  return {
    id: "demo-object-5",
    label: "全类型调试对象",
    labelKey: 3,
    annotations: ["demo-annotation-5"],
    form: createDebugValues(),
  };
}

/** 宿主复用同一个工厂生成可选标注，不将属性 schema 写入真实 API。 */
export function createFormDebugAnnotation(): ScenarioAnnotation & {
  annotationType: string;
} {
  return {
    annotationId: "demo-annotation-5",
    annotationType: "rectangle",
    annotationName: "全类型属性调试标注",
    annotation: { frameId: 5 },
  };
}
