<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { getRuleDetailApi, type Rule } from "@/api/rule";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { useRuleStore } from "@/stores/rule";
import RuleEditor, {
  type RuleEditorMode,
} from "@/views/rule-center/components/RuleEditor.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const ruleStore = useRuleStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const rule = ref<Rule>();
const loading = ref(false);
const mode = computed<RuleEditorMode>(() => {
  if (route.name === "rule-view") return "view";
  return route.name === "rule-edit" ? "edit" : "create";
});
const ruleId = computed(() => Number(route.params.id));
const pageTitleKey = computed(() => {
  if (mode.value === "view") return "navigation.pages.ruleView";
  return mode.value === "edit"
    ? "navigation.pages.ruleEdit"
    : "navigation.pages.ruleCreate";
});

/** 取消、返回或查看结束时统一回到规则中心列表。 */
function handleBack(): void {
  void router.push({ name: "rule-center" });
}

/** 规则保存后刷新共享集合并返回列表。 */
async function handleSaved(): Promise<void> {
  try {
    await ruleStore.refresh();
  } catch {
    message.error(t("ruleCenter.feedback.refreshFailed"));
  }
  await router.push({ name: "rule-center" });
}

/** 设置二级页面面包屑，并在查看或编辑模式加载规则详情。 */
onMounted(async () => {
  setLayoutPath?.(() => [
    {
      path: "/rule-center",
      title: t("navigation.menus.ruleCenter"),
    },
    { path: route.fullPath, title: t(pageTitleKey.value) },
  ]);

  if (mode.value === "create") return;
  if (!Number.isInteger(ruleId.value) || ruleId.value <= 0) {
    message.error(t("ruleCenter.feedback.detailFailed"));
    await router.replace({ name: "rule-center" });
    return;
  }

  loading.value = true;
  try {
    const response = await getRuleDetailApi(ruleId.value);
    if (response.code !== "0" || !response.data) {
      throw new Error(
        response.message || t("ruleCenter.feedback.detailFailed"),
      );
    }
    rule.value = response.data;
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("ruleCenter.feedback.detailFailed"),
    );
    await router.replace({ name: "rule-center" });
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="rule-form-page">
    <RuleEditor
      :loading="loading"
      :mode="mode"
      :rule="rule"
      @cancel="handleBack"
      @saved="handleSaved"
    />
  </main>
</template>

<style scoped lang="less">
.rule-form-page {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
</style>
