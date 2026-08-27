<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import {
  deleteAnnotationTypeApi,
  getAnnotationTypePageApi,
  type AnnotationTypeRecord,
} from "@/api/development-config";
import type { EditableAnnotationType } from "./CreateAnnotationTypeModal.vue";

const props = defineProps<{ refreshKey?: number }>();
const emit = defineEmits<{
  (event: "create"): void;
  (event: "edit", record: EditableAnnotationType): void;
}>();
const { t } = useI18n();
const records = ref<AnnotationTypeRecord[]>([]);
const searchKeyword = ref("");
const currentPage = ref(1);
const pageSize = ref(10);
const pageSizeOptions = [5, 10, 20, 50, 100].map(String);
const total = ref(0);
const loading = ref(false);

/** 查询标注类型接口数据，并同步当前筛选条件和分页状态。 */
async function loadRecords(): Promise<void> {
  loading.value = true;
  try {
    const result = await getAnnotationTypePageApi({
      keyword: searchKeyword.value.trim() || undefined,
      pageNo: currentPage.value,
      pageSize: pageSize.value,
      status: "ENABLED",
    });
    records.value = Array.isArray(result?.list) ? result.list : [];
    total.value = result?.total ?? 0;
    if (result?.pageNo && result.pageNo !== currentPage.value) {
      currentPage.value = result.pageNo;
    }
  } catch {
    records.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

/** 暴露刷新方法，供新增或编辑成功后重新获取列表。 */
async function reload(): Promise<void> {
  await loadRecords();
}
defineExpose({ reload });
onMounted(reload);
watch(() => props.refreshKey, reload);
watch(searchKeyword, () => {
  currentPage.value = 1;
  void loadRecords();
});

/** 使用与成员管理一致的分页事件，同时重新请求接口数据。 */
function handlePaginationChange(page: number, size: number): void {
  currentPage.value = page;
  pageSize.value = size;
  void loadRecords();
}

/** 使用接口删除当前记录，后端拒绝时保持列表不变。 */
function handleDelete(record: AnnotationTypeRecord): void {
  Modal.confirm({
    title: t("developmentConfig.annotationType.deleteModal.title"),
    content: t("developmentConfig.annotationType.deleteModal.description", {
      name: record.annotationTypeName,
    }),
    cancelText: t("developmentConfig.annotationType.deleteModal.cancel"),
    okText: t("developmentConfig.annotationType.deleteModal.confirm"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: async () => {
      if (record.isUsed) return;
      try {
        await deleteAnnotationTypeApi(record.annotationTypeId);
        message.success(t("developmentConfig.annotationType.feedback.deleted"));
        await loadRecords();
      } catch (error: unknown) {
        message.error(
          error instanceof Error && error.message
            ? error.message
            : t("developmentConfig.annotationType.feedback.operationFailed"),
        );
      }
    },
  });
}

/** 将接口记录转换为编辑弹窗所需的数据结构。 */
function handleEdit(record: AnnotationTypeRecord): void {
  emit("edit", {
    key: record.annotationTypeId,
    name: record.annotationTypeName,
    designer: record.designerId,
    dataType: record.dataFormat,
    description: record.annotationTypeDesc,
  });
}

/** 按 Ant Design 分页范围生成中文总数说明。 */
function formatPaginationTotal(totalCount: number, range: [number, number]): string {
  return t("developmentConfig.annotationType.pagination.total", {
    start: range[0], end: range[1], total: totalCount,
  });
}
</script>

<template>
  <section :aria-label="t('developmentConfig.annotationType.title')" class="annotation-type-table">
    <header class="annotation-type-table__toolbar">
      <a-input v-model:value="searchKeyword" :placeholder="t('developmentConfig.annotationType.searchPlaceholder')" allow-clear size="large">
        <template #prefix><SearchOutlined /></template>
      </a-input>
      <a-button type="primary" size="large" @click="emit('create')">
        <template #icon><PlusOutlined /></template>
        {{ t("developmentConfig.annotationType.create") }}
      </a-button>
    </header>
    <a-spin :spinning="loading">
      <div class="annotation-type-table__scroll">
        <div class="annotation-type-table__content" role="table">
          <div class="annotation-type-table__columns" role="row">
            <span role="columnheader">{{ t("developmentConfig.annotationType.fields.annotationType") }}</span>
            <span role="columnheader">{{ t("developmentConfig.annotationType.fields.dataType") }}</span>
            <span role="columnheader">{{ t("developmentConfig.annotationType.fields.designer") }}</span>
            <span class="text-right" role="columnheader">{{ t("developmentConfig.annotationType.fields.actions") }}</span>
          </div>
          <article v-for="record in records" :key="record.annotationTypeId" class="annotation-type-row" role="row">
            <div class="annotation-type-row__main" role="cell">
              <h3>{{ record.annotationTypeName }}</h3>
              <p>{{ record.annotationTypeDesc }}</p>
            </div>
            <div class="annotation-type-row__field" role="cell">{{ record.dataFormat }}</div>
            <div class="annotation-type-row__field" role="cell">{{ record.designerName }}</div>
            <div class="annotation-type-row__actions" role="cell">
              <a-button :disabled="record.isUsed" :aria-label="t('developmentConfig.annotationType.actions.edit')" :title="t('developmentConfig.annotationType.actions.edit')" shape="circle" @click="handleEdit(record)">
                <template #icon><EditOutlined /></template>
              </a-button>
              <a-button :disabled="record.isUsed" :aria-label="t('developmentConfig.annotationType.actions.delete')" :title="t('developmentConfig.annotationType.actions.delete')" danger shape="circle" @click="handleDelete(record)">
                <template #icon><DeleteOutlined /></template>
              </a-button>
            </div>
          </article>
          <div v-if="!loading && records.length === 0" class="annotation-type-table__empty">
            <a-empty :description="t('developmentConfig.annotationType.empty')" />
          </div>
        </div>
      </div>
    </a-spin>
    <footer class="annotation-type-table__footer">
      <a-pagination
        :current="currentPage"
        :page-size="pageSize"
        :total="total"
        :page-size-options="pageSizeOptions"
        show-size-changer
        :show-total="formatPaginationTotal"
        size="small"
        @change="handlePaginationChange"
      />
    </footer>
  </section>
</template>

<style scoped lang="less">
.annotation-type-table { overflow: hidden; border: 1px solid var(--dm-border-2); border-radius: 0.08rem; background: var(--dm-bg-container); box-shadow: 0 1px 4px rgb(15 23 42 / 3%); }
.annotation-type-table__toolbar { display: flex; justify-content: space-between; gap: 24px; align-items: center; padding: 16px 20px 12px; }
.annotation-type-table__toolbar .ant-input-affix-wrapper { width: min(540px, 100%); }
.annotation-type-table__scroll { overflow-x: auto; margin: 0 16px; border: 1px solid var(--dm-border-2); border-radius: 0.08rem; }
.annotation-type-table__content { min-width: 1120px; }
.annotation-type-table__columns, .annotation-type-row { display: grid; grid-template-columns: minmax(420px, 1fr) 150px 320px 96px; gap: 24px; padding-right: 20px; padding-left: 20px; }
.annotation-type-table__columns { align-items: center; height: 40px; background: var(--dm-bg-layout); color: var(--dm-text-3); font-size: 0.12rem; font-weight: 600; }
.text-right { text-align: right; }
.annotation-type-row { align-items: center; min-height: 76px; padding-top: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--dm-border-2); }
.annotation-type-row:last-of-type { border-bottom: 0; }
.annotation-type-row__main { min-width: 0; }
.annotation-type-row h3 { margin: 0; font-size: 0.16rem; line-height: 1.5; }
.annotation-type-row__main p { overflow: hidden; margin: 5px 0 0; color: var(--dm-text-3); text-overflow: ellipsis; white-space: nowrap; }
.annotation-type-row__field { overflow: hidden; min-width: 0; color: var(--dm-text-3); text-overflow: ellipsis; white-space: nowrap; }
.annotation-type-row__actions { display: flex; justify-content: flex-end; gap: 8px; }
.annotation-type-row__actions .ant-btn { border-radius: 0.06rem; }
.annotation-type-table__empty { display: flex; align-items: center; justify-content: center; min-height: 180px; }
.annotation-type-table__footer { display: flex; justify-content: flex-end; align-items: center; min-height: 64px; padding: 0 20px; color: var(--dm-text-2); font-size: 0.12rem; }
.annotation-type-table__footer :deep(.ant-pagination) { margin: 0; }
@media (max-width: 720px) { .annotation-type-table__toolbar { align-items: stretch; flex-direction: column; } .annotation-type-table__toolbar .ant-input-affix-wrapper, .annotation-type-table__toolbar .ant-btn { width: 100%; } .annotation-type-table__footer { overflow-x: auto; justify-content: flex-start; } }
</style>
