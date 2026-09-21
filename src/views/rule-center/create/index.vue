<script setup lang="ts">
import { inject, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import RuleModal from "../components/RuleModal.vue";
import { useRuleStore } from "@/stores/rule";

const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 独立新建页沿用列表权限，面包屑提供返回列表入口。
onMounted(() => {
  setLayoutPath?.(() => [
    { path: "/rule-center", title: t("navigation.menus.ruleManagement") },
    { path: "/rule-center/create", title: t("ruleCenter.actions.create") },
  ]);
});

/** 取消或创建成功后返回列表，由列表重新挂载加载数据。 */
function handleBack(): void {
  void router.push({ name: "rule-center" });
}

const ruleStore = useRuleStore();

/** 新建成功后刷新共享规则集合；关闭事件负责返回列表。 */
async function handleSaved(): Promise<void> {
  try {
    await ruleStore.refresh();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("ruleCenter.feedback.saveFailed"),
    );
  }
}
</script>

<template>
  <RuleModal
    page
    :open="true"
    mode="create"
    @update:open="handleBack"
    @saved="handleSaved"
  />
</template>
