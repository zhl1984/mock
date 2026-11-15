<script setup lang="ts">
import { computed, h, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message, Modal } from "ant-design-vue";
import {
  ExclamationCircleOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { deleteRuleApi, type RuleListItem } from "@/api/rule";
import { useRuleStore } from "@/stores/rule";
import utils from "@/utils";
import type { DmTableColumn } from "@/components/Table/types";

type RuleRecord = RuleListItem;

const { t } = useI18n();
const router = useRouter();
const ruleStore = useRuleStore();
const searchText = ref("");
const filteredRules = ref<RuleRecord[]>([]);
// 规则中心按产品稿独立配置分页，不改变其他表格的全局默认值。
const pagination = {
  size: "default" as const,
  pageSize: 10,
  pageSizeOptions: ["5", "10", "20", "50", "100"],
};

/** 进入新建可信规则二级页面。 */
function handleCreate(): void {
  void router.push({ name: "rule-create" });
}

/** 进入可信规则查看或编辑二级页面。 */
function handleOpenRule(rule: RuleRecord, mode: "view" | "edit"): void {
  void router.push({
    name: mode === "view" ? "rule-view" : "rule-edit",
    params: { id: rule.id },
  });
}

function filterRules(keyword: string): RuleRecord[] {
  const records = ruleStore.rules;
  if (!keyword) return [...records];
  return records.filter((rule) =>
    [
      rule.ruleName,
      rule.ruleDescription,
      rule.labelName,
      rule.conditionSummary,
    ].some((value) => value?.toLocaleLowerCase().includes(keyword)),
  );
}
/** 搜索输入防抖后更新过滤集合，分页重置由 AppTable 统一处理。 */
const handleSearchInput = utils.debounce(() => {
  filteredRules.value = filterRules(
    searchText.value.trim().toLocaleLowerCase(),
  );
}, 100);

watch(
  () => ruleStore.rules,
  () => {
    filteredRules.value = filterRules(
      searchText.value.trim().toLocaleLowerCase(),
    );
  },
  { immediate: true },
);

/** 打开规则删除确认框，接口成功后刷新规则 Store。 */
function handleDeleteRule(rule: RuleRecord): void {
  Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true },
    okType: "primary",
    title: t("ruleCenter.delete.title"),
    content: t("ruleCenter.delete.confirm", { name: rule.ruleName }),
    icon: h(ExclamationCircleOutlined),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    centered: true,
    async onOk() {
      try {
        const response = await deleteRuleApi(rule.id);
        if (response.code !== "0") throw new Error(response.message);
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("ruleCenter.feedback.deleteFailed"),
        );
        return;
      }
      await ruleStore.refresh();
    },
  });
}

const columns = computed<DmTableColumn<RuleRecord>[]>(() => [
  {
    title: t("ruleCenter.table.rule"),
    key: "rule",
    className: "table-bold-cell",
    dataIndex: "ruleName",
    fixed: "left",
    width: 280,
  },
  {
    title: t("ruleCenter.table.description"),
    key: "description",
    dataIndex: "ruleDescription",
    minWidth: 300,
  },
  {
    title: t("ruleCenter.table.label"),
    key: "label",
    dataIndex: "labelName",
    width: 180,
  },
  {
    title: t("ruleCenter.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 140,
  },
]);

onUnmounted(() => {
  handleSearchInput.cancel();
});
</script>

<template>
  <main class="rule-center-page">
    <a-card
      class="rule-center-data"
      :bordered="false"
      :body-style="{ padding: '20px' }"
    >
      <a-config-provider :theme="{ components: { Table: { paddingXS: 16 } } }">
        <DmAppTable
          row-key="id"
          size="middle"
          :table-title="t('ruleCenter.listTitle')"
          :columns="columns"
          :data-source="filteredRules"
          :loading="ruleStore.status === 'loading'"
          :pagination="pagination"
          :scroll="{ x: 1040 }"
        >
          <template #titleTool>
            <a-input
              v-model:value="searchText"
              class="rc-search"
              :placeholder="t('ruleCenter.searchPlaceholder')"
              size="large"
              allow-clear
              @input="handleSearchInput"
            >
              <template #prefix><SearchOutlined /></template>
            </a-input>
            <a-button type="primary" size="large" @click="handleCreate">
              <template #icon><PlusOutlined /></template>
              {{ t("ruleCenter.actions.create") }}
            </a-button>
          </template>
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'actions'">
              <div class="table-actions">
                <a-button
                  type="link"
                  @click="handleOpenRule(record as RuleRecord, 'view')"
                >
                  {{ t("ruleCenter.actions.view") }}
                </a-button>
                <a-button
                  type="link"
                  @click="handleOpenRule(record as RuleRecord, 'edit')"
                >
                  {{ t("ruleCenter.actions.edit") }}
                </a-button>
                <a-button
                  type="link"
                  danger
                  @click="handleDeleteRule(record as RuleRecord)"
                >
                  {{ t("ruleCenter.actions.delete") }}
                </a-button>
              </div>
            </template>
          </template>
        </DmAppTable>
      </a-config-provider>
    </a-card>
  </main>
</template>

<style scoped lang="less">
.rule-center-page {
  height: 100%;
  color: var(--dm-text);
}
.rule-center-data {
  height: 100%;
  background: var(--dm-bg-container);
}
.rule-center-data :deep(.ant-card-body) {
  height: 100%;
}
.rc-search {
  width: 240px;
}
</style>
