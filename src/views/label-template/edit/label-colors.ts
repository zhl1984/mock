// 新增标签与色卡共用预设色，确保自动分配的颜色可以在编辑区直接选中。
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
