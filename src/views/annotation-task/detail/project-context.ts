import type { LocationQuery } from "vue-router";

/** 仅认可与真实任务匹配的项目来源；该上下文只用于导航，不授予权限。 */
export function getTaskProjectContext(
  query: LocationQuery,
  taskProjectCode: string | undefined,
  projectRouteAvailable: boolean,
): string | undefined {
  // 数组、空值、不匹配项目或未授权项目路由均回退原任务入口。
  if (
    !projectRouteAvailable ||
    query.source !== "project" ||
    typeof query.projectCode !== "string" ||
    !query.projectCode ||
    query.projectCode !== taskProjectCode
  ) {
    return undefined;
  }
  return query.projectCode;
}
