<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { HeaderMerchant } from "@/api/header-merchant";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";

const props = defineProps<{ open: boolean; merchant: HeaderMerchant }>();
const emit = defineEmits<{ "update:open": [open: boolean] }>();
const { t } = useI18n();
const query = ref("");
// 当前阶段其他商户仅含当前这一条；搜索只作用于其他商户区域。
const matchingMerchants = computed(() =>
  props.merchant.name
    .toLocaleLowerCase()
    .includes(query.value.trim().toLocaleLowerCase())
    ? [props.merchant]
    : [],
);
// 重新打开时不保留上次筛选，避免误认为商户记录缺失。
watch(
  () => props.open,
  () => {
    query.value = "";
  },
);

/** 关闭仅变更弹窗可见性，不触发切换、会话修改或页面刷新。 */
function handleClose(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="open"
    :title="t('header.merchant.title')"
    :width="900"
    centered
    class="merchant-switch-modal"
    @cancel="handleClose"
  >
    <div class="msm-body">
      <h3 class="font-md msm-heading">{{ t("header.merchant.current") }}</h3>
      <div class="msm-row">
        <span :title="merchant.name">{{ merchant.name }}</span>
        <span>{{ merchant.contact ?? DEFAULT_EMPTY_TEXT }}</span>
        <span>{{ merchant.phone ?? DEFAULT_EMPTY_TEXT }}</span>
        <a-button disabled>{{ t("header.merchant.current") }}</a-button>
      </div>
      <div class="msm-toolbar">
        <h3 class="font-md msm-heading">{{ t("header.merchant.others") }}</h3>
        <a-input-search
          v-model:value="query"
          class="msm-search"
          allow-clear
          size="middle"
          :placeholder="t('header.merchant.search')"
          :aria-label="t('header.merchant.search')"
        />
      </div>
      <div class="msm-list">
        <div v-for="item in matchingMerchants" :key="item.name" class="msm-row">
          <span :title="item.name">{{ item.name }}</span>
          <span>{{ item.contact ?? DEFAULT_EMPTY_TEXT }}</span>
          <span>{{ item.phone ?? DEFAULT_EMPTY_TEXT }}</span>
          <a-button disabled>{{ t("header.merchant.current") }}</a-button>
        </div>
        <a-empty
          v-if="!matchingMerchants.length"
          :description="t('header.merchant.empty')"
        />
      </div>
    </div>
    <template #footer>
      <a-button @click="handleClose">{{ t("header.merchant.close") }}</a-button>
    </template>
  </a-modal>
</template>

<style scoped lang="less">
/* Modal 挂载到 body，通过专属根类限定满宽分隔线，不影响其他弹窗。 */
:global(.merchant-switch-modal .ant-modal-content) {
  padding: 0;
  overflow: hidden;
}
:global(.merchant-switch-modal .ant-modal-header) {
  margin-bottom: 0;
  padding: 20px 24px;
  border-bottom: 1px solid var(--dm-border-2);
}
:global(.merchant-switch-modal .ant-modal-body) {
  padding: 24px;
}
:global(.merchant-switch-modal .ant-modal-footer) {
  margin-top: 0;
  padding: 12px 24px;
  border-top: 1px solid var(--dm-border-2);
}
.msm-body {
  max-height: calc(90vh - 160px);
  overflow: auto;
  color: var(--dm-text);
}
.msm-heading {
  margin: 0;
  font-weight: 600;
}
/* 仅其他商户列表固定高度并滚动，保持标题与筛选入口可见。 */
.msm-list {
  height: 40vh;
  overflow-y: auto;
}
.msm-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) 100px;
  align-items: center;
  gap: 16px;
  min-height: 72px;
  border-bottom: 1px solid var(--dm-border-2);
}
.msm-row > span {
  overflow-wrap: anywhere;
}
.msm-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 24px;
}
.msm-search {
  width: 280px;
  max-width: 60%;
}
</style>
