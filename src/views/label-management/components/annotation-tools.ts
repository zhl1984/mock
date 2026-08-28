export type AnnotationToolProperty = {
  code: string;
  name: string;
  type: "number" | "json" | "boolean";
};

export type AnnotationTool = {
  toolId: number;
  toolCode: string;
  toolName: string;
  toolDesc: string;
  toolProperties: AnnotationToolProperty[];
};

/** 可用标注工具定义，保持纯数据结构。 */
export const annotationTools: AnnotationTool[] = [
  {
    toolId: 1,
    toolCode: "cube",
    toolName: "立方体",
    toolDesc: "自动驾驶标注场景",
    toolProperties: [
      { code: "length", name: "长", type: "number" },
      { code: "width", name: "宽", type: "number" },
      { code: "height", name: "高", type: "number" },
    ],
  },
  {
    toolId: 2,
    toolCode: "bidirectional_measurement",
    toolName: "双向测量",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "longDiameter", name: "长径毫米值", type: "number" },
      { code: "shortDiameter", name: "短径毫米值", type: "number" },
      { code: "longAxisEndpoints", name: "长径线端点", type: "json" },
      { code: "shortAxisEndpoints", name: "短径线端点", type: "json" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 3,
    toolCode: "length_measurement",
    toolName: "长度",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "lengthMm", name: "长度毫米值", type: "number" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 4,
    toolCode: "rectangle",
    toolName: "矩形",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "startPoint", name: "起点坐标", type: "json" },
      { code: "widthPx", name: "宽 px", type: "number" },
      { code: "heightPx", name: "高 px", type: "number" },
      { code: "widthMm", name: "宽度毫米值", type: "number" },
      { code: "heightMm", name: "高度毫米值", type: "number" },
      { code: "centerPoint", name: "中心点", type: "json" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 5,
    toolCode: "ellipse",
    toolName: "椭圆",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "majorAxisMm", name: "长轴毫米值", type: "number" },
      { code: "minorAxisMm", name: "短轴毫米值", type: "number" },
      { code: "areaMm2", name: "面积 mm²", type: "number" },
      { code: "meanCtValue", name: "平均 CT 值", type: "number" },
      { code: "segmentationData", name: "完整分割数据", type: "json" },
    ],
  },
  {
    toolId: 6,
    toolCode: "smart_contouring",
    toolName: "智能勾画",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "volumeCm3", name: "体积 cm³", type: "number" },
      { code: "maxDiameterMm", name: "最大径 mm", type: "number" },
      { code: "meanCtValue", name: "平均 CT 值", type: "number" },
      { code: "maxCtValue", name: "最大 CT 值", type: "number" },
      { code: "segmentationConfirmed", name: "分割确认状态", type: "boolean" },
    ],
  },
  {
    toolId: 7,
    toolCode: "probe",
    toolName: "探针",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "point", name: "点坐标", type: "json" },
      { code: "ctValue", name: "CT 值", type: "number" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 8,
    toolCode: "circle",
    toolName: "圆",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "radiusMm", name: "半径毫米值", type: "number" },
      { code: "areaMm2", name: "面积 mm²", type: "number" },
      { code: "meanCtValue", name: "平均 CT 值", type: "number" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 9,
    toolCode: "freehand_roi",
    toolName: "手绘 ROI",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "areaMm2", name: "面积 mm²", type: "number" },
      { code: "meanCtValue", name: "平均 CT 值", type: "number" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 10,
    toolCode: "spline_roi",
    toolName: "样条 ROI",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "areaMm2", name: "面积 mm²", type: "number" },
      { code: "rawData", name: "完整数据", type: "json" },
    ],
  },
  {
    toolId: 11,
    toolCode: "smart_edge",
    toolName: "智能边缘工具",
    toolDesc: "医疗标注场景",
    toolProperties: [
      { code: "contourPoints", name: "轮廓点", type: "json" },
      { code: "areaMm2", name: "面积 mm²", type: "number" },
      { code: "resultConfirmed", name: "结果确认状态", type: "boolean" },
    ],
  },
  {
    toolId: 12,
    toolCode: "annotation",
    toolName: "注释",
    toolDesc: "医疗标注场景",
    toolProperties: [{ code: "rawData", name: "完整数据", type: "json" }],
  },
];
