import dayjs from "dayjs";
import { readMockStorage, writeMockStorage } from "@/api/mock-storage";
import { i18n } from "@/locales";
import { saveProjectDesignDescription } from "@/api/project-design";
import { usesProjectFile } from "@/mock/shared/project-file";
import type { ProjectDetailChanges } from "@/views/project-management/types";

const STORAGE_PREFIX = "hkydesign-project-detail:";

/** 校验持久化结构，避免损坏的本地数据覆盖有效项目快照。 */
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

/** 设计分支局部覆盖；无文件记录时沿用原 Mock，读取失败交给详情页阻止保存。 */
export async function getProjectDetailDesignChanges(
  projectCode: string,
): Promise<ProjectDetailChanges | null> {
  const value = await readMockStorage(
    `${STORAGE_PREFIX}${projectCode}`,
    isChanges,
  );
  return value ? copyChanges(value) : null;
}

/** 本地描述写入项目快照，日期和成员按原有会话逻辑保存。 */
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
  if (usesProjectFile("project-design-v1")) {
    await saveProjectDesignDescription(projectCode, changes.projectDesc);
  }
  await writeMockStorage(
    `${STORAGE_PREFIX}${projectCode}`,
    copyChanges(changes),
  );
}
