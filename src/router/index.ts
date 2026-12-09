import {
  createRouter,
  createWebHistory,
  type Router,
  type RouteRecordNormalized,
  type RouteRecordRaw,
  type RouteLocationNormalizedLoaded,
} from "vue-router";

import type { MemberInfo } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import { deepEach } from "@/utils/tree";
import {
  ApartmentOutlined,
  AppstoreAddOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  FolderOpenOutlined,
  SafetyCertificateOutlined,
  TagsOutlined,
  TeamOutlined,
} from "@ant-design/icons-vue";
import { toLogin } from "@/router/toLogin";

// 兼容既有业务导入；SDK 直接引用轻量模块，避免带入完整 Router 及页面依赖。
export { toLogin } from "@/router/toLogin";

export type MenuRoute = RouteRecordRaw | RouteRecordNormalized;

const memberManagementComponent = () =>
  import("@/views/member-management/index.vue");
const modelConfigComponent = () => import("@/views/model-config/index.vue");
const developmentConfigComponent = () =>
  import("@/views/development-config/index.vue");

const businessRoutes: RouteRecordRaw[] = [
  {
    path: "/scenario-search",
    name: "scenario-search",
    component: () => import("@/views/scenario-search/index.vue"),
    children: [
      {
        path: "config",
        name: "scenario-search-config",
        component: () => import("@/views/scenario-search/config/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          permissionKeys: ["scenario-search"],
          titleKey: "scenarioSearch.config",
        },
      },
      {
        path: "candidate-library",
        name: "candidate-library",
        component: () =>
          import("@/views/scenario-search/candidate-library/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          permissionKeys: ["scenario-search"],
          titleKey: "scenarioSearch.library",
        },
      },
    ],
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "scenarioSearch.title",
      groupKey: "navigation.groups.production",
      icon: FolderOpenOutlined,
    },
  },
  // 工作台展示个人工作概览，边距与项目总览一致，权限按 workbench 匹配。
  {
    path: "/workbench",
    name: "workbench",
    component: () => import("@/views/workbench/index.vue"),
    meta: {
      layout: "main",
      contentClass: "",
      menu: true,
      showPath: false,
      requiresAuth: true,
      permissionKeys: ["workbench"],
      titleKey: "navigation.menus.workbench",
      groupKey: "navigation.groups.production",
      groupOrder: 10,
      order: 10,
    },
  },
  {
    path: "/task-management",
    name: "task-management",
    component: () => import("@/views/task-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.taskManagement",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 5,
      icon: AppstoreAddOutlined,
    },
  },
  {
    path: "/task-management/:id",
    name: "task-management-project-task",
    component: () =>
      import("@/views/task-management/components/project-task.vue"),
    meta: {
      layout: "main",
      menu: false,
      developing: false,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.taskManagementProjectTask",
    },
  },
  {
    // v0.8 设计版任务详情页；任务管理-项目任务列表「标注/审核」操作进入。
    path: "/task-management/:id/task/:taskId",
    name: "task-management-task-detail",
    component: () => import("@/views/task-management/task-detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      developing: false,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.taskDetail",
    },
  },
  {
    // 审核记录页；任务详情页「审核记录」操作进入，当前为静态设计阶段（mock 数据）。
    path: "/task-management/:id/task/:taskId/review-records",
    name: "task-management-review-records",
    component: () => import("@/views/task-management/review-records/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      developing: true,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.reviewRecords",
    },
  },
  {
    path: "/project-management",
    name: "project-management",
    component: () => import("@/views/project-management/index.vue"),
    // 新建页作为模块子路由，保留列表查询状态且沿用项目管理权限。
    children: [
      {
        path: "create",
        name: "project-create",
        component: () => import("@/views/project-management/create/index.vue"),
        meta: {
          layout: "main",

          menu: false,
          permissionKeys: ["project-management"],
          requiresAuth: true,
          titleKey: "projectManagement.create.title",
        },
      },
    ],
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
    // v0.8 改造为 SALT 自主学习记录页，仅保留模型自迭代面板；由项目列表「记录」操作进入。
    path: "/project-management/:id",
    name: "project-detail",
    component: () => import("@/views/project-details/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectSaltRecord",
    },
  },
  {
    // v0.8 设计版项目详情二级页；项目列表「详情」操作进入。
    path: "/project-management/detail/:id",
    name: "project-detail-v2",
    component: () => import("@/views/project-management/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectDetail",
    },
  },
  {
    // v0.8 设计版项目任务二级页；项目列表「任务」操作进入。
    path: "/project-management/task/:id",
    name: "project-task-v2",
    component: () => import("@/views/project-management/task/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectTask",
    },
  },
  {
    // v0.8 设计版任务详情页；项目任务列表「详情」操作进入。
    path: "/project-management/task/:id/detail/:taskId",
    name: "project-task-detail-v2",
    component: () => import("@/views/project-management/task-detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.taskDetail",
    },
  },
  {
    // 审核记录页；任务详情页「审核记录」操作进入，当前为静态设计阶段（mock 数据）。
    path: "/project-management/task/:id/detail/:taskId/review-records",
    name: "project-task-review-records",
    component: () =>
      import("@/views/project-management/review-records/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.reviewRecords",
    },
  },
  {
    path: "/annotation-task",
    name: "annotation-task",
    component: () => import("@/views/annotation-task/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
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
    component: () => import("@/views/quality-task/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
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
    component: () => import("@/views/quality-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-task"],
      requiresAuth: true,
      titleKey: "navigation.pages.qualityTaskDetail",
    },
  },
  {
    path: "/dataset",
    name: "dataset",
    component: () => import("@/views/dataset/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: true,
      requiresAuth: true,
      titleKey: "navigation.menus.dataset",
      icon: DatabaseOutlined,
    },
  },
  {
    path: "/dataset/import",
    name: "dataset-import",
    component: () => import("@/views/dataset/import/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      developing: true,
      requiresAuth: true,
      permissionKeys: ["dataset"],
      titleKey: "datasetCatalog.import",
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
    path: "/dataset-management/create",
    name: "dataset-create",
    component: () => import("@/views/dataset-management/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["dataset-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.datasetCreate",
    },
  },
  {
    path: "/dataset-management/:id",
    name: "dataset-detail",
    component: () => import("@/views/dataset-management/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 详情页沿用列表页的权限键，否则动态注册时无法从菜单树匹配到该路由。
      permissionKeys: ["dataset-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.datasetDetail",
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
    path: "/development-config/annotation-type/create",
    name: "annotation-type-create",
    component: () =>
      import(
        "@/views/development-config/components/AnnotationTypeFormPage.vue"
      ),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["development-config"],
      requiresAuth: true,
      titleKey: "developmentConfig.annotationType.createModal.title",
    },
  },
  {
    path: "/development-config/annotation-type/:id/edit",
    name: "annotation-type-edit",
    component: () =>
      import(
        "@/views/development-config/components/AnnotationTypeFormPage.vue"
      ),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["development-config"],
      requiresAuth: true,
      titleKey: "developmentConfig.annotationType.editModal.title",
    },
  },
  {
    path: "/model-config",
    name: "model-config",
    component: modelConfigComponent,
    // 接入、详情和编辑作为列表子路由，返回时保留列表查询状态。
    children: [
      {
        path: "connect",
        name: "model-config-connect",
        component: () => import("@/views/model-config/AddModel.vue"),
        meta: {
          layout: "main",
          contentClass: "pd-24",
          menu: false,
          permissionKeys: ["model-config"],
          requiresAuth: true,
          titleKey: "modelConfig.connectModal.title",
        },
      },
      {
        path: ":id/edit",
        name: "model-config-edit",
        component: () => import("@/views/model-config/EditModel.vue"),
        meta: {
          layout: "main",
          contentClass: "pd-24",
          menu: false,
          permissionKeys: ["model-config"],
          requiresAuth: true,
          titleKey: "modelConfig.editModal.title",
        },
      },
      {
        path: ":id",
        name: "model-config-detail",
        component: () => import("@/views/model-config/EditModel.vue"),
        meta: {
          layout: "main",
          contentClass: "pd-24",
          menu: false,
          permissionKeys: ["model-config"],
          requiresAuth: true,
          titleKey: "modelConfig.pages.detail",
        },
      },
    ],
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
    path: "/prompt-template",
    name: "prompt-template",
    component: () => import("@/views/prompt-template/index.vue"),
    children: [
      {
        path: "create",
        name: "prompt-template-create",
        component: () => import("@/views/prompt-template/detail/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          developing: true,
          permissionKeys: ["prompt-template"],
          titleKey: "promptTemplate.createTitle",
        },
      },
      {
        path: ":id/edit",
        name: "prompt-template-edit",
        component: () => import("@/views/prompt-template/detail/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          developing: true,
          permissionKeys: ["prompt-template"],
          titleKey: "promptTemplate.editTitle",
        },
      },
      {
        path: ":id/view",
        name: "prompt-template-view",
        component: () => import("@/views/prompt-template/view/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          developing: true,
          permissionKeys: ["prompt-template"],
          titleKey: "promptTemplate.viewTitle",
        },
      },
    ],
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "promptTemplate.title",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 32,
      icon: CodeOutlined,
      developing: true,
    },
  },
  {
    path: "/label-template",
    name: "label-template",
    component: () => import("@/views/label-template/index.vue"),
    children: [
      {
        path: "create",
        name: "label-template-create",
        component: () => import("@/views/label-template/create/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          permissionKeys: ["label-template"],
          titleKey: "labelTemplate.create.title",
        },
      },
      {
        path: ":id/edit",
        name: "label-template-edit",
        component: () => import("@/views/label-template/edit/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          requiresAuth: true,
          permissionKeys: ["label-template"],
          titleKey: "labelTemplate.editTitle",
          contentClass: "pd-24",
        },
      },
    ],
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "labelTemplate.title",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 31,
      icon: TagsOutlined,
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
    path: "/rule-center/create",
    name: "rule-create",
    component: () => import("@/views/rule-center/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "navigation.pages.ruleCreate",
    },
  },
  {
    path: "/rule-center/:id/view",
    name: "rule-view",
    component: () => import("@/views/rule-center/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "navigation.pages.ruleView",
    },
  },
  {
    path: "/rule-center/:id/edit",
    name: "rule-edit",
    component: () => import("@/views/rule-center/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "navigation.pages.ruleEdit",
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
    path: "/quality-plan/create",
    name: "quality-plan-create",
    component: () => import("@/views/quality-plan/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
      requiresAuth: true,
      titleKey: "navigation.pages.qualityPlanCreate",
    },
  },
  {
    path: "/quality-plan/:id/view",
    name: "quality-plan-view",
    component: () => import("@/views/quality-plan/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
      requiresAuth: true,
      titleKey: "navigation.pages.qualityPlanView",
    },
  },
  {
    path: "/quality-plan/:id/edit",
    name: "quality-plan-edit",
    component: () => import("@/views/quality-plan/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
      requiresAuth: true,
      titleKey: "navigation.pages.qualityPlanEdit",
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
    path: "/scenario-config/create",
    name: "scenario-create",
    component: () => import("@/views/scenario-config/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "navigation.pages.scenarioCreate",
    },
  },
  {
    path: "/scenario-config/:id",
    name: "scenario-detail",
    component: () => import("@/views/scenario-config/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "navigation.pages.scenarioView",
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
    path: "/member-management/create",
    name: "member-create",
    component: () => import("@/views/member-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["member-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.memberCreate",
    },
  },
  {
    path: "/member-management/:id/edit",
    name: "member-edit",
    component: () => import("@/views/member-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["member-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.memberEdit",
    },
  },
  {
    path: "/group-management",
    name: "group-management",
    component: () => import("@/views/group-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      permissionKeys: ["group-management"],
      titleKey: "navigation.menus.groupManagement",
      groupKey: "navigation.groups.members",
      groupOrder: 40,
      order: 20,
      icon: ApartmentOutlined,
    },
  },
  {
    path: "/group-management/create",
    name: "group-create",
    component: () => import("@/views/group-management/editor/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["group-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.groupCreate",
    },
  },
  {
    path: "/group-management/:id/edit",
    name: "group-edit",
    component: () => import("@/views/group-management/editor/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["group-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.groupEdit",
    },
  },
  {
    path: "/role-management",
    name: "role-management",
    component: () => import("@/views/role-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      developing: false,
      requiresAuth: true,
      permissionKeys: ["permission-management"],
      titleKey: "navigation.menus.roleManagement",
      groupKey: "navigation.groups.members",
      groupOrder: 40,
      order: 30,
      icon: SafetyCertificateOutlined,
    },
  },
  {
    path: "/role-management/create",
    name: "role-create",
    component: () => import("@/views/role-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["permission-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.roleCreate",
    },
  },
  {
    path: "/role-management/:id/edit",
    name: "role-edit",
    component: () => import("@/views/role-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["permission-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.roleEdit",
    },
  },
  {
    path: "/merchant-management",
    name: "merchant-management",
    component: () => import("@/views/merchant-management/index.vue"),
    // 商户二级页面随现有模块注册，父列表保留查询状态。
    children: [
      {
        path: "create",
        name: "merchant-create",
        component: () => import("@/views/merchant-management/detail/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          titleKey: "merchantManagement.modal.title.create",
        },
      },
      {
        path: ":id/view",
        name: "merchant-view",
        component: () => import("@/views/merchant-management/detail/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          titleKey: "merchantManagement.modal.title.view",
        },
      },
      {
        path: ":id/edit",
        name: "merchant-edit",
        component: () => import("@/views/merchant-management/detail/index.vue"),
        meta: {
          layout: "main",
          menu: false,
          titleKey: "merchantManagement.modal.title.edit",
        },
      },
    ],
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.merchantManagement",
      // 子路由继承内容留白，使商户列表与表单页面保持一致。
      contentClass: "pd-24",
      groupKey: "navigation.groups.merchant",
      groupOrder: 50,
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
      developing: false,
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
      developing: false,
      requiresAuth: true,
      // 与 /users/me 菜单中的数据总览权限键匹配。
      permissionKeys: ["executive-dashboard"],
      titleKey: "navigation.menus.executiveDashboard",
      groupKey: "navigation.groups.overview",
      groupOrder: 10,
      order: 1,
      icon: BarChartOutlined,
    },
  },
  {
    path: "/project-overview",
    name: "project-overview",
    component: () => import("@/views/project-overview/index.vue"),
    meta: {
      layout: "main",
      contentClass: "",
      menu: true,
      showPath: false,
      developing: false,
      requiresAuth: true,
      permissionKeys: ["project-overview"],
      titleKey: "navigation.menus.executiveProjectOverview",
      groupKey: "navigation.groups.overview",
      groupOrder: 10,
      order: 2,
    },
  },
];

export const router: Router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/tool/dynamic-form",
      name: "embedded-dynamic-form",
      component: () => import("@/views/dynamic-form/index.vue"),
      meta: {
        layout: "fullscreen",
        menu: false,
        requiresAuth: false,
        showPath: false,
        titleKey: "navigation.pages.dynamicForm",
      },
    },
    {
      path: "/tool/quality-comment",
      name: "embedded-quality-comment",
      component: () => import("@/views/quality-comment/index.vue"),
      meta: {
        layout: "fullscreen",
        menu: false,
        requiresAuth: false,
        showPath: false,
        titleKey: "navigation.pages.qualityComment",
      },
    },
    {
      path: "/scenario-iframe/:scenarioType/:taskId/:itemId",
      name: "scenario-iframe",
      component: () => import("@/views/scenario-iframe/index.vue"),
      meta: {
        layout: "fullscreen",
        menu: false,
        requiresAuth: true,
        showPath: false,
        titleKey: "navigation.pages.scenarioIframe",
      },
    },
    {
      path: "/scenario-iframe-test/:scenarioType",
      name: "scenario-iframe-test",
      component: () => import("@/views/scenario-iframe/test/index.vue"),
      meta: {
        layout: "fullscreen",
        menu: false,
        requiresAuth: true,
        showPath: false,
        titleKey: "scenarioWorkbench.title",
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
      path: "/admin/login",
      name: "admin-login",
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

export function getPermissionKeys(
  route: Pick<MenuRoute | RouteLocationNormalizedLoaded, "meta" | "name">,
): string[] {
  if (!route) return [];
  return route.meta?.permissionKeys ?? (route.name ? [String(route.name)] : []);
}

/** 按后端菜单权限筛选业务路由；开发环境额外放行显式标记的在建路由。 */
export function getRoutes(
  menuTree: MemberInfo["menuTree"] | null,
  userType?: MemberInfo["userType"],
): RouteRecordRaw[] {
  if (!menuTree) {
    return [];
  }

  const routeMap = new Map<string, RouteRecordRaw[]>();
  businessRoutes.forEach((route) => {
    /* 判断布局 */
    if (userType === "EXPERT_CLOUD") {
      route.meta = { ...(route.meta || {}), layout: "external" };
    }
    const keys = route.meta?.permissionKeys ?? [String(route.name)];
    keys.forEach((key) => {
      routeMap.set(key, (routeMap.get(key) || []).concat(route));
    });
  });
  const routes: RouteRecordRaw[] = [];
  deepEach(menuTree, (item) => {
    // 不用区分类型，只要能匹配上就视为有效
    // 所以 permissionKey 要唯一
    // 设计理由：menuType 3 设计上是button，但也可能是路由的吐口的button
    if (item.permissionKey) {
      routes.push(...(routeMap.get(item.permissionKey) ?? []));
    }
  });
  // 开发入口仍在登录守卫之后注册，不改变 Cookie 会话和接口鉴权。
  if (import.meta.env.DEV) {
    routes.push(
      ...businessRoutes.filter((route) => route.meta?.developing === true),
    );
  }
  // 同一路由可能同时获得后端授权与开发放行，只需注册一次。
  return [...new Set(routes)];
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
      router.addRoute(route);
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
    return toLogin(to.fullPath);
  }

  const currentRoutes = getRoutes(userStore.menus, userStore.user.userType);
  const routesAdded = registerUserRoutes(currentRoutes);

  // 动态路由加入后重新解析原地址，使首次直达业务地址可以匹配新路由。
  if (routesAdded) {
    return {
      ...to,
      replace: true,
    };
  }

  // 根路径没有实际页面，进入当前用户有权限的第一个菜单。
  const firstMenuPath = currentRoutes.find(
    (route) => route.meta?.menu === true,
  )?.path;

  // 根路径没有实际页面，进入当前用户有权限的第一个菜单。
  // 如果找不到也兜底去第一个菜单吧。
  if (firstMenuPath && (to.path === "/" || !to.matched.length)) {
    return { path: firstMenuPath, replace: true };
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
