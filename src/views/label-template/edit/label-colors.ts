// 色卡展示和新增标签共用同一组预设，避免自动分配出界面没有的默认色。
export const LABEL_COLOR_PRESETS = [
  { name: "darkRed", color: "#c00000" },
  { name: "red", color: "#ff0000" },
  { name: "gold", color: "#ffc000" },
  { name: "yellow", color: "#ffff00" },
  { name: "lime", color: "#92d050" },
  { name: "green", color: "#00b050" },
  { name: "cyan", color: "#00b0f0" },
  { name: "blue", color: "#0070c0" },
  { name: "darkBlue", color: "#002060" },
  { name: "purple", color: "#662af5" },
] as const;
