export function getPanelPermissions(route: {
  params?: Record<string, unknown>;
  query: Record<string, unknown>;
}) {
  const { taskMode, itemMode } = route.query;
  return {
    annotation: itemMode === "1" && (taskMode === "ANNOTATION" || taskMode === "REWORK"),
    quality: taskMode === "QUALITY",
    review: itemMode === "1" && taskMode === "QUALITY",
  };
}
