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
  SearchOutlined,
  AppstoreOutlined,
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
import { LOGIN_PLATFORM } from "@/constants/storage";

export type MenuRoute = RouteRecordRaw | RouteRecordNormalized;

const memberManagementComponent = () =>
  import("@/views/member-management/index.vue");
const modelConfigComponent = () => import("@/views/model-config/index.vue");
const developmentConfigComponent = () =>
  import("@/views/development-config/index.vue");
const imageAnnotationWorkbenchComponent = () =>
  import("@/views/image-annotation-workbench/index.vue");
const pointCloudDesignerComponent = () =>
  import("@/views/point-cloud-designer/index.vue");

const businessRoutes: RouteRecordRaw[] = [
  {
    path: "/uitool/lane-line-designer",
    name: "lane-line-designer",
    component: () => import("@/views/lane-line-designer/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["project-management", "task-management"],
      requiresAuth: true,
      titleKey: "laneLineProject.workbenchTitle",
    },
  },
  {
    path: "/uitool/medical-annotation",
    name: "medical-annotation-workbench",
    component: () => import("@/views/medical-annotation-workbench/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["project-management", "task-management"],
      requiresAuth: true,
      titleKey: "medicalWorkbench.title",
      openInNewTab: true,
    },
  },
  {
    path: "/scene-search",
    name: "scene-search",
    component: () => import("@/views/semantic-search/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "semanticSearch.title",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 61,
      icon: SearchOutlined,
    },
  },
  {
    path: "/semantic-candidates",
    name: "semantic-candidates",
    component: () => import("@/views/semantic-candidates/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["scene-search"],
      titleKey: "semanticSearch.candidates",
      groupKey: "navigation.groups.configuration",
      groupOrder: 30,
      order: 62,
    },
  },
  {
    path: "/semantic-candidates/create",
    name: "semantic-candidates-create",
    component: () => import("@/views/semantic-candidates/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["scene-search"],
      titleKey: "semanticSearch.generate",
    },
  },
  {
    path: "/search-settings",
    name: "search-settings",
    component: () => import("@/views/search-settings/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["search-settings"],
      requiresAuth: true,
      titleKey: "semanticSearch.searchConfiguration",
    },
  },

  {
    path: "/uitool/vla-annotation",
    name: "vla-annotation-workbench",
    component: () => import("@/views/vla-annotation-workbench/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["project-management", "task-management"],
      requiresAuth: true,
      titleKey: "vlaWorkbench.title",
    },
  },
  {
    path: "/uitool/embodied-annotation",
    name: "embodied-annotation-workbench",
    component: () => import("@/views/embodied-annotation-workbench/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["project-management", "task-management"],
      requiresAuth: true,
      titleKey: "embodiedWorkbench.title",
    },
  },
  {
    path: "/uitool/image-annotation",
    name: "image-annotation-workbench",
    component: imageAnnotationWorkbenchComponent,
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["image-annotation-workbench"],
      requiresAuth: true,
      titleKey: "navigation.menus.imageAnnotationWorkbench",
      groupKey: "navigation.groups.designers",
      groupOrder: 15,
      order: 1,
      icon: CodeOutlined,
      openInNewTab: true,
    },
  },
  {
    path: "/uitool/llm-image-annotation",
    name: "llm-image-annotation-workbench",
    component: () => import("@/views/llm-image-annotation-workbench/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["image-annotation-workbench"],
      requiresAuth: true,
      titleKey: "llmImageWorkbench.workbenchTitle",
    },
  },
  {
    path: "/uitool/image-annotation-quality",
    name: "image-annotation-quality",
    component: imageAnnotationWorkbenchComponent,
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["image-annotation-workbench"],
      requiresAuth: true,
      titleKey: "navigation.menus.imageAnnotationWorkbench",
    },
  },
  {
    path: "/uitool/point-cloud-designer",
    name: "point-cloud-designer",
    component: pointCloudDesignerComponent,
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["point-cloud-designer"],
      requiresAuth: true,
      titleKey: "navigation.menus.pointCloudDesigner",
      groupKey: "navigation.groups.designers",
      groupOrder: 15,
      order: 2,
      icon: CodeOutlined,
      openInNewTab: true,
    },
  },
  {
    path: "/workbench",
    name: "workbench",
    component: () => import("@/views/operator-workbench/index.vue"),
    meta: {
      layout: "main",
      // 页面自身提供顶部留白，外层仅保留原水平与底部边距。
      contentClass: "pd-x-24 pd-b-24",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.workbench",
      groupKey: "navigation.groups.production",
      groupOrder: 20,
      order: 5,
      icon: AppstoreOutlined,
    },
  },
  {
    path: "/project-management",
    name: "project-management",
    component: () => import("@/views/project-management/index.vue"),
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
    path: "/project-management/create",
    name: "project-create",
    component: () => import("@/views/project-management/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "projectManagement.createPage.title",
    },
  },
  {
    path: "/project-management/:id",
    name: "project-detail",
    component: () => import("@/views/project-details/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectDetail",
    },
  },
  {
    path: "/project-management/:id/tasks",
    name: "project-management-tasks",
    component: () =>
      import("@/views/project-management/project-tasks/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectTasks",
    },
  },
  {
    path: "/project-management/:id/salt-records",
    name: "project-salt-records",
    component: () =>
      import("@/views/project-management/salt-records/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "projectManagement.saltRecords.title",
      contentClass: "pd-24",
    },
  },
  {
    path: "/project-management/:id/salt-visualization",
    name: "project-salt-visualization",
    component: () =>
      import("@/views/project-management/salt-visualization/index.vue"),
    meta: {
      layout: "fullscreen",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "projectManagement.saltVisualization.pageTitle",
    },
  },
  {
    path: "/project-management/:projectId/tasks/:taskId/annotation",
    name: "project-management-task-annotation-detail",
    component: () => import("@/views/annotation-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.annotationTaskDetail",
    },
  },
  {
    path: "/project-management/:projectId/tasks/:taskId/review",
    name: "project-management-task-review-detail",
    component: () => import("@/views/annotation-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.reviewTaskDetail",
    },
  },
  {
    path: "/project-management/:projectId/tasks/:taskId/review-records",
    name: "project-management-task-review-records",
    component: () => import("@/views/annotation-task/review-records/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.reviewRecords",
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
      order: 15,
      icon: AppstoreAddOutlined,
    },
  },
  {
    path: "/task-management/:id/tasks",
    name: "project-tasks",
    component: () => import("@/views/task-management/project-tasks/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.projectTasks",
    },
  },
  {
    path: "/task-management/:projectId/tasks/:taskId/annotation",
    name: "project-task-annotation-detail",
    component: () => import("@/views/annotation-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.annotationTaskDetail",
    },
  },
  {
    path: "/task-management/:projectId/tasks/:taskId/review",
    name: "project-task-review-detail",
    component: () => import("@/views/annotation-task/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["task-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.reviewTaskDetail",
    },
  },
  {
    path: "/task-management/:projectId/tasks/:taskId/review-records",
    name: "project-task-review-records",
    component: () => import("@/views/annotation-task/review-records/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["task-management"],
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
    name: "dataset-management-create",
    component: () => import("@/views/dataset-management/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 二级页面沿用列表页的权限键，动态注册时从菜单树匹配。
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
    path: "/dataset-management/:id/videos/:videoId/frames",
    name: "dataset-video-frames",
    component: () => import("@/views/dataset-management/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["dataset-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.datasetVideoFrames",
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
      titleKey: "navigation.menus.modelManagement",
      groupKey: "navigation.groups.merchant",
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
      groupKey: "navigation.groups.configurationManagement",
      groupOrder: 45,
      order: 30,
      icon: TagsOutlined,
    },
  },
  {
    path: "/prompt-templates",
    name: "prompt-templates",
    component: () => import("@/views/prompt-templates/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "promptTemplates.title",
      groupKey: "navigation.groups.configurationManagement",
      groupOrder: 45,
      order: 31,
      icon: TagsOutlined,
    },
  },
  {
    path: "/prompt-templates/create",
    name: "prompt-templates-create",
    component: () => import("@/views/prompt-templates/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["prompt-templates"],
      requiresAuth: true,
      titleKey: "promptTemplates.create",
    },
  },
  {
    path: "/prompt-templates/:id/edit",
    name: "prompt-templates-edit",
    component: () => import("@/views/prompt-templates/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["prompt-templates"],
      requiresAuth: true,
      titleKey: "promptTemplates.editTitle",
    },
  },
  {
    path: "/prompt-templates/:id",
    name: "prompt-templates-detail",
    component: () => import("@/views/prompt-templates/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["prompt-templates"],
      requiresAuth: true,
      titleKey: "promptTemplates.viewTitle",
    },
  },
  {
    path: "/label-management/create",
    name: "label-management-create",
    component: () => import("@/views/label-management/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["label-management"],
      requiresAuth: true,
      titleKey: "labelManagement.templateCreate.title",
    },
  },
  {
    path: "/label-management/:id",
    name: "label-management-detail",
    component: () => import("@/views/label-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["label-management"],
      requiresAuth: true,
      titleKey: "labelManagement.templateForm.title.view",
    },
  },
  {
    path: "/label-management/:id/edit",
    name: "label-management-edit",
    component: () => import("@/views/label-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["label-management"],
      requiresAuth: true,
      titleKey: "labelManagement.templateForm.title.edit",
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
      titleKey: "navigation.menus.ruleManagement",
      groupKey: "navigation.groups.configurationManagement",
      groupOrder: 45,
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
      groupKey: "navigation.groups.configurationManagement",
      groupOrder: 45,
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
    path: "/scenario-config/create",
    name: "scenario-create",
    component: () => import("@/views/scenario-config/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "scenarioConfig.actions.create",
    },
  },
  {
    path: "/scenario-config/:id/edit",
    name: "scenario-edit",
    component: () => import("@/views/scenario-config/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "scenarioConfig.actions.editScene",
    },
  },
  {
    path: "/scenario-config/:id/:module(assets|workflows|models|evaluations|projects|tasks)?",
    name: "scenario-detail",
    component: () => import("@/views/scenario-config/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "scenarioWorkbench.sceneDetail",
    },
  },
  {
    path: "/scenario-config/:id/workflows/3d-detection-production",
    name: "scenario-workflow-builder",
    component: () => import("@/views/scenario-config/detail/builder/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["scenario-config"],
      requiresAuth: true,
      titleKey: "scenarioWorkbench.workflows",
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
    path: "/merchant-management",
    name: "merchant-management",
    component: () => import("@/views/merchant-management/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "navigation.menus.merchantManagement",
      groupKey: "navigation.groups.merchant",
      groupOrder: 50,
      order: 10,
      icon: TeamOutlined,
    },
  },
  {
    path: "/model-config/create",
    name: "model-config-create",
    component: () => import("@/views/model-config/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["model-config"],
      requiresAuth: true,
      titleKey: "modelConfig.addModel",
    },
  },
  {
    path: "/model-config/:id/edit",
    name: "model-config-edit",
    component: () => import("@/views/model-config/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["model-config"],
      requiresAuth: true,
      titleKey: "modelConfig.editModal.title",
    },
  },
  {
    path: "/model-config/:id",
    name: "model-config-detail",
    component: () => import("@/views/model-config/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["model-config"],
      requiresAuth: true,
      titleKey: "modelConfig.editModal.viewTitle",
    },
  },
  {
    path: "/rule-center/:id/edit",
    name: "rule-center-edit",
    component: () => import("@/views/rule-center/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "ruleCenter.modal.edit.title",
    },
  },
  {
    path: "/rule-center/:id",
    name: "rule-center-detail",
    component: () => import("@/views/rule-center/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "ruleCenter.modal.view.title",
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
      titleKey: "qualityPlan.modal.editTitle",
    },
  },
  {
    path: "/quality-plan/:id",
    name: "quality-plan-detail",
    component: () => import("@/views/quality-plan/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
      requiresAuth: true,
      titleKey: "qualityPlan.modal.viewTitle",
    },
  },
  {
    path: "/rule-center/create",
    name: "rule-center-create",
    component: () => import("@/views/rule-center/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["rule-center"],
      requiresAuth: true,
      titleKey: "ruleCenter.actions.create",
    },
  },
  {
    path: "/quality-plan/create",
    name: "quality-plan-create",
    component: () => import("@/views/quality-plan/create/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
      requiresAuth: true,
      titleKey: "qualityPlan.actions.create",
    },
  },
  {
    path: "/ops-workflows",
    name: "ops-workflows",
    component: () => import("@/views/ops-workflows/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "opsWorkflows.title",
    },
  },
  {
    path: "/system-settings",
    name: "system-settings",
    component: () => import("@/views/system-settings/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "systemSettings.title",
    },
  },
  {
    path: "/ops-workflows/create",
    name: "ops-workflows-create",
    component: () => import("@/views/ops-workflows/editor/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["ops-workflows"],
      titleKey: "opsWorkflows.createTitle",
    },
  },
  {
    path: "/ops-workflows/:id/edit",
    name: "ops-workflows-edit",
    component: () => import("@/views/ops-workflows/editor/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["ops-workflows"],
      titleKey: "opsWorkflows.editTitle",
    },
  },
  {
    path: "/platform-datasets",
    name: "platform-datasets",
    component: () => import("@/views/platform-datasets/index.vue"),
    meta: {
      layout: "main",
      menu: true,
      requiresAuth: true,
      titleKey: "platformDatasets.title",
    },
  },
  {
    path: "/platform-datasets/import",
    name: "platform-datasets-import",
    component: () => import("@/views/platform-datasets/import/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["platform-datasets"],
      titleKey: "platformDatasets.importTitle",
    },
  },
  {
    path: "/platform-datasets/:id",
    name: "platform-datasets-detail",
    component: () => import("@/views/platform-datasets/detail/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      requiresAuth: true,
      permissionKeys: ["platform-datasets"],
      titleKey: "platformDatasets.detailTitle",
    },
  },
  {
    path: "/merchant-management/create",
    name: "merchant-management-create",
    component: () => import("@/views/merchant-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 二级页面沿用列表页的权限键，动态注册时从菜单树匹配。
      permissionKeys: ["merchant-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.merchantCreate",
    },
  },
  {
    path: "/merchant-management/:id/edit",
    name: "merchant-management-edit",
    component: () => import("@/views/merchant-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["merchant-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.merchantEdit",
    },
  },
  {
    path: "/merchant-management/:id",
    name: "merchant-management-detail",
    component: () => import("@/views/merchant-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["merchant-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.merchantDetail",
    },
  },
  {
    path: "/member-management/create",
    name: "member-management-create",
    component: () => import("@/views/member-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 二级页面沿用列表页的权限键，动态注册时从菜单树匹配。
      permissionKeys: ["member-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.memberCreate",
    },
  },
  {
    path: "/group-management/create",
    name: "group-management-create",
    component: () => import("@/views/group-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["group-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.groupCreate",
    },
  },
  {
    path: "/role-management/create",
    name: "role-management-create",
    component: () => import("@/views/role-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 角色列表使用 permission-management 权限键，二级页面保持一致。
      permissionKeys: ["permission-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.roleCreate",
    },
  },
  {
    path: "/member-management/:id/edit",
    name: "member-management-edit",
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
    path: "/group-management/:id/edit",
    name: "group-management-edit",
    component: () => import("@/views/group-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      permissionKeys: ["group-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.groupEdit",
    },
  },
  {
    path: "/role-management/:id/edit",
    name: "role-management-edit",
    component: () => import("@/views/role-management/form/index.vue"),
    meta: {
      layout: "main",
      menu: false,
      // 角色列表使用 permission-management 权限键，二级页面保持一致。
      permissionKeys: ["permission-management"],
      requiresAuth: true,
      titleKey: "navigation.pages.roleEdit",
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
      order: 50,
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
      titleKey: "navigation.menus.projectOverview",
      groupKey: "navigation.groups.overview",
      groupOrder: 10,
      order: 2,
      icon: BarChartOutlined,
    },
  },
  {
    path: "/work-overview",
    name: "work-overview",
    component: () => import("@/views/work-overview/index.vue"),
    meta: {
      layout: "main",
      contentClass: "",
      menu: false,
      showPath: false,
      developing: false,
      requiresAuth: true,
      titleKey: "navigation.menus.workOverview",
      groupKey: "navigation.groups.overview",
      groupOrder: 10,
      order: 3,
      icon: BarChartOutlined,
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

let loginRedirectPromise: Promise<void> | null = null;

/** 跳转到对应平台的登录页，并保留安全的站内返回地址。 */
export async function toLogin(toFullPath?: string): Promise<void> {
  if (loginRedirectPromise) {
    await loginRedirectPromise;
    return;
  }

  loginRedirectPromise = redirectToLogin(toFullPath);
  try {
    await loginRedirectPromise;
  } finally {
    loginRedirectPromise = null;
  }
}

/** 执行单次登录页整页跳转，供并发失效请求共享并销毁内存状态。 */
async function redirectToLogin(toFullPath?: string): Promise<void> {
  const platform = window.sessionStorage.getItem(LOGIN_PLATFORM);
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const currentRoute = router.resolve(currentPath);

  if (currentRoute.name === "login" || currentRoute.name === "admin-login") {
    return;
  }

  const loginLocation = router.resolve({
    name: platform === "2" ? "admin-login" : "login",
    query: { redirect: toFullPath || currentPath },
  });

  // 通过整页刷新重建 Vue/Pinia 实例，统一清理所有会话级 Store 缓存。
  window.location.replace(loginLocation.href);
}

export function getPermissionKeys(
  route: Pick<MenuRoute | RouteLocationNormalizedLoaded, "meta" | "name">,
): string[] {
  if (!route) return [];
  return route.meta?.permissionKeys ?? (route.name ? [String(route.name)] : []);
}

/** 根据当前用户返回允许动态注册的业务路由。 */
export function getRoutes(
  menuTree: MemberInfo["menuTree"] | null,
): RouteRecordRaw[] {
  if (!menuTree) {
    return [];
  }

  const routeMap = new Map<string, RouteRecordRaw[]>();
  businessRoutes.forEach((route) => {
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
  return routes;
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
      // 全屏工作台不能挂到主布局下，否则会错误渲染全局侧栏和顶栏。
      if (route.meta?.layout === "fullscreen") {
        router.addRoute(route);
      } else {
        router.addRoute("home", route);
      }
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

  const currentRoutes = getRoutes(userStore.menus);
  const routesAdded = registerUserRoutes(currentRoutes);

  // 重新匹配动态路由时显式保留查询与锚点，工作台首开不能丢失任务/样本上下文。
  if (routesAdded) {
    return { path: to.path, query: to.query, hash: to.hash, replace: true };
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
