export type PanelBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type PanelArea = { width: number; height: number };
export type PanelResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const PANEL_MIN_SIZE = 200;

/** 保持窗口至少200px，画布变化时把位置及尺寸收回可用范围。 */
export function constrainPanelBounds(
  bounds: PanelBounds,
  area: PanelArea,
): PanelBounds {
  const width = Math.min(
    Math.max(PANEL_MIN_SIZE, bounds.width),
    Math.max(PANEL_MIN_SIZE, area.width),
  );
  const height = Math.min(
    Math.max(PANEL_MIN_SIZE, bounds.height),
    Math.max(PANEL_MIN_SIZE, area.height),
  );
  return {
    width,
    height,
    x: Math.min(Math.max(0, area.width - width), Math.max(0, bounds.x)),
    y: Math.min(Math.max(0, area.height - height), Math.max(0, bounds.y)),
  };
}

/** 从被拖动的边调整窗口，对边保持原位，不强制保持宽高比。 */
export function resizePanelBounds(
  bounds: PanelBounds,
  edge: PanelResizeEdge,
  dx: number,
  dy: number,
  area: PanelArea,
): PanelBounds {
  let left = bounds.x;
  let top = bounds.y;
  let right = bounds.x + bounds.width;
  let bottom = bounds.y + bounds.height;
  if (edge.includes("w"))
    left = Math.min(right - PANEL_MIN_SIZE, Math.max(0, left + dx));
  if (edge.includes("e"))
    right = Math.max(left + PANEL_MIN_SIZE, Math.min(area.width, right + dx));
  if (edge.includes("n"))
    top = Math.min(bottom - PANEL_MIN_SIZE, Math.max(0, top + dy));
  if (edge.includes("s"))
    bottom = Math.max(top + PANEL_MIN_SIZE, Math.min(area.height, bottom + dy));
  return constrainPanelBounds(
    { x: left, y: top, width: right - left, height: bottom - top },
    area,
  );
}
