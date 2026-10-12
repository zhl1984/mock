<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance, TreeProps } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { getRoleListApi, getRolePermissionsApi } from "@/api/member-management";
import { MENU_TREE } from "@/router/menuTree";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

/** 菜单树节点的页面内类型描述，与 router/menuTree.ts 的数据结构一致。 */
interface MenuTreeNode {
  id: number;
  parentId: number;
  menuName: string;
  menuType: number;
  permissionKey: string;
  children: MenuTreeNode[];
}

interface PermissionItem {
  key: string;
  titleKey: string;
}

interface PermissionGroup {
  key: string;
  titleKey: string;
  items: PermissionItem[];
}

type CheckedTreeKeys = Parameters<NonNullable<TreeProps["onCheck"]>>[0];

const WORKBENCH_PERMISSION_KEY = "work-overview";

/** 顶级菜单组标题的国际化键映射。 */
const GROUP_TITLE_KEYS: Record<string, string> = {
  dashboard: "navigation.groups.overview",
  config: "navigation.groups.configuration",
  "configuration-management": "navigation.groups.configurationManagement",
  project: "navigation.groups.production",
  "production-center": "navigation.groups.production",
  "system-management": "navigation.groups.merchant",
  designers: "navigation.groups.designers",
  member: "navigation.groups.members",
  merchant: "navigation.groups.merchant",
};

/** 各菜单 permissionKey 对应的标题国际化键映射。 */
const MENU_TITLE_KEYS: Record<string, string> = {
  workbench: "navigation.menus.workbench",
  "executive-dashboard": "navigation.menus.executiveDashboard",
  "project-overview": "navigation.menus.projectOverview",
  "work-overview": "navigation.menus.workbench",
  "scene-dashboard": "navigation.menus.sceneDashboard",
  "scenario-config": "navigation.menus.scenarioConfig",
  "label-management": "navigation.menus.labelManagement",
  "model-config": "navigation.menus.modelManagement",
  "rule-center": "navigation.menus.ruleManagement",
  "quality-plan": "navigation.menus.qualityPlan",
  "development-config": "navigation.menus.developmentConfig",
  "project-management": "navigation.menus.projectManagement",
  "task-management": "navigation.menus.taskManagement",
  "dataset-management": "navigation.menus.datasetManagement",
  "member-management": "navigation.menus.memberManagement",
  "group-management": "navigation.menus.groupManagement",
  "permission-management": "navigation.menus.roleManagement",
  "merchant-management": "navigation.menus.merchantManagement",
  "image-annotation-workbench": "navigation.menus.imageAnnotationWorkbench",
  "point-cloud-designer": "navigation.menus.pointCloudDesigner",
};

/** 将菜单树展开为权限项；仅收录页面级菜单（menuType 2），按钮级权限不进入功能权限分配。 */
function collectItems(nodes: MenuTreeNode[]): PermissionItem[] {
  const items: PermissionItem[] = [];
  nodes.forEach((node) => {
    const titleKey = MENU_TITLE_KEYS[node.permissionKey];
    if (node.menuType === 2 && titleKey) {
      items.push({ key: node.permissionKey, titleKey });
    }
    items.push(...collectItems(node.children));
  });
  return items;
}

/** 权限组数据源：工作总览在权限配置中以“工作台”展示，并移至生产中心首位。 */
const permissionGroups: PermissionGroup[] = (
  MENU_TREE as readonly MenuTreeNode[]
).map((group) => {
  const items = collectItems(group.children).filter(
    (item) => item.key !== WORKBENCH_PERMISSION_KEY,
  );
  if (group.permissionKey === "production-center") {
    items.unshift({
      key: WORKBENCH_PERMISSION_KEY,
      titleKey: MENU_TITLE_KEYS[WORKBENCH_PERMISSION_KEY],
    });
  }
  return {
    key: group.permissionKey,
    titleKey: GROUP_TITLE_KEYS[group.permissionKey] ?? "",
    items,
  };
});

/** 从权限树节点中收集页面级菜单 permissionKey，用于编辑回填。 */
function collectMenuKeys(nodes: MenuTreeNode[]): string[] {
  const keys: string[] = [];
  nodes.forEach((node) => {
    if (node.menuType === 2) keys.push(node.permissionKey);
    keys.push(...collectMenuKeys(node.children));
  });
  return keys;
}

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 由路由名称推导页面模式，两条路由共用本组件。 */
const mode = computed(() =>
  route.name === "role-management-create" ? "create" : "edit",
);

/** 编辑模式按路由参数定位角色；非法主键直接进入失败态。 */
const roleId = computed<number | null>(() => {
  if (mode.value === "create") return null;
  const parsed = Number(route.params.id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const loading = ref(false);
const loadFailed = ref(false);
const formRef = ref<FormInstance>();
const activeTab = ref("feature");

/** 角色表单；功能权限以 permissionKey 集合承载。 */
const form = reactive({
  name: "",
  remark: "",
});
const selectedKeys = ref<string[]>([]);
const expandedKeys = permissionGroups.map((group) => group.key);
const permissionItemKeys = new Set(
  permissionGroups.flatMap((group) => group.items.map((item) => item.key)),
);

/** 将权限分组转换为 Ant Design 树节点，并在语言切换后同步标题。 */
const permissionTreeData = computed(() =>
  permissionGroups.map((group) => ({
    key: group.key,
    title: t(group.titleKey),
    children: group.items.map((item) => ({
      key: item.key,
      title: t(item.titleKey),
    })),
  })),
);

/** 表单校验规则。 */
const rules = computed(() => ({
  name: [
    { required: true, message: t("roleManagement.createPage.requiredName") },
  ],
}));

/** 判断分组是否已选中全部二级权限，用于生成受控树的父节点状态。 */
function isGroupChecked(group: PermissionGroup): boolean {
  const keys = group.items.map((item) => item.key);
  return (
    keys.length > 0 && keys.every((key) => selectedKeys.value.includes(key))
  );
}

/** 树组件的勾选集合包含完整选中的父节点，页面提交时仍只保留菜单权限键。 */
const treeCheckedKeys = computed(() => [
  ...selectedKeys.value,
  ...permissionGroups
    .filter((group) => isGroupChecked(group))
    .map((group) => group.key),
]);

/** 接收树的父子联动结果，过滤掉仅用于展示层级的一级分组键。 */
function handlePermissionCheck(checkedKeys: CheckedTreeKeys): void {
  const keys = Array.isArray(checkedKeys) ? checkedKeys : checkedKeys.checked;
  selectedKeys.value = keys
    .map(String)
    .filter((key) => permissionItemKeys.has(key));
}

/** 返回角色列表页。 */
function handleBack(): void {
  void router.push({ name: "role-management" });
}

/** 编辑模式加载角色基础信息与菜单权限树并回填。 */
async function load(): Promise<void> {
  if (mode.value === "create" || roleId.value === null) {
    if (mode.value === "edit" && roleId.value === null) {
      loadFailed.value = true;
    }
    return;
  }
  loading.value = true;
  loadFailed.value = false;
  try {
    const roles = await getRoleListApi();
    const role = roles.find((item) => item.id === roleId.value) ?? null;
    if (!role) {
      loadFailed.value = true;
      return;
    }
    form.name = role.roleName;
    form.remark = role.description ?? "";
    const permissions = await getRolePermissionsApi(roleId.value);
    const grantedKeys = new Set(collectMenuKeys(permissions.menuTree));
    const loadedKeys = permissionGroups
      .flatMap((group) => group.items.map((item) => item.key))
      .filter((key) => grantedKeys.has(key));
    selectedKeys.value = loadedKeys;
  } catch {
    loadFailed.value = true;
    message.error(t("roleManagement.feedback.actionUnavailable"));
  } finally {
    loading.value = false;
  }
}

/**
 * 提交新增或编辑角色。
 * TODO: 后端暂未提供角色创建与更新接口，接口就绪后在此提交 name/remark 与 selectedKeys。
 */
function handleSubmit(): void {
  void formRef.value
    ?.validate()
    .then(() => {
      message.warning(t("roleManagement.createPage.submitUnavailable"));
    })
    .catch(() => {
      // 校验失败时由表单项展示字段级错误信息。
    });
}

/** 定制主布局面包屑：角色权限 > 当前页面标题。 */
function syncBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/role-management",
      title: t("navigation.menus.roleManagement"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);
}

const pageTitleKey = computed(() =>
  mode.value === "create"
    ? "navigation.pages.roleCreate"
    : "navigation.pages.roleEdit",
);

onMounted(() => {
  syncBreadcrumb();
  void load();
});

// 两条路由复用同一组件且布局 router-view 未加 key，路由变化时需重新同步。
watch(
  () => route.fullPath,
  () => {
    syncBreadcrumb();
    void load();
  },
);
</script>

<template>
  <main class="role-form-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('roleManagement.feedback.actionUnavailable')"
    >
      <template #extra>
        <a-button @click="handleBack">{{
          t("roleManagement.createPage.cancel")
        }}</a-button>
      </template>
    </a-result>
    <template v-else>
      <DmAppFormPageShell>
        <a-spin :spinning="loading">
          <a-form
            ref="formRef"
            class="app-form-page-form"
            :model="form"
            :rules="rules"
            layout="vertical"
            autocomplete="off"
          >
            <a-form-item
              name="name"
              :label="t('roleManagement.createPage.name')"
              required
            >
              <a-input
                v-model:value="form.name"
                :placeholder="t('roleManagement.createPage.namePlaceholder')"
              />
            </a-form-item>
            <a-form-item
              name="remark"
              :label="t('roleManagement.createPage.remark')"
            >
              <a-textarea
                v-model:value="form.remark"
                :rows="3"
                :placeholder="t('roleManagement.createPage.remarkPlaceholder')"
              />
            </a-form-item>
            <a-tabs :active-key="activeTab" @change="activeTab = $event">
              <a-tab-pane
                key="feature"
                :tab="t('roleManagement.createPage.featureTab')"
              />
              <a-tab-pane
                key="data"
                :tab="t('roleManagement.createPage.dataTab')"
                disabled
              />
            </a-tabs>
            <div v-if="activeTab === 'feature'" class="rfp-permissions">
              <div class="rfp-hint">
                {{ t("roleManagement.createPage.permissionHint") }}
              </div>
              <div class="rfp-tree-shell">
                <a-tree
                  class="rfp-tree"
                  checkable
                  block-node
                  :checked-keys="treeCheckedKeys"
                  :default-expanded-keys="expandedKeys"
                  :selectable="false"
                  :tree-data="permissionTreeData"
                  @check="handlePermissionCheck"
                />
              </div>
            </div>
            <div v-else class="rfp-data-empty">
              {{ t("roleManagement.createPage.dataPlaceholder") }}
            </div>
          </a-form>
        </a-spin>
        <template #actions>
          <a-button type="primary" @click="handleSubmit">{{
            t("common.confirmAction")
          }}</a-button>
          <a-button @click="handleBack">{{
            t("roleManagement.createPage.cancel")
          }}</a-button>
        </template>
      </DmAppFormPageShell>
    </template>
  </main>
</template>

<style scoped>
.role-form-page {
  height: 100%;
}

.role-form-page :deep(.ant-tabs-nav) {
  width: 400px;
  max-width: 100%;
}

/* 功能权限树：一级功能分组与二级页面菜单均使用标准树节点。 */
.rfp-permissions {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 20px;
}

.rfp-hint {
  color: var(--dm-text-3);
}

.rfp-tree-shell {
  box-sizing: border-box;
  width: 400px;
  max-width: 100%;
  overflow: hidden;
}

.rfp-tree {
  width: 100%;
  max-width: 100%;
  background: transparent;
}

.rfp-tree :deep(.ant-tree-list),
.rfp-tree :deep(.ant-tree-list-holder),
.rfp-tree :deep(.ant-tree-list-holder-inner) {
  width: 100%;
  max-width: 100%;
}

.rfp-tree :deep(.ant-tree-treenode) {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-height: 32px;
  align-items: center;
}

.rfp-tree :deep(.ant-tree-node-content-wrapper) {
  min-height: 28px;
  line-height: 28px;
}

.rfp-data-empty {
  margin-bottom: 20px;
  padding: 24px 0;
  color: var(--dm-text-3);
  text-align: center;
}
</style>
