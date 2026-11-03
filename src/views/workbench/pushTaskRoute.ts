import { message } from "ant-design-vue";
import type {
  RouteLocationNamedRaw,
  RouteRecordNameGeneric,
  Router,
} from "vue-router";
import { isNavigationFailure } from "vue-router";
import { i18n } from "@/locales";

/** 同一权限提示只保留一条，避免连续点击把提示叠满。 */
const TASK_MANAGEMENT_DENIED_KEY = "workbench-task-management-denied";

/**
 * 进入任务管理页面。
 * 当前角色没有任务管理菜单时，对应命名路由不会注册，vue-router 会抛出 No match。
 * 这时提示联系管理员，并留在工作台；其他导航错误继续抛出。
 */
export function pushWorkbenchTaskRoute(
  router: Router,
  to: RouteLocationNamedRaw,
): void {
  try {
    void router.push(to).catch((error: unknown) => {
      // 异步失败与同步 No match 使用同一判断，避免只拦住其中一种。
      reportIfTaskRouteMissing(error, to.name);
    });
  } catch (error) {
    reportIfTaskRouteMissing(error, to.name);
  }
}

/** 只把目标路由缺失当成菜单未开启。名称不一致时继续抛出，避免误报权限。 */
function reportIfTaskRouteMissing(
  error: unknown,
  routeName: RouteRecordNameGeneric | null | undefined,
): void {
  if (!isMissingNamedRoute(error, routeName)) throw error;
  message.warning({
    key: TASK_MANAGEMENT_DENIED_KEY,
    content: i18n.global.t("workbench.feedback.taskManagementDenied"),
  });
}

/**
 * 识别指定命名路由未注册。
 * 开发环境错误文案以 No match 开头；生产环境没有这段文案，只保留 location.name。
 */
function isMissingNamedRoute(
  error: unknown,
  routeName: RouteRecordNameGeneric | null | undefined,
): boolean {
  if (typeof routeName !== "string") return false;
  if (isNavigationFailure(error)) {
    const location = (error as { location?: { name?: unknown } }).location;
    return Boolean(
      location && typeof location === "object" && location.name === routeName,
    );
  }
  // 文案被包成普通 Error 时仍按路由名识别，不把其他 No match 当成任务管理权限问题。
  return (
    error instanceof Error &&
    error.message.includes("No match for") &&
    error.message.includes(`"name":"${routeName}"`)
  );
}
