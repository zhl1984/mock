<script setup lang="ts">
import { inject } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { useScenarioStore } from "@/stores/scenario";
import ScenarioModal from "../components/ScenarioModal.vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const scenarioStore = useScenarioStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
setLayoutPath?.(() => [
  { path: "/scenario-config", title: t("navigation.menus.scenarioConfig") },
  {
    path: "/scenario-config/create",
    title: t("scenarioConfig.actions.create"),
  },
]);

/** 返回场景列表，避免在创建页保留未提交的表单会话。 */
function handleBack(): void {
  void router.push({ name: "scenario-config" });
}

/** 创建已成功后刷新共享列表；刷新失败不将已创建的记录误报为保存失败。 */
async function handleSaved(): Promise<void> {
  try {
    await scenarioStore.refresh();
  } catch {
    message.warning(t("scenarioConfig.feedback.refreshFailed"));
  } finally {
    handleBack();
  }
}
</script>

<template>
  <ScenarioModal
    :open="true"
    mode="create"
    :scenario="null"
    :standalone="true"
    @update:open="handleBack"
    @saved="handleSaved"
  />
</template>
