<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import GroupEditor, {
  type GroupEditorMode,
} from "@/views/group-management/components/GroupEditor.vue";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const mode = computed<GroupEditorMode>(() =>
  route.name === "group-edit" ? "edit" : "create",
);
const groupId = computed(() => {
  const rawId = Array.isArray(route.params.id)
    ? route.params.id[0]
    : route.params.id;
  const parsedId = Number(rawId);
  return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : undefined;
});
const pageTitleKey = computed(() =>
  mode.value === "edit"
    ? "navigation.pages.groupEdit"
    : "navigation.pages.groupCreate",
);

/** 新增、编辑完成或取消时统一返回分组列表。 */
function handleBack(): void {
  void router.push({ name: "group-management" });
}

/** 二级页面显式设置“分组管理 / 当前操作”的面包屑。 */
function setBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/group-management",
      title: t("navigation.menus.groupManagement"),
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
  <main class="group-editor-page">
    <GroupEditor
      :group-id="groupId"
      :mode="mode"
      @cancel="handleBack"
      @saved="handleBack"
    />
  </main>
</template>

<style scoped lang="less">
.group-editor-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
</style>
