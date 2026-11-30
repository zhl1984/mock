import type { AnnotationToolLabels } from "@/views/image-annotation-workbench/types";

// Lane_Bev 的截图类别按工作台图元归类，颜色取自各类别图标。
export const LANE_LINE_LABELS: AnnotationToolLabels = {
  line: [
    { label: "Curbside(路缘线)", color: "#ce18e4" },
    { label: "Wall(墙)", color: "#4d027a" },
    { label: "Lane(车道线)", color: "#f6fb04" },
    { label: "Stop line(停止线)", color: "#ff0004" },
    { label: "Cross waiting lines(待转区域线)", color: "#09fff4" },
    { label: "Possible Lane(疑似lane)", color: "#a992ff" },
    { label: "path_lane(引导线)", color: "#f69393" },
  ],
  rectangle: [
    { label: "Arrow(箭头)", color: "#0000e4" },
    { label: "non-standard double line(不标准双线)", color: "#89f76e" },
    { label: "double-line(双线)", color: "#89f76e" },
    { label: "water_horse(水马)", color: "#49bdee" },
    { label: "bump(减速丘)", color: "#bb5205" },
    { label: "映射问题区域", color: "#fa003e" },
  ],
  polygon: [
    { label: "Crosswalk(人行横道)", color: "#00ee04" },
    { label: "Ignore Area(可忽略区域)", color: "#8b92f3" },
    { label: "crossing_block(跨越车道豁口)", color: "#7dd2fe" },
    { label: "no_parking_area(禁停区域)", color: "#478af5" },
  ],
};
