import type { PanelConfig, WorkbenchContext } from "./types";

// 身份和上下文只由宿主构造，防止单个面板跨任务或绕过模式。
const reserved = new Set([
  "taskId",
  "itemId",
  "scenarioType",
  "layoutId",
  "mode",
  "locale",
  "theme",
]);

/** 创建前校验实例唯一性、布局身份、宽度和参数边界。 */
export function validatePanels(panels: PanelConfig[]): void {
  const ids = new Set<string>();
  for (const panel of panels) {
    if (!panel.id.trim() || !panel.layoutId.trim() || ids.has(panel.id)) {
      throw new Error("Invalid or duplicate panel identity");
    }
    if (!Number.isFinite(panel.width) || panel.width <= 0) {
      throw new Error("Invalid panel width");
    }
    if (Object.keys(panel.query ?? {}).some((key) => reserved.has(key))) {
      throw new Error("Panel query cannot override shared context");
    }
    ids.add(panel.id);
  }
}

/** 编码路径身份并补充面板专属参数，保留正式入口及协议。 */
export function buildPanelUrl(
  scenarioType: string,
  context: WorkbenchContext,
  panel: PanelConfig,
): string {
  validatePanels([panel]);
  const query = new URLSearchParams({
    ...panel.query,
    layoutId: panel.layoutId,
    mode: context.mode,
  });
  if (context.locale) query.set("locale", context.locale);
  if (context.theme) query.set("theme", context.theme);
  return `/scenario-iframe/${encodeURIComponent(scenarioType)}/${encodeURIComponent(context.taskId)}/${encodeURIComponent(context.itemId)}?${query}`;
}
