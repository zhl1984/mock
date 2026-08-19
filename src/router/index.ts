import type { Component } from "vue";
import {
  createRouter,
  createWebHistory,
  type RouteRecordNormalized,
  type RouteRecordRaw,
} from "vue-router";

import type { MemberInfo } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import {
  ApartmentOutlined,
  // AppstoreOutlined,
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
      requiresAuth: true,
      titleKey: "navigation.menus.memberManagement",
      groupKey: "navigation.groups.members",
      groupOrder: 40,
      order: 10,
      icon: TeamOutlined,
    },
  },
];

export const router = createRouter({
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
        titleKey: "navigation.pages.login",
      },
    },
    {
      path: "/404",
      name: "not-found",
      component: () => import("@/views/not-found/index.vue"),
      meta: {
        layout: "fullscreen",
        titleKey: "navigation.pages.notFound",
      },
    },
    {
      path: "/:pathMatch(.*)*",
      name: "not-found-catch-all",
      component: notFoundComponent,
      meta: {
        layout: "fullscreen",
        titleKey: "navigation.pages.notFound",
      },
    },
  ],
});

type DynamicRouteTarget = {
  fullPath: string;
  name?: string | symbol | null;
};

/** 根据当前用户返回允许动态注册的业务路由。 */
export function getRoutesForUser(user: MemberInfo | null): RouteRecordRaw[] {
  // 当前权限规则仅区分是否登录，预留此入口供后续按用户权限过滤。
  return user ? [...businessRoutes] : [];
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

/** 按侧边栏最终展示顺序返回首个可访问业务菜单路径。 */
export function getFirstMenuPath(routes: readonly MenuRoute[]): string {
  return (
    [...routes]
      .filter(
        (route) => route.meta?.layout === "main" && route.meta.menu === true,
      )
      .sort((left, right) => {
        const groupOrder =
          (left.meta?.groupOrder ?? 0) - (right.meta?.groupOrder ?? 0);

        return groupOrder || (left.meta?.order ?? 0) - (right.meta?.order ?? 0);
      })[0]?.path ?? ""
  );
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
export function registerUserRoutes(user: MemberInfo | null): boolean {
  let routesAdded = false;

  getRoutesForUser(user).forEach((route) => {
    // 路由名称是动态注册的稳定标识，避免重复导航时重复添加。
    if (route.name && !router.hasRoute(route.name)) {
      router.addRoute("home", route);
      routesAdded = true;
    }
  });

  return routesAdded;
}

/** 决定动态路由注册后是重解析原地址还是进入统一 404 页面。 */
export function getDynamicRouteNavigationTarget(
  to: DynamicRouteTarget,
  routesAdded: boolean,
) {
  // 新路由加入后必须重新解析原地址，避免继续使用注册前的通配匹配结果。
  if (routesAdded) {
    return { path: to.fullPath, replace: true };
  }

  // 动态路由处理完成后仍命中通配路由，才确认目标地址不存在。
  if (to.name === "not-found-catch-all") {
    return {
      path: "/404",
      query: { from: to.fullPath },
      replace: true,
    };
  }

  return true;
}

/** 判断地址是否属于尚未注册也需要认证的业务入口。 */
function isBusinessRoutePath(path: string): boolean {
  return businessRoutes.some(
    (route) => path === route.path || path.startsWith(`${route.path}/`),
  );
}

router.beforeEach(async (to) => {
  const userStore = useUserStore();
  await userStore.initialize();

  if (
    (to.meta.requiresAuth || isBusinessRoutePath(to.path)) &&
    !userStore.user
  ) {
    return {
      path: "/login",
      query: { redirect: to.fullPath },
    };
  }

  if (to.name === "login" && userStore.user) {
    return { path: "/" };
  }

  const routesAdded = registerUserRoutes(userStore.user);
  const dynamicNavigationTarget = getDynamicRouteNavigationTarget(
    to,
    routesAdded,
  );

  if (dynamicNavigationTarget !== true) {
    return dynamicNavigationTarget;
  }

  if (to.name === "home" && userStore.user) {
    const firstMenuPath = getFirstMenuPath(getRoutesForUser(userStore.user));

    // 没有任何有权限菜单时保留主布局，避免根路由循环重定向。
    if (firstMenuPath) {
      return { path: firstMenuPath, replace: true };
    }
  }

  return true;
});
