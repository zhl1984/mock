<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import RuleModal from "../components/RuleModal.vue";
import { getRuleDetailApi, type Rule } from "@/api/rule";
import { useRuleStore } from "@/stores/rule";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const isReadonly = computed(() => route.name === "rule-center-detail");
const rule = ref<Rule | null>(null);
const loading = ref(true);
const loadError = ref("");

/** 详情和编辑共用页面；切换记录或模式时重新加载，忽略过期响应。 */
watch(
  () => route.fullPath,
  async (_path, _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    loading.value = true;
    loadError.value = "";
    rule.value = null;
    setLayoutPath?.(() => [
      { path: "/rule-center", title: t("navigation.menus.ruleManagement") },
      {
        path: route.fullPath,
        title: t(
          isReadonly.value
            ? "ruleCenter.modal.view.title"
            : "ruleCenter.modal.edit.title",
        ),
      },
    ]);
    try {
      const id = Number(route.params.id);
      // 地址栏参数无效时直接展示失败态，避免请求不存在的记录。
      if (!Number.isSafeInteger(id) || id === 0)
        throw new Error(t("ruleCenter.feedback.detailFailed"));
      const detail = await getRuleDetailApi(id);
      if (detail.code !== "0") throw new Error(detail.message);
      if (!detail.data) throw new Error(t("ruleCenter.feedback.detailFailed"));
      if (active) rule.value = detail.data;
    } catch (error) {
      if (active)
        loadError.value =
          error instanceof Error
            ? error.message
            : t("ruleCenter.feedback.detailFailed");
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);

/** 查看返回、取消编辑或保存成功后回到原列表。 */
function handleBack(): void {
  void router.push({ name: "rule-center" });
}

const ruleStore = useRuleStore();

/** 保存后刷新规则集合，组件关闭事件负责返回列表。 */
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
  <main class="management-detail-page">
    <a-spin v-if="loading" />
    <a-result v-else-if="loadError" status="error" :title="loadError">
      <template #extra>
        <a-button @click="handleBack">{{
          t("ruleCenter.modal.actions.cancel")
        }}</a-button>
      </template>
    </a-result>
    <RuleModal
      v-else
      page
      :open="true"
      :rule="rule ?? undefined"
      :mode="isReadonly ? 'view' : 'edit'"
      @update:open="handleBack"
      @saved="handleSaved"
    />
  </main>
</template>

<style scoped lang="less">
.management-detail-page {
  height: 100%;
}
</style>
