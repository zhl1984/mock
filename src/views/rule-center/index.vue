<script setup lang="ts">
import { computed, h, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal, type TableColumnsType } from "ant-design-vue";
import {
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { deleteRuleApi, getRuleDetailApi, type Rule } from "@/api/rule";
import { getLabelPropertyListApi } from "@/api/label";
import { useLabelStore } from "@/stores/label";
import { useRuleStore } from "@/stores/rule";
import utils from "@/utils";
import RuleModal from "./components/RuleModal.vue";
import type { RuleModalMode } from "./components/RuleModal.vue";
import { formatRuleSummary } from "./rule-summary";

type RuleRecord = Pick<Rule, "name" | "type" | "description" | "labelId"> & {
  id: number;
  label: string;
  conditions: string;
};

const { t } = useI18n();
const labelStore = useLabelStore();
const ruleStore = useRuleStore();
type RuleStoreItem = (typeof ruleStore.rules)[number];
const searchText = ref("");
const currentPage = ref(1);
const pageSize = 10;
const propertyNames = ref(new Map<number, string>());
const propertiesLoading = ref(false);
let propertyRequestId = 0;
const modalOpen = ref(false);
const modalMode = ref<RuleModalMode>("create");
const activeRule = ref<Rule>();
const detailLoading = ref(false);

function handleCreate(): void {
  modalMode.value = "create";
  activeRule.value = undefined;
  modalOpen.value = true;
}
async function handleOpenRule(
  rule: RuleRecord,
  mode: Exclude<RuleModalMode, "create">,
): Promise<void> {
  modalMode.value = mode;
  activeRule.value = undefined;
  modalOpen.value = true;
  detailLoading.value = true;
  try {
    activeRule.value = await getRuleDetailApi(rule.id);
  } catch {
    modalOpen.value = false;
    message.error(t("ruleCenter.feedback.detailFailed"));
  } finally {
    detailLoading.value = false;
  }
}

/** 使用标签、属性、操作符和值生成完整的规则条件摘要。 */
function formatConditions(rule: RuleStoreItem, labelName: string): string {
  return formatRuleSummary(rule, labelName, propertyNames.value, t);
}

/** 将接口规则转换为当前表格展示行，并过滤尚未持久化的空 ID 数据。 */
function mapRuleRecords(rules: readonly RuleStoreItem[]): RuleRecord[] {
  return rules.flatMap((rule) => {
    if (rule.id === null) return [];

    return [
      {
        id: rule.id,
        name: rule.name,
        type: rule.type,
        description: rule.description,
        labelId: rule.labelId,
        label: labelStore.mapping.get(rule.labelId)!.name,
        conditions: formatConditions(
          rule,
          labelStore.mapping.get(rule.labelId)!.name,
        ),
      },
    ];
  });
}

const filteredRules = computed(() => {
  const records = mapRuleRecords(ruleStore.rules);
  const keyword = searchText.value.trim().toLocaleLowerCase();
  if (!keyword) return records;
  return records.filter((rule) =>
    [rule.name, rule.description, rule.label, rule.conditions].some((value) =>
      value.toLocaleLowerCase().includes(keyword),
    ),
  );
});
const rules = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredRules.value.slice(start, start + pageSize);
});

/** 搜索输入防抖后回到第一页，基于 Store 全量数据更新本地分页结果。 */
const handleSearchInput = utils.debounce(() => {
  currentPage.value = 1;
}, 300);

/** 切换页码时保留当前关键词并切换本地分页切片。 */
function handlePageChange(page: number): void {
  currentPage.value = page;
}

/** 打开规则删除确认框，接口成功后刷新规则 Store。 */
function handleDeleteRule(rule: RuleRecord): void {
  Modal.confirm({
    title: t("ruleCenter.delete.title"),
    content: t("ruleCenter.delete.confirm", { name: rule.name }),
    icon: h(ExclamationCircleOutlined),
    okText: t("ruleCenter.delete.actions.confirm"),
    cancelText: t("ruleCenter.delete.actions.cancel"),
    okType: "danger",
    centered: true,
    async onOk() {
      const shouldGoPreviousPage =
        currentPage.value > 1 && rules.value.length === 1;
      await deleteRuleApi(rule.id);
      if (shouldGoPreviousPage) currentPage.value -= 1;
      await ruleStore.refresh();
    },
  });
}

const columns = computed<TableColumnsType<RuleRecord>>(() => [
  {
    title: t("ruleCenter.table.rule"),
    key: "rule",
    dataIndex: "name",
    width: 280,
  },
  {
    title: t("ruleCenter.table.label"),
    key: "label",
    dataIndex: "label",
    width: 180,
  },
  {
    title: t("ruleCenter.table.conditions"),
    key: "conditions",
    dataIndex: "conditions",
  },
  {
    title: t("ruleCenter.table.actions"),
    key: "actions",
    fixed: "right",
    width: 120,
  },
]);

/** 按当前规则涉及的标签加载属性名称映射，供列表摘要格式化使用。 */
watch(
  () => ruleStore.rules.map((rule) => rule.labelId),
  async (labelIds) => {
    const requestId = ++propertyRequestId;
    propertiesLoading.value = true;
    const uniqueLabelIds = [...new Set(labelIds)];
    const propertyLists = await Promise.all(
      uniqueLabelIds.map((labelId) => getLabelPropertyListApi(labelId)),
    );
    if (requestId !== propertyRequestId) return;
    propertyNames.value = new Map(
      propertyLists
        .flat()
        .map((property) => [Number(property.id), property.name]),
    );
    propertiesLoading.value = false;
  },
  { immediate: true },
);

onUnmounted(() => {
  handleSearchInput.cancel();
});
</script>

<template>
  <main class="rule-center-page">
    <a-card class="rule-center-summary" :bordered="false">
      <div class="rc-summary flex-between gap-24">
        <div>
          <div class="rc-category">{{ t("ruleCenter.category") }}</div>
          <h1 class="rc-title">{{ t("ruleCenter.title") }}</h1>
          <p class="rc-description">{{ t("ruleCenter.description") }}</p>
        </div>
        <a-button type="primary" @click="handleCreate">
          <template #icon><PlusOutlined /></template>
          {{ t("ruleCenter.actions.create") }}
        </a-button>
      </div>
    </a-card>

    <a-card class="rule-center-data m-t-16" :bordered="false">
      <a-input
        v-model:value="searchText"
        class="rc-search m-b-12"
        :placeholder="t('ruleCenter.searchPlaceholder')"
        allow-clear
        @input="handleSearchInput"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>

      <a-table
        row-key="id"
        :columns="columns"
        :data-source="rules"
        :pagination="false"
        :loading="ruleStore.status === 'loading' || propertiesLoading"
        :scroll="{ x: 1040 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'rule'">
            <strong class="rc-rule-name">{{ record.name }}</strong>
            <span class="rc-row-description">{{ record.description }}</span>
          </template>
          <template v-else-if="column.key === 'conditions'">
            <span class="rc-conditions">{{ record.conditions }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="rc-actions flex items-center">
              <a-tooltip :title="t('ruleCenter.actions.view')">
                <a-button
                  type="text"
                  :aria-label="t('ruleCenter.actions.view')"
                  @click="handleOpenRule(record as RuleRecord, 'view')"
                  ><template #icon><EyeOutlined /></template
                ></a-button>
              </a-tooltip>
              <a-tooltip :title="t('ruleCenter.actions.edit')">
                <a-button
                  type="text"
                  :aria-label="t('ruleCenter.actions.edit')"
                  @click="handleOpenRule(record as RuleRecord, 'edit')"
                  ><template #icon><EditOutlined /></template
                ></a-button>
              </a-tooltip>
              <a-tooltip :title="t('ruleCenter.actions.delete')">
                <a-button
                  type="text"
                  danger
                  :aria-label="t('ruleCenter.actions.delete')"
                  @click="handleDeleteRule(record as RuleRecord)"
                  ><template #icon><DeleteOutlined /></template
                ></a-button>
              </a-tooltip>
            </div>
          </template>
        </template>
      </a-table>

      <div class="rc-pagination flex justify-end pd-16">
        <span>{{
          t("ruleCenter.pagination", {
            start: rules.length > 0 ? (currentPage - 1) * pageSize + 1 : 0,
            end: (currentPage - 1) * pageSize + rules.length,
            total: filteredRules.length,
          })
        }}</span>
        <a-pagination
          :current="currentPage"
          :page-size="pageSize"
          :total="filteredRules.length"
          :show-size-changer="false"
          @change="handlePageChange"
        />
      </div>
    </a-card>
    <RuleModal
      v-model:open="modalOpen"
      :mode="modalMode"
      :rule="activeRule"
      :loading="detailLoading"
    />
  </main>
</template>

<style scoped lang="less">
.rule-center-page {
  min-height: 100%;
  color: var(--dm-text);
}
.rule-center-summary,
.rule-center-data {
  background: var(--dm-bg-container);
}
.rc-summary {
  align-items: center;
}
.rc-category {
  margin-bottom: 8px;
  color: var(--dm-primary);
  font-size: 0.12rem;
  font-weight: 600;
}
.rc-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 0.28rem;
  line-height: 1.35;
}
.rc-description,
.rc-row-description,
.rc-conditions {
  color: var(--dm-text-3);
}
.rc-description {
  margin: 8px 0 0;
}
.rc-search {
  width: min(5.2rem, 100%);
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
.rc-pagination {
  align-items: center;
  gap: 20px;
  border-top: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
}
@media (width <= 48rem) {
  .rc-summary {
    align-items: stretch;
    flex-direction: column;
  }
  .rc-summary :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
