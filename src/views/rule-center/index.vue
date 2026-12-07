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
import { copyRuleApi, deleteRuleApi, type RuleListItem } from "@/api/rule";
import { useRuleStore } from "@/stores/rule";
import utils from "@/utils";
import type { DmTableColumn } from "@/components/Table/types";

type RuleRecord = RuleListItem;

const { t } = useI18n();
const router = useRouter();
const ruleStore = useRuleStore();
const searchText = ref("");
const submittedSearch = ref("");
const filteredRules = ref<RuleRecord[]>([]);
const copyingRuleId = ref<number>();

/** 进入新建规则二级页面。 */
function handleCreate(): void {
  void router.push({ name: "rule-center-create" });
}

/** 查看、编辑均进入独立页面，由页面加载对应规则详情。 */
function handleOpenRule(rule: RuleRecord, mode: "view" | "edit"): void {
  void router.push({
    name: mode === "view" ? "rule-center-detail" : "rule-center-edit",
    params: { id: rule.id },
  });
}

/** 规则不再绑定标签，搜索只匹配当前可见名称和描述。 */
function filterRules(keyword: string): RuleRecord[] {
  const records = ruleStore.rules;
  if (!keyword) return [...records];
  return records.filter((rule) =>
    [rule.ruleName, rule.ruleDescription].some((value) =>
      value?.toLocaleLowerCase().includes(keyword),
    ),
  );
}
/** 搜索输入防抖后更新过滤集合，分页重置由 AppTable 统一处理。 */
const handleSearchInput = utils.debounce(() => {
  submittedSearch.value = searchText.value.trim().toLocaleLowerCase();
  filteredRules.value = filterRules(submittedSearch.value);
}, 100);

watch(
  () => ruleStore.rules,
  () => {
    filteredRules.value = filterRules(submittedSearch.value);
  },
  { immediate: true },
);

/** 复制成功后刷新同一列表；读取或保存失败不插入临时行。 */
async function handleCopyRule(rule: RuleRecord): Promise<void> {
  if (copyingRuleId.value !== undefined) return;
  copyingRuleId.value = rule.id;
  try {
    const result = await copyRuleApi(rule.id);
    if (String(result.code) !== "0" || !result.data)
      throw new Error(result.message || t("genericRules.copyFailed"));
    await ruleStore.refresh();
    message.success(t("genericRules.copySuccess"));
  } catch (error: unknown) {
    message.error(
      error instanceof Error ? error.message : t("genericRules.copyFailed"),
    );
  } finally {
    copyingRuleId.value = undefined;
  }
}

/** 打开规则删除确认框，接口成功后刷新规则 Store。 */
function handleDeleteRule(rule: RuleRecord): void {
  Modal.confirm({
    title: t("ruleCenter.delete.title"),
    content: t("ruleCenter.delete.confirm", { name: rule.ruleName }),
    icon: h(ExclamationCircleOutlined),
    okText: t("ruleCenter.delete.actions.confirm"),
    cancelText: t("ruleCenter.delete.actions.cancel"),
    okType: "danger",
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
    title: t("ruleCenter.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 190,
  },
]);

onUnmounted(() => {
  handleSearchInput.cancel();
});
</script>

<template>
  <main class="rule-center-page">
    <a-card class="rule-center-data management-list-card" :bordered="false">
      <DmAppTable
        row-key="id"
        :table-title="t('ruleCenter.title')"
        :columns="columns"
        :data-source="filteredRules"
        :pagination-reset-key="submittedSearch"
        :loading="ruleStore.status === 'loading'"
        :scroll="{ x: 860 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="searchText"
            class="rc-search management-list-search"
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
                :loading="copyingRuleId === record.id"
                :disabled="copyingRuleId !== undefined"
                @click="handleCopyRule(record as RuleRecord)"
              >
                {{ t("genericRules.copy") }}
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
.rc-row-description,
.rc-conditions {
  color: var(--dm-text-3);
}
.rc-rule-name,
.rc-row-description {
  display: block;
}
.rc-rule-name {
  color: var(--dm-text);
}
.rc-row-description {
  margin-top: 4px;
  line-height: 1.5;
}
.rc-conditions {
  display: block;
  line-height: 1.5;
}
</style>
