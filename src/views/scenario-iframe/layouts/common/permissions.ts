export function getPanelPermissions(route: {
  params?: Record<string, unknown>;
  query: Record<string, unknown>;
}) {
  const { taskMode, itemMode } = route.query;
  const quality = taskMode === "QUALITY";
  const review = itemMode === "1" && quality;
  const is2d = route.params?.scenarioType === "2d";
  // 显式任务模式优先；旧 2D 和健康入口仍可使用 mode=quality。
  const legacyQuality =
    taskMode == null &&
    route.query.mode === "quality" &&
    (is2d || route.params?.scenarioType === "health");
  return {
    annotation:
      itemMode === "1" && (taskMode === "ANNOTATION" || taskMode === "REWORK"),
    quality,
    review,
    // 2D 批注独立于样本审核操作权限。
    comment: legacyQuality || (is2d ? quality : review),
  };
}
