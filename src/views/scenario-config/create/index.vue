<script setup lang="ts">
import { inject } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import ScenarioModal from "../components/ScenarioModal.vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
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
</script>

<template>
  <main class="scenario-create-page">
    <a-button
      class="scenario-create-page__back"
      type="link"
      @click="handleBack"
    >
      {{ t("scenarioConfig.actions.back") }}
    </a-button>
    <ScenarioModal
      :open="true"
      mode="create"
      :scenario="null"
      :standalone="true"
      @update:open="handleBack"
      @saved="handleBack"
    />
  </main>
</template>

<style scoped>
.scenario-create-page {
  min-height: 100%;
  background: var(--dm-bg-layout);
}
.scenario-create-page__back {
  margin-bottom: 8px;
  padding-inline: 0;
}
</style>
