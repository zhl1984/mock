/** 动作面板只传递标签、时段、状态与属性，不携带片段身份字段。 */
export interface ActionForm {
  labelId: number | null;
  start: number | null;
  end: number | null;
  status: "pending" | "confirmed";
  values: Record<string, unknown>;
}

/** 删除或切样本后恢复真正空表单，不带标签默认值。 */
export function emptyAction(): ActionForm {
  return {
    labelId: null,
    start: null,
    end: null,
    status: "pending",
    values: {},
  };
}

/** 秒数必须非负且至多三位小数；不截断或四舍五入场景时间。 */
export function validTime(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    /^\d+(?:\.\d{1,3})?$/.test(String(value))
  );
}

/** 未填时允许失焦暂存；提交要求完整时间且终点严格晚于起点。 */
export function validRange(
  start: number | null,
  end: number | null,
  required = false,
): boolean {
  return (
    (start === null ? !required : validTime(start)) &&
    (end === null ? !required : validTime(end)) &&
    (start === null || end === null || end > start)
  );
}

/** 完整同步严格校验形状；非法消息不清空当前有效片段。 */
export function readAction(value: unknown): ActionForm | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (
    !(
      item.labelId === null ||
      (typeof item.labelId === "number" && Number.isFinite(item.labelId))
    ) ||
    !(item.start === null || validTime(item.start)) ||
    !(item.end === null || validTime(item.end)) ||
    !["pending", "confirmed"].includes(String(item.status)) ||
    !item.values ||
    typeof item.values !== "object" ||
    Array.isArray(item.values)
  )
    return null;
  return {
    labelId: item.labelId,
    start: item.start,
    end: item.end,
    status: item.status as ActionForm["status"],
    values: structuredClone(item.values),
  };
}
