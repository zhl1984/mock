import dayjs from "dayjs";
import { i18n } from "@/locales";
import type { ProjectDetailChanges } from "@/views/project-management/types";

const STORAGE_PREFIX = "hkydesign-project-detail:";

/** 校验持久化结构，避免损坏的会话数据覆盖有效项目快照。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 成员编号只接收有限数字，保留同一角色的完整多人列表。 */
function isMemberIds(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === "number" && Number.isFinite(id))
  );
}

/** 日期必须为完整日历日期，不能把溢出日期自动进位后视为有效。 */
function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    dayjs(value).isValid() &&
    dayjs(value).format("YYYY-MM-DD") === value
  );
}

/** 读取和保存共用日期及成员结构校验，不接受任意项目字段。 */
function isChanges(value: unknown): value is ProjectDetailChanges {
  return (
    isRecord(value) &&
    isDate(value.startDate) &&
    isDate(value.deadline) &&
    value.startDate <= value.deadline &&
    typeof value.projectDesc === "string" &&
    isMemberIds(value.annotatorUserIds) &&
    isRecord(value.qualityUserIds) &&
    Object.values(value.qualityUserIds).every(isMemberIds) &&
    isRecord(value.memberNames) &&
    Object.values(value.memberNames).every((name) => typeof name === "string")
  );
}

/** 只复制可编辑字段，防止运行时额外字段覆写只读配置。 */
function copyChanges(value: ProjectDetailChanges): ProjectDetailChanges {
  return {
    startDate: value.startDate,
    deadline: value.deadline,
    projectDesc: value.projectDesc,
    annotatorUserIds: [...value.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(value.qualityUserIds).map(([key, ids]) => [key, [...ids]]),
    ),
    memberNames: { ...value.memberNames },
  };
}

/** 设计分支局部覆盖；无保存值时沿用原 Mock，损坏数据回退并记录诊断。 */
export function getProjectDetailDesignChanges(
  projectCode: string,
): ProjectDetailChanges | null {
  try {
    const raw = window.sessionStorage.getItem(
      `${STORAGE_PREFIX}${projectCode}`,
    );
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!isChanges(value))
      throw new Error("Invalid project detail design changes");
    return copyChanges(value);
  } catch (error: unknown) {
    console.warn("Unable to load project detail design changes", error);
    return null;
  }
}

/** 仅模拟详情局部更新，按项目保存在浏览器会话；不发送真实网络请求。 */
export async function saveProjectDetailDesignChanges(
  projectCode: string,
  changes: ProjectDetailChanges,
): Promise<void> {
  // TODO: Replace with an agreed partial-update API for dates, description and role members.
  if (!projectCode || !isChanges(changes))
    throw new Error(
      i18n.global.t("projectManagement.detail.edit.invalidChanges"),
    );
  const assignedIds = [
    ...changes.annotatorUserIds,
    ...Object.values(changes.qualityUserIds).flat(),
  ];
  if (!assignedIds.length)
    throw new Error(
      i18n.global.t("projectManagement.createPage.membersRequired"),
    );
  // Storage exceptions must reach the page so unsaved edits remain available for retry.
  window.sessionStorage.setItem(
    `${STORAGE_PREFIX}${projectCode}`,
    JSON.stringify(copyChanges(changes)),
  );
}
