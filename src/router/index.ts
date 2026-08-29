import type { Component } from "vue";
import {
  createRouter,
  createWebHistory,
  type Router,
  type RouteRecordNormalized,
  type RouteRecordRaw,
} from "vue-router";

import type { MemberInfo } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import {
  ApartmentOutlined,
  AppstoreAddOutlined,
  CheckCircleOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FolderOpenOutlined,
  SafetyCertificateOutlined,
  TagsOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";

export type MenuItem = {
  icon?: Component;
  order: number;
  path: string;
  title: string;
};

export type MenuGroup = {
  children: MenuItem[];
  key: string;
  order: number;
  title: string;
};

type MenuRoute = RouteRecordRaw | RouteRecordNormalized;

const notFoundComponent = () => import("@/views/not-found/index.vue");
const memberManagementComponent = () =>
  import("@/views/member-management/index.vue");
const modelConfigComponent = () => import("@/views/model-config/index.vue");
const developmentConfigComponent = () =>
  import("@/views/development-config/index.vue");

const businessRoutes: RouteRecordRaw[] = [
  // {
  //   path: "/workbench",
  //   name: "workbench",
  //   component: notFoundComponent,
  //   meta: {
  //     layout: "main",
  //     menu: true,
  //     requiresAuth: true,
  //     titleKey: "navigation.menus.workbench",
  //     groupKey: "navigation.groups.workspace",
  //     groupOrder: 10,
  //     order: 10,
  //     icon: AppstoreOutlined,
  //   },
  // },
  {
    path: "/project-management",
    name: "project-management",
    component: notFoundComponent,
    meta: {
      layout: "main",
      menu: true,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.projectManagement",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 10,
      icon: FolderOpenOutlined,
    },
  },
  {
    path: "/project-management/:id",
    name: "project-detail",
    component: notFoundComponent,
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectDetail",
    },
  },
  {
    path: "/annotation-task",
    name: "annotation-task",
    component: () => import("@/views/annotation-task/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.annotationTask",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 20,
      icon: TagsOutlined,
    },
  },
  {
    path: "/annotation-task/:id",
    name: "annotation-task-detail",
    component: () => import("@/views/annotation-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["annotation-task"],
      requiresAuth: true,
      titleKey: "navigation.pages.annotationTaskDetail",
    },
  },
  {
    path: "/quality-task",
    name: "quality-task",
    component: notFoundComponent,
    meta: {
      layout: "main",
      menu: true,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.qualityTask",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 30,
      icon: CheckCircleOutlined,
    },
  },
  {
    path: "/quality-task/:id",
    name: "quality-task-detail",
    component: notFoundComponent,
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-task"],
      requiresAuth: true,
      titleKey: "navigation.pages.qualityTaskDetail",
    },
  },
  {
    path: "/dataset-management",
    name: "dataset-management",
    component: () => import("@/views/dataset-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.datasetManagement",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 40,
      icon: DatabaseOutlined,
    },
  },
  {
    path: "/development-config",
    name: "development-config",
    component: developmentConfigComponent,
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.developmentConfig",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 10,
      icon: CodeOutlined,
    },
  },
  {
    path: "/model-config",
    name: "model-config",
    component: modelConfigComponent,
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.modelConfig",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 20,
      icon: DeploymentUnitOutlined,
    },
  },
  {
    path: "/label-management",
    name: "label-management",
    component: () => import("@/views/label-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.labelManagement",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 30,
      icon: TagsOutlined,
    },
  },
  {
    path: "/rule-center",
    name: "rule-center",
    component: () => import("@/views/rule-center/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.ruleCenter",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 40,
      icon: CheckCircleOutlined,
    },
  },
  {
    path: "/quality-plan",
    name: "quality-plan",
    component: () => import("@/views/quality-plan/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.qualityPlan",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 50,
      icon: SafetyCertificateOutlined,
    },
  },
  {
    path: "/scenario-config",
    name: "scenario-config",
    component: () => import("@/views/scenario-config/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.scenarioConfig",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 60,
      icon: ApartmentOutlined,
    },
  },
  {
    path: "/member-management",
    name: "member-management",
    component: memberManagementComponent,
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.memberManagement",
      groupKey: "navigation.groups.members",
      groupOrder: 40,
      order: 10,
      icon: TeamOutlined,
    },
  },
  {
    path: "/scene-dashboard",
    name: "scene-dashboard",
    component: () => import("@/views/scene-dashboard/index.vue"),
    meta: {
      layout: "main",
      contentClass: "",
      menu: true,
      showPath: false,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.sceneDashboard",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 70,
      icon: AppstoreAddOutlined,
    },
  },
  {
    path: "/executive-dashboard",
    name: "executive-dashboard",
    component: () => import("@/views/executive-dashboard/index.vue"),
    meta: {
      layout: "main",
      contentClass: "",
      menu: true,
      showPath: false,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.executiveDashboard",
      groupKey: "navigation.groups.overview",
      groupOrder: 10,
      order: 1,
      icon: AppstoreAddOutlined,
    },
  },
];

export const router: Router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/",
      name: "home",
      component: () => import("@/layouts/main/index.vue"),
      meta: {
        layout: "main",
        menu: false,
        requiresAuth: true,
        titleKey: "navigation.pages.home",
      },
    },
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/login/index.vue"),
      meta: {
        layout: "fullscreen",
        requiresAuth: false,
        titleKey: "navigation.pages.login",
      },
    },
    {
      path: "/404",
      name: "not-found",
      component: () => import("@/views/not-found/index.vue"),
      meta: {
        layout: "fullscreen",
        requiresAuth: false,
        titleKey: "navigation.pages.notFound",
      },
    },
    // {
    //   path: "/:pathMatch(.*)*",
    //   name: "not-found-catch-all",
    //   component: notFoundComponent,
    //   meta: {
    //     layout: "fullscreen",
    //     requiresAuth: false,
    //     titleKey: "navigation.pages.notFound",
    //   },
    // },
  ],
});

function getOrder(order: number | null | undefined) {
  // 空的排后面
  return order ?? Number.MAX_SAFE_INTEGER;
}

/** 递归收集菜单树全部权限键，兼容后端将业务菜单放在模块节点下。 */
function collectPermissionKeys(
  menus: MemberInfo["menuTree"],
  permissionKeys = new Set<string>(),
): Set<string> {
  menus.forEach((menu) => {
    if (menu.permissionKey) {
      permissionKeys.add(menu.permissionKey);
    }
    // 子菜单可能承载真正的页面权限，需要继续向下遍历完整菜单树。
    if (menu.children.length) {
      collectPermissionKeys(menu.children, permissionKeys);
    }
  });
  return permissionKeys;
}

/** 根据当前用户返回允许动态注册的业务路由。 */
export function getRoutesForUser(user: MemberInfo | null): RouteRecordRaw[] {
  if (!user) {
    return [];
  }

  const permissionKeys = collectPermissionKeys(user.menuTree);

  return businessRoutes
    .filter((route) => {
      // 场景看板当前仅由前端放行，后续接入后端权限时再移除此例外。
      const requiredKeys = ["scene-dashboard", "executive-dashboard"].includes(
        String(route.name),
      )
        ? []
        : (route.meta?.permissionKeys ?? [String(route.name)]);
      if (
        ["scene-dashboard", "executive-dashboard"].includes(String(route.name))
      ) {
        return true;
      }
      return requiredKeys.some((key) => permissionKeys.has(key));
    })
    .sort((routeA, routeB) => {
      const _groupOrderA = getOrder(routeA.meta?.groupOrder);
      const _groupOrderB = getOrder(routeB.meta?.groupOrder);
      const _orderA = getOrder(routeA.meta?.order);
      const _orderB = getOrder(routeB.meta?.order);
      return _groupOrderA === _groupOrderB
        ? _orderA - _orderB
        : _groupOrderA - _groupOrderB;
    });
}

/** 将可见路由转换为按顺序排列的国际化菜单分组。 */
export function getGroupedMenus(
  routes: readonly MenuRoute[],
  translate: (key: string) => string,
): MenuGroup[] {
  const groups = new Map<string, MenuGroup>();

  routes.forEach((route) => {
    const meta = route.meta;

    // RouteRecordRaw 允许省略 meta，无菜单元数据的路由无需参与投影。
    if (!meta) {
      return;
    }

    const {
      groupKey,
      groupOrder = 0,
      icon,
      layout,
      menu,
      order = 0,
      titleKey,
    } = meta;

    // 仅完整声明菜单元数据的主布局路由可以进入侧栏。
    if (layout !== "main" || !menu || !groupKey || !titleKey) {
      return;
    }

    const group: MenuGroup = groups.get(groupKey) ?? {
      children: [],
      key: groupKey,
      order: groupOrder,
      title: translate(groupKey),
    };

    group.children.push({
      icon,
      order,
      path: route.path,
      title: translate(titleKey),
    });
    groups.set(groupKey, group);
  });

  return [...groups.values()]
    .map((group) => ({
      ...group,
      children: [...group.children].sort(
        (left, right) => left.order - right.order,
      ),
    }))
    .sort((left, right) => left.order - right.order);
}

/** 根据当前地址查找应高亮的菜单路径。 */
export function getActiveMenuPath(
  path: string,
  groups: readonly MenuGroup[],
): string {
  const menuPaths = groups.flatMap((group) =>
    group.children.map((item) => item.path),
  );

  return (
    menuPaths.find(
      (menuPath) => path === menuPath || path.startsWith(`${menuPath}/`),
    ) ?? ""
  );
}

/** 为当前用户幂等注册主布局的动态业务子路由。 */
export function registerUserRoutes(routes: MenuRoute[]): boolean {
  let routesAdded = false;
  const permittedRouteNames = new Set(
    routes.flatMap((route) => (route.name ? [String(route.name)] : [])),
  );

  // 同一页面切换账号时移除上一角色的路由，侧栏会随路由表同步更新。
  businessRoutes.forEach((route) => {
    const routeName = route.name ? String(route.name) : "";
    if (
      routeName &&
      router.hasRoute(routeName) &&
      !permittedRouteNames.has(routeName)
    ) {
      router.removeRoute(routeName);
    }
  });

  routes.forEach((route) => {
    // 路由名称是动态注册的稳定标识，避免重复导航时重复添加。
    if (route.name && !router.hasRoute(route.name)) {
      router.addRoute("home", route);
      routesAdded = true;
    }
  });

  return routesAdded;
}

/** 清空所有动态业务路由，供退出登录和会话失效时隔离用户权限。 */
export function clearUserRoutes(): void {
  businessRoutes.forEach((route) => {
    if (route.name && router.hasRoute(route.name)) {
      router.removeRoute(route.name);
    }
  });
}

router.beforeEach(async (to) => {
  const userStore = useUserStore();

  // 公共页面无需探测用户会话，避免每次访问登录页或 404 都请求用户信息。
  const requiresAuth = to.meta.requiresAuth ?? true;
  if (!requiresAuth) {
    return true;
  }

  await userStore.initialize();

  if (!userStore.user) {
    return {
      path: "/login",
      query: { redirect: to.fullPath },
    };
  }

  const currentRoutes = getRoutesForUser(userStore.user);
  const routesAdded = registerUserRoutes(currentRoutes);

  // 动态路由加入后重新解析原地址，使首次直达业务地址可以匹配新路由。
  if (routesAdded) {
    return { path: to.fullPath, replace: true };
  }

  // 根路径没有实际页面，进入当前用户有权限的第一个菜单。
  if (to.path === "/") {
    const firstMenuPath = currentRoutes.find(
      (route) => route.meta?.menu === true,
    )?.path;

    if (firstMenuPath) {
      return { path: firstMenuPath, replace: true };
    }

    return { path: "/404", replace: true };
  }

  // 动态路由处理完成后仍没有匹配记录，才确认目标地址不存在。
  if (!to.matched.length) {
    return {
      path: "/404",
      query: { from: to.fullPath },
      replace: true,
    };
  }

  return true;
});
