<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import RoleEditor, {
  type RoleEditorMode,
} from "@/views/role-management/components/RoleEditor.vue";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const mode = computed<RoleEditorMode>(() =>
  route.name === "role-edit" ? "edit" : "create",
);
const roleId = computed(() => {
  const rawId = Array.isArray(route.params.id)
    ? route.params.id[0]
    : route.params.id;
  const parsedId = Number(rawId);
  return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : undefined;
});
const pageTitleKey = computed(() =>
  mode.value === "edit"
    ? "navigation.pages.roleEdit"
    : "navigation.pages.roleCreate",
);

/** 新增、编辑完成或取消时统一返回角色列表。 */
function handleBack(): void {
  void router.push({ name: "role-management" });
}

/** 二级页面显式设置“角色权限 / 当前操作”的面包屑。 */
function setBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/role-management",
      title: t("navigation.menus.roleManagement"),
    },
    {
      path: route.fullPath,
      title: t(pageTitleKey.value),
    },
  ]);
}

onMounted(setBreadcrumb);
</script>

<template>
  <main class="role-form-page">
    <RoleEditor
      :mode="mode"
      :role-id="roleId"
      @cancel="handleBack"
      @saved="handleBack"
    />
  </main>
</template>

<style scoped lang="less">
.role-form-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
</style>
