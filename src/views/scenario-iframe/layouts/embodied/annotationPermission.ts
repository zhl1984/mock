/** 新权限参数由工作台提供；旧接入方仍沿用原来的 mode 规则。 */
export function isAnnotationPanelReadonly(
  query: Record<string, unknown>,
): boolean {
  if (query.taskMode !== undefined || query.itemMode !== undefined) {
    return (
      !["ANNOTATION", "QUALITY", "REWORK", "READONLY"].includes(
        typeof query.taskMode === "string" ? query.taskMode : "",
      ) ||
      query.taskMode === "QUALITY" ||
      query.itemMode !== "1"
    );
  }
  return (
    query.mode !== undefined &&
    query.mode !== "annotation" &&
    query.mode !== "re"
  );
}
