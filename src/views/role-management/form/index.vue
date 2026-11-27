<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import type { CheckboxChangeEvent } from "ant-design-vue/es/checkbox/interface";
import { useI18n } from "vue-i18n";
import {
  getRoleListApi,
  getRolePermissionsApi,
  saveRoleApi,
} from "@/api/member-management";
import { useMemberStore } from "@/stores/member";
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

const WORKBENCH_PERMISSION_KEY = "work-overview";

/** 顶级菜单组标题的国际化键映射。 */
const GROUP_TITLE_KEYS: Record<string, string> = {
  dashboard: "navigation.groups.overview",
  config: "navigation.groups.configuration",
  "configuration-management": "navigation.groups.configurationManagement",
  project: "navigation.groups.production",
  "production-center": "navigation.groups.production",
  "system-management": "navigation.groups.merchant",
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
  "scene-search": "semanticSearch.title",
  "label-management": "navigation.menus.labelManagement",
  "prompt-templates": "promptTemplates.title",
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
  "search-settings": "semanticSearch.settings",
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

/** 将工作台和检索配置投影到设计稿指定的权限分组。 */
const permissionGroups: PermissionGroup[] = (
  MENU_TREE as readonly MenuTreeNode[]
)
  .filter((group) => group.permissionKey !== "designers")
  .map((group) => {
    const items = collectItems(group.children).filter(
      (item) => item.key !== WORKBENCH_PERMISSION_KEY,
    );
    if (group.permissionKey === "production-center") {
      items.unshift({
        key: WORKBENCH_PERMISSION_KEY,
        titleKey: MENU_TITLE_KEYS[WORKBENCH_PERMISSION_KEY],
      });
    }
    if (group.permissionKey === "system-management") {
      items.push({
        key: "search-settings",
        titleKey: MENU_TITLE_KEYS["search-settings"],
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
    if (node.menuType === 2 || node.permissionKey === "search-settings") {
      keys.push(node.permissionKey);
    }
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
const submitting = ref(false);
const memberStore = useMemberStore();
const activeTab = ref("feature");

/** 角色表单；功能权限以 permissionKey 集合承载。 */
const form = reactive({
  name: "",
  remark: "",
});
const selectedKeys = ref<string[]>([]);
const collapsedGroupKeys = ref<string[]>([]);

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

/** 判断分组是否仅选中部分权限，用于呈现父节点半选状态。 */
function isGroupIndeterminate(group: PermissionGroup): boolean {
  const checkedCount = group.items.filter((item) =>
    selectedKeys.value.includes(item.key),
  ).length;
  return checkedCount > 0 && checkedCount < group.items.length;
}

/** 判断指定叶子权限是否已选中。 */
function isPermissionChecked(key: string): boolean {
  return selectedKeys.value.includes(key);
}

/** 切换权限分组展开状态，默认保持全部展开。 */
function togglePermissionGroup(groupKey: string): void {
  collapsedGroupKeys.value = collapsedGroupKeys.value.includes(groupKey)
    ? collapsedGroupKeys.value.filter((key) => key !== groupKey)
    : [...collapsedGroupKeys.value, groupKey];
}

/** 判断权限分组当前是否展开。 */
function isPermissionGroupExpanded(groupKey: string): boolean {
  return !collapsedGroupKeys.value.includes(groupKey);
}

/** 勾选父节点时联动当前分组下的全部叶子权限。 */
function handleGroupCheck(
  group: PermissionGroup,
  event: CheckboxChangeEvent,
): void {
  const groupKeys = new Set(group.items.map((item) => item.key));
  const keysOutsideGroup = selectedKeys.value.filter(
    (key) => !groupKeys.has(key),
  );
  selectedKeys.value = event.target.checked
    ? [...keysOutsideGroup, ...groupKeys]
    : keysOutsideGroup;
}

/** 独立切换单个叶子权限，父节点状态由已选叶子自动推导。 */
function handlePermissionCheck(
  permissionKey: string,
  event: CheckboxChangeEvent,
): void {
  if (event.target.checked) {
    selectedKeys.value = Array.from(
      new Set([...selectedKeys.value, permissionKey]),
    );
    return;
  }
  selectedKeys.value = selectedKeys.value.filter(
    (key) => key !== permissionKey,
  );
}

/** 切换权限标签页，统一将 Ant Design Tabs 的 Key 收窄为字符串。 */
function handleTabChange(key: string | number): void {
  activeTab.value = String(key);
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

/** 保存角色和当前所选权限，刷新成员视图的角色名称。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  try {
    await formRef.value?.validate();
  } catch {
    // 校验失败由表单项提示。
    return;
  }
  submitting.value = true;
  try {
    await saveRoleApi(roleId.value, form.name, form.remark, selectedKeys.value);
    await memberStore.refresh();
    message.success(t("roleManagement.feedback.saved"));
    handleBack();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("roleManagement.feedback.actionUnavailable"),
    );
  } finally {
    submitting.value = false;
  }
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
                :rows="1"
                class="app-description-textarea"
                :placeholder="t('roleManagement.createPage.remarkPlaceholder')"
              />
            </a-form-item>
            <a-tabs :active-key="activeTab" @change="handleTabChange">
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
              <div class="rfp-tree-shell">
                <div class="rfp-tree" role="tree">
                  <section
                    v-for="group in permissionGroups"
                    :key="group.key"
                    class="rfp-tree-group"
                    role="treeitem"
                    :aria-expanded="isPermissionGroupExpanded(group.key)"
                  >
                    <div class="rfp-tree-group-row">
                      <button
                        type="button"
                        class="rfp-tree-switcher"
                        :class="{
                          'rfp-tree-switcher--collapsed':
                            !isPermissionGroupExpanded(group.key),
                        }"
                        :aria-label="t(group.titleKey)"
                        @click="togglePermissionGroup(group.key)"
                      />
                      <a-checkbox
                        :checked="isGroupChecked(group)"
                        :indeterminate="isGroupIndeterminate(group)"
                        @change="handleGroupCheck(group, $event)"
                      >
                        <span class="rfp-tree-title">{{
                          t(group.titleKey)
                        }}</span>
                      </a-checkbox>
                    </div>
                    <div
                      v-show="isPermissionGroupExpanded(group.key)"
                      class="rfp-tree-leaves"
                      role="group"
                    >
                      <div
                        v-for="item in group.items"
                        :key="item.key"
                        class="rfp-tree-leaf"
                        role="treeitem"
                      >
                        <a-checkbox
                          :checked="isPermissionChecked(item.key)"
                          @change="handlePermissionCheck(item.key, $event)"
                        >
                          <span class="rfp-tree-title">{{
                            t(item.titleKey)
                          }}</span>
                        </a-checkbox>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>
            <div v-else class="rfp-data-empty">
              {{ t("roleManagement.createPage.dataPlaceholder") }}
            </div>
          </a-form>
        </a-spin>
        <template #actions>
          <a-button
            type="primary"
            :loading="submitting"
            @click="handleSubmit"
            >{{ t("common.confirmAction") }}</a-button
          >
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

.role-form-page :deep(.ant-tabs-nav-list) {
  width: 100%;
}

.role-form-page :deep(.ant-tabs-tab) {
  flex: 1;
  justify-content: center;
  margin: 0;
}

/* 功能权限树：一级功能分组纵向排列，每组叶子节点最多三列。 */
.rfp-permissions {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 20px;
}

.rfp-tree-shell {
  box-sizing: border-box;
  container-type: inline-size;
  width: 400px;
  max-width: 100%;
  overflow: hidden;
}

.rfp-tree {
  width: 100%;
  max-width: 100%;
  background: transparent;
}

.rfp-tree-group {
  width: 100%;
}

.rfp-tree-group-row,
.rfp-tree-leaf {
  box-sizing: border-box;
  display: flex;
  min-width: 0;
  min-height: 36px;
  align-items: center;
  border-radius: 4px;
}

.rfp-tree-group-row:hover,
.rfp-tree-leaf:hover {
  background: var(--dm-bg-hover);
}

.rfp-tree-switcher {
  position: relative;
  width: 24px;
  height: 32px;
  flex: 0 0 24px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.rfp-tree-switcher::before {
  position: absolute;
  top: 50%;
  left: 8px;
  width: 0;
  height: 0;
  border-top: 5px solid var(--dm-text-2);
  border-right: 4px solid transparent;
  border-left: 4px solid transparent;
  content: "";
  transform: translateY(-50%);
}

.rfp-tree-switcher--collapsed::before {
  border-top: 4px solid transparent;
  border-bottom: 4px solid transparent;
  border-left: 5px solid var(--dm-text-2);
}

.rfp-tree-group-row :deep(.ant-checkbox-wrapper) {
  min-width: 0;
  font-weight: 600;
}

.rfp-tree-leaves {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0 8px;
  padding-left: 32px;
}

@container (width < 336px) {
  .rfp-tree-leaves {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@container (width < 224px) {
  .rfp-tree-leaves {
    grid-template-columns: minmax(0, 1fr);
  }
}

.rfp-tree-leaf {
  padding: 0 4px;
}

.rfp-tree-leaf :deep(.ant-checkbox-wrapper) {
  min-width: 0;
  width: 100%;
}

.rfp-tree-title {
  display: block;
  overflow: hidden;
  color: #1f1f1f;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rfp-data-empty {
  margin-bottom: 20px;
  padding: 24px 0;
  color: var(--dm-text-3);
  text-align: center;
}
</style>
