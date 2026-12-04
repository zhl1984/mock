import type {
  AnnotationChoiceFields,
  AnnotationToolLabels,
} from "@/views/image-annotation-workbench/types";

const lane = "Lane(车道线)";
const curbside = "Curbside(路缘线)";
const waitingArea = "Cross waiting lines(待转区域线)";
const arrow = "Arrow(箭头)";
const waterHorse = "water_horse(水马)";

// Lane_Bev 的截图类别按工作台图元归类，颜色取自各类别图标。
export const LANE_LINE_LABELS: AnnotationToolLabels = {
  line: [
    { label: lane, color: "#f6fb04" },
    { label: curbside, color: "#ce18e4" },
    { label: waitingArea, color: "#09fff4" },
    { label: "Possible Lane(疑似lane)", color: "#a992ff" },
    { label: "path_lane(引导线)", color: "#f69393" },
  ],
  "straight-line": [
    { label: "Wall(墙)", color: "#4d027a" },
    { label: "Stop line(停止线)", color: "#ff0004" },
  ],
  "derived-object": [
    { label: "中心线", color: "#ff4d4f" },
    { label: "引导线", color: "#9254de" },
  ],
  rectangle: [
    { label: arrow, color: "#0000e4" },
    { label: waterHorse, color: "#49bdee" },
    { label: "bump(减速丘)", color: "#bb5205" },
  ],
  polygon: [
    { label: "Crosswalk(人行横道)", color: "#00ee04" },
    { label: "Ignore Area(可忽略区域)", color: "#8b92f3" },
    { label: "crossing_block(跨越车道豁口)", color: "#7dd2fe" },
    { label: "no_parking_area(禁停区域)", color: "#478af5" },
  ],
};

export const LANE_LINE_CHOICE_FIELDS: AnnotationChoiceFields = {
  [lane]: [
    {
      key: "category",
      label: "类别",
      options: ["机动车道线", "自行车道线", "共有线"],
    },
    {
      key: "direction",
      label: "方向",
      options: ["单向分割线", "双向分割线"],
      defaultToFirst: true,
    },
    {
      key: "clarity",
      label: "清晰度",
      options: ["清晰", "少部分不清晰", "大部分不清晰"],
      defaultToFirst: true,
    },
    {
      key: "kind",
      label: "类型",
      options: ["常规", "潮汐", "锯齿线"],
      defaultToFirst: true,
    },
    {
      key: "pattern",
      scope: "subLine",
      label: "形状",
      options: ["实线", "虚线", "粗虚线", "粗实线"],
      defaultToFirst: true,
    },
    {
      key: "color",
      scope: "subLine",
      label: "颜色",
      options: ["白色", "黄色", "其他"],
    },
    {
      key: "slowdown",
      scope: "subLine",
      label: "减速区",
      options: ["否", "横向", "鱼骨"],
      defaultToFirst: true,
    },
    {
      key: "channelization",
      scope: "subLine",
      label: "导流区",
      options: ["否", "是"],
      defaultToFirst: true,
    },
  ],
  [curbside]: [
    {
      key: "category",
      label: "类别",
      options: ["机动车道路缘", "非机动车道路缘", "路岛路缘"],
    },
    {
      key: "kind",
      label: "类型",
      options: [
        "常规",
        "栅栏",
        "锥桶",
        "路桩",
        "防撞桶",
        "塑料水马",
        "水泥水马",
      ],
      defaultToFirst: true,
    },
  ],
  [waitingArea]: [
    { key: "kind", label: "类型", options: ["延长线", "停止线"] },
  ],
  [arrow]: [
    {
      key: "kind",
      label: "类型",
      options: [
        "直行",
        "左转",
        "右转",
        "掉头",
        "并入左道",
        "并入右道",
        "禁止标识符",
      ],
      multiple: true,
    },
  ],
  [waterHorse]: [
    { key: "kind", label: "类型", options: ["防撞桶", "塑料水马", "水泥水马"] },
  ],
};
