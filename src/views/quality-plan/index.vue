<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { message, Modal } from "ant-design-vue";
import type { TableColumnsType } from "ant-design-vue";
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";

import {
  createQualityPlanApi,
  deleteQualityPlanApi,
  getQualityPlanErrorMessage,
  getQualityPlanDetailApi,
  getQualityPlanListApi,
  QUALITY_PLAN_DEFAULT_PAGE,
  QUALITY_PLAN_DEFAULT_PAGE_SIZE,
  updateQualityPlanApi,
  type QualityPlan,
  type QualityPlanInput,
  type QualityPlanListItem,
} from "@/api/quality-plan";
import QualityPlanModal from "./components/QualityPlanModal.vue";

type QualityPlanModalMode = "create" | "view" | "edit";

const { t } = useI18n();

const qualityPlans = ref<QualityPlanListItem[]>([]);
const searchInput = ref("");
const submittedKeyword = ref("");
const currentPage = ref(QUALITY_PLAN_DEFAULT_PAGE);
const pageSize = QUALITY_PLAN_DEFAULT_PAGE_SIZE;
const total = ref(0);
const loading = ref(false);
const loadFailed = ref(false);
const loadErrorMessage = ref("");
const modalOpen = ref(false);
const modalMode = ref<QualityPlanModalMode>("create");
const modalPlan = ref<QualityPlan | null>(null);
const detailLoading = ref(false);
const submitting = ref(false);
const deletingPlanId = ref<number | null>(null);
let latestRequestId = 0;

const columns = computed<TableColumnsType<QualityPlanListItem>>(() => [
  {
    title: t("qualityPlan.table.plan"),
    dataIndex: "name",
    key: "plan",
  },
  {
    title: t("qualityPlan.table.levels"),
    key: "levels",
    width: 160,
  },
  {
    title: t("qualityPlan.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 148,
  },
]);

const emptyDescription = computed(() =>
  submittedKeyword.value
    ? t("qualityPlan.empty.search")
    : t("qualityPlan.empty.default"),
);

/** 查询当前关键词和页码对应的质量方案，并忽略已过期请求的结果。 */
async function loadQualityPlans() {
  const requestId = ++latestRequestId;
  loading.value = true;
  loadFailed.value = false;
  loadErrorMessage.value = "";

  try {
    const result = await getQualityPlanListApi({
      keyword: submittedKeyword.value,
      page: currentPage.value,
      pageSize,
    });

    // 搜索或翻页可能产生并发请求，只允许最后一次请求更新页面。
    if (requestId !== latestRequestId) {
      return;
    }

    qualityPlans.value = result.list;
    total.value = result.total;
  } catch (error) {
    // 请求失败时清空旧列表，避免用户把过期结果误认为当前查询结果。
    if (requestId === latestRequestId) {
      qualityPlans.value = [];
      total.value = 0;
      loadFailed.value = true;
      loadErrorMessage.value = getQualityPlanErrorMessage(
        error,
        t("qualityPlan.loadFailed.description"),
      );
    }
  } finally {
    if (requestId === latestRequestId) {
      loading.value = false;
    }
  }
}

/** 提交搜索；相同关键词不重复请求，避免 Enter 后失焦触发两次查询。 */
function handleSearch() {
  const keyword = searchInput.value.trim();

  if (keyword === submittedKeyword.value) {
    return;
  }

  submittedKeyword.value = keyword;
  currentPage.value = QUALITY_PLAN_DEFAULT_PAGE;
  void loadQualityPlans();
}

/** 清空搜索框时立即恢复第一页全量数据。 */
function handleSearchInputChange(event: Event) {
  const value = (event.target as HTMLInputElement).value;

  if (!value && submittedKeyword.value) {
    searchInput.value = "";
    handleSearch();
  }
}

/** 切换页码时保留已提交关键词并重新查询。 */
function handlePageChange(page: number) {
  if (page === currentPage.value) {
    return;
  }

  currentPage.value = page;
  void loadQualityPlans();
}

/** 失败状态下按当前查询条件重新请求。 */
function handleRetry() {
  void loadQualityPlans();
}

/** 格式化分页范围和总数，保持与数据集管理列表一致。 */
function formatPaginationTotal(totalCount: number, range: [number, number]) {
  return t("qualityPlan.paginationTotal", {
    end: range[1],
    start: range[0],
    total: totalCount,
  });
}

/** 打开新建弹窗，表单由弹窗组件生成默认层级。 */
function handleCreate() {
  modalMode.value = "create";
  modalPlan.value = null;
  modalOpen.value = true;
}

/** 加载详情后打开查看或编辑弹窗，避免先展示旧方案内容。 */
async function handleOpenPlan(
  plan: QualityPlanListItem,
  mode: Exclude<QualityPlanModalMode, "create">,
) {
  modalMode.value = mode;
  modalPlan.value = null;
  modalOpen.value = true;
  detailLoading.value = true;

  try {
    modalPlan.value = await getQualityPlanDetailApi(plan.id);
  } catch (error) {
    modalOpen.value = false;
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.detailFailed")),
    );
  } finally {
    detailLoading.value = false;
  }
}

/** 接收弹窗表单并调用对应的创建或更新 Mock API。 */
async function handlePlanSubmit(input: QualityPlanInput) {
  if (submitting.value) {
    return;
  }

  submitting.value = true;

  try {
    if (modalMode.value === "edit" && modalPlan.value) {
      await updateQualityPlanApi(modalPlan.value.id, input);
      message.success(t("qualityPlan.feedback.updateSuccess"));
    } else {
      await createQualityPlanApi(input);
      currentPage.value = QUALITY_PLAN_DEFAULT_PAGE;
      message.success(t("qualityPlan.feedback.createSuccess"));
    }

    modalOpen.value = false;
    await loadQualityPlans();
  } catch (error) {
    message.error(
      getQualityPlanErrorMessage(error, t("qualityPlan.feedback.submitFailed")),
    );
  } finally {
    submitting.value = false;
  }
}

/** 删除方案前二次确认，并在删除当前页最后一条时回退上一页。 */
function handleDelete(plan: QualityPlanListItem) {
  Modal.confirm({
    title: t("qualityPlan.confirm.removePlanTitle"),
    content: t("qualityPlan.confirm.removePlanContent", { name: plan.name }),
    okType: "danger",
    okText: t("qualityPlan.actions.confirmDelete"),
    cancelText: t("qualityPlan.actions.cancel"),
    onOk: async () => {
      deletingPlanId.value = plan.id;
      const shouldGoPreviousPage =
        currentPage.value > QUALITY_PLAN_DEFAULT_PAGE &&
        qualityPlans.value.length === 1;

      try {
        await deleteQualityPlanApi(plan.id);

        if (shouldGoPreviousPage) {
          currentPage.value -= 1;
        }

        message.success(t("qualityPlan.feedback.deleteSuccess"));
        await loadQualityPlans();
      } catch (error) {
        message.error(
          getQualityPlanErrorMessage(
            error,
            t("qualityPlan.feedback.deleteFailed"),
          ),
        );
      } finally {
        deletingPlanId.value = null;
      }
    },
  });
}

onMounted(() => {
  void loadQualityPlans();
});
</script>

<template>
  <main class="quality-plan-page">
    <a-card class="quality-plan-summary-card" :bordered="false">
      <div class="quality-plan-summary flex-between gap-24">
        <div class="flex-1">
          <div class="quality-plan-category m-b-8">
            {{ $t("qualityPlan.category") }}
          </div>

          <div class="flex items-center gap-10 flex-wrap">
            <h1 class="quality-plan-title">
              {{ $t("qualityPlan.title") }}
            </h1>
            <a-tag color="blue">
              {{ $t("qualityPlan.recordCount", { count: total }) }}
            </a-tag>
          </div>

          <p class="quality-plan-description m-t-8 m-b-0">
            {{ $t("qualityPlan.description") }}
          </p>
        </div>

        <a-button type="primary" @click="handleCreate">
          <template #icon>
            <PlusOutlined />
          </template>
          {{ $t("qualityPlan.actions.create") }}
        </a-button>
      </div>
    </a-card>

    <a-card class="quality-plan-data-card m-t-16" :bordered="false">
      <a-input
        v-model:value="searchInput"
        class="quality-plan-search m-b-12"
        :placeholder="$t('qualityPlan.search.placeholder')"
        :maxlength="100"
        allow-clear
        @press-enter="handleSearch"
        @blur="handleSearch"
        @change="handleSearchInputChange"
      >
        <template #prefix>
          <SearchOutlined class="quality-plan-search-icon" />
        </template>
      </a-input>

      <a-result
        v-if="loadFailed"
        status="error"
        :title="$t('qualityPlan.loadFailed.title')"
        :sub-title="loadErrorMessage"
      >
        <template #extra>
          <a-button type="primary" @click="handleRetry">
            {{ $t("qualityPlan.actions.retry") }}
          </a-button>
        </template>
      </a-result>

      <template v-else>
        <a-table
          row-key="id"
          :columns="columns"
          :data-source="qualityPlans"
          :loading="loading"
          :pagination="false"
          :scroll="{ x: 720 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'plan'">
              <strong class="quality-plan-name">{{ record.name }}</strong>
              <span class="quality-plan-row-description m-t-4">
                {{ record.description || $t("qualityPlan.descriptionEmpty") }}
              </span>
            </template>

            <template v-else-if="column.key === 'levels'">
              <span class="quality-plan-level-count">
                {{ $t("qualityPlan.levelCount", { count: record.levelCount }) }}
              </span>
            </template>

            <template v-else-if="column.key === 'actions'">
              <div class="table-actions">
                <a-tooltip :title="$t('qualityPlan.actions.view')">
                  <a-button
                    :aria-label="$t('qualityPlan.actions.view')"
                    @click="handleOpenPlan(record, 'view')"
                  >
                    <template #icon><EyeOutlined /></template>
                  </a-button>
                </a-tooltip>
                <a-tooltip :title="$t('qualityPlan.actions.edit')">
                  <a-button
                    :aria-label="$t('qualityPlan.actions.edit')"
                    @click="handleOpenPlan(record, 'edit')"
                  >
                    <template #icon><EditOutlined /></template>
                  </a-button>
                </a-tooltip>
                <a-tooltip :title="$t('qualityPlan.actions.delete')">
                  <a-button
                    danger
                    :loading="deletingPlanId === record.id"
                    :aria-label="$t('qualityPlan.actions.delete')"
                    @click="handleDelete(record)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </a-tooltip>
              </div>
            </template>
          </template>

          <template #emptyText>
            <a-empty :description="emptyDescription" />
          </template>
        </a-table>

        <div
          v-if="total > 0 && !loading"
          class="quality-plan-pagination flex justify-end pd-16"
        >
          <a-pagination
            :current="currentPage"
            :page-size="pageSize"
            :show-total="formatPaginationTotal"
            :total="total"
            :show-size-changer="false"
            @change="handlePageChange"
          />
        </div>
      </template>
    </a-card>

    <QualityPlanModal
      v-model:open="modalOpen"
      :mode="modalMode"
      :plan="modalPlan"
      :detail-loading="detailLoading"
      :submitting="submitting"
      @submit="handlePlanSubmit"
    />
  </main>
</template>

<style scoped lang="less">
.quality-plan-page {
  min-height: 100%;
  color: var(--dm-text);
}

.quality-plan-summary-card,
.quality-plan-data-card {
  background: var(--dm-bg-container);
}

.quality-plan-pagination {
  border-top: 1px solid var(--dm-border-2);
}

.quality-plan-summary {
  align-items: center;
}

.quality-plan-category {
  color: var(--dm-primary);
  font-size: 0.12rem;
  font-weight: 600;
}

.quality-plan-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 0.28rem;
  line-height: 1.35;
}

.quality-plan-description,
.quality-plan-row-description,
.quality-plan-level-count {
  color: var(--dm-text-3);
}

.quality-plan-description {
  line-height: 1.5;
}

.quality-plan-search {
  width: min(4.96rem, 100%);
}

.quality-plan-search-icon {
  color: var(--dm-text-3);
}

.quality-plan-name,
.quality-plan-row-description {
  display: block;
}

.quality-plan-name {
  color: var(--dm-text);
}

.quality-plan-row-description {
  max-width: 7.68rem;
  overflow: hidden;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (width <= 48rem) {
  .quality-plan-summary {
    align-items: stretch;
    flex-direction: column;
  }

  .quality-plan-summary :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
