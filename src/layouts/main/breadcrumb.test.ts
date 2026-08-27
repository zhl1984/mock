import { describe, expect, it } from "vitest";
import {
  createMemoryHistory,
  createRouter,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

import {
  applyPathListUpdate,
  createDefaultPathList,
  type BreadcrumbPathList,
} from "./breadcrumb";

/** 创建包含主布局与动态详情页的真实路由解析结果。 */
function createResolvedRoute(): RouteLocationNormalizedLoaded {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/",
        name: "home",
        component: {},
        meta: {
          layout: "main",
          titleKey: "navigation.pages.home",
        },
        children: [
          {
            path: "/annotation-task/:id",
            name: "annotation-task-detail",
            component: {},
            meta: {
              layout: "main",
              title: "任务 A",
              titleKey: "navigation.pages.annotationTaskDetail",
            },
          },
        ],
      },
    ],
  });

  return router.resolve("/annotation-task/12") as RouteLocationNormalizedLoaded;
}

describe("createDefaultPathList", () => {
  it("projects the complete matched route and marks only the current item active", () => {
    const route = createResolvedRoute();

    expect(createDefaultPathList(route, (key) => `translated:${key}`)).toEqual([
      {
        active: false,
        path: "/",
        title: "translated:navigation.pages.home",
      },
      {
        active: true,
        path: "/annotation-task/12",
        title: "任务 A",
      },
    ]);
  });

  it("skips matched records that have no dynamic or internationalized title", () => {
    const route = createResolvedRoute();
    route.matched[0]!.meta.titleKey = undefined;

    expect(createDefaultPathList(route, (key) => key)).toEqual([
      {
        active: true,
        path: "/annotation-task/12",
        title: "任务 A",
      },
    ]);
  });
});

describe("applyPathListUpdate", () => {
  it("passes list snapshots to the callback and returns its complete replacement", () => {
    const route = createResolvedRoute();
    const oldPathList: BreadcrumbPathList = [
      { active: true, path: "/annotation-task", title: "标注任务" },
    ];
    const newPathList: BreadcrumbPathList = [
      { active: true, path: "/annotation-task/12", title: "任务 A" },
    ];
    const originalOldPathList = [...oldPathList];
    const originalNewPathList = [...newPathList];
    const customPathList: BreadcrumbPathList = [
      { active: false, path: "/annotation-task", title: "标注任务" },
      { active: true, path: "/annotation-task/12", title: "任务 A" },
    ];
    let receivedOldPathList: BreadcrumbPathList | undefined;
    let receivedNewPathList: BreadcrumbPathList | undefined;

    const result = applyPathListUpdate(
      (_route, callbackOldPathList, callbackNewPathList) => {
        receivedOldPathList = callbackOldPathList;
        receivedNewPathList = callbackNewPathList;
        callbackOldPathList.splice(0);
        callbackNewPathList.splice(0);
        return customPathList;
      },
      route,
      oldPathList,
      newPathList,
    );

    expect(result).toEqual(customPathList);
    expect(result).not.toBe(customPathList);
    expect(receivedOldPathList).not.toBe(oldPathList);
    expect(receivedNewPathList).not.toBe(newPathList);
    expect(oldPathList).toEqual(originalOldPathList);
    expect(newPathList).toEqual(originalNewPathList);
  });

  it("allows the callback to clear the complete breadcrumb list", () => {
    const route = createResolvedRoute();

    expect(applyPathListUpdate(() => [], route, [], [])).toEqual([]);
  });
});
