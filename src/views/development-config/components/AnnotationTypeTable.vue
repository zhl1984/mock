<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { Modal } from "ant-design-vue";
import type {
  DataTypeValue,
  DesignerValue,
  EditableAnnotationType,
} from "./CreateAnnotationTypeModal.vue";

interface AnnotationTypeRecord {
  key: string;
  nameKey: string;
  descriptionKey: string;
  dataType: DataTypeValue;
  designer: DesignerValue;
  designerKey: string;
  used: boolean;
}

const { t } = useI18n();
const emit = defineEmits<{
  (event: "create"): void;
  (event: "edit", record: EditableAnnotationType): void;
}>();
const currentPage = ref(1);
const pageSize = ref(10);
const searchKeyword = ref("");

// 静态记录用于还原原型列表，接口确定后由页面传入或 API 数据替换。
const annotationTypes = ref<AnnotationTypeRecord[]>([
  {
    key: "lung-ct",
    nameKey: "developmentConfig.annotationType.items.lung.name",
    descriptionKey: "developmentConfig.annotationType.items.lung.description",
    dataType: "DICOM",
    designer: "ct",
    designerKey: "developmentConfig.designer.items.ct.title",
    used: true,
  },
  {
    key: "autonomous-driving-3d",
    nameKey: "developmentConfig.annotationType.items.autonomousDriving.name",
    descriptionKey:
      "developmentConfig.annotationType.items.autonomousDriving.description",
    dataType: "Waymo TFRecord",
    designer: "point-cloud",
    designerKey: "developmentConfig.designer.items.pointCloud.title",
    used: true,
  },
  {
    key: "abdomen-ct",
    nameKey: "developmentConfig.annotationType.items.abdomen.name",
    descriptionKey:
      "developmentConfig.annotationType.items.abdomen.description",
    dataType: "DICOM",
    designer: "ct",
    designerKey: "developmentConfig.designer.items.ct.title",
    used: true,
  },
  {
    key: "pelvis-ct",
    nameKey: "developmentConfig.annotationType.items.pelvis.name",
    descriptionKey: "developmentConfig.annotationType.items.pelvis.description",
    dataType: "DICOM",
    designer: "ct",
    designerKey: "developmentConfig.designer.items.ct.title",
    used: true,
  },
  {
    key: "head-neck-ct",
    nameKey: "developmentConfig.annotationType.items.headAndNeck.name",
    descriptionKey:
      "developmentConfig.annotationType.items.headAndNeck.description",
    dataType: "DICOM",
    designer: "ct",
    designerKey: "developmentConfig.designer.items.ct.title",
    used: true,
  },
]);

// 搜索同时覆盖名称、说明、数据格式和设计器，满足工具栏占位文案的检索范围。
const filteredAnnotationTypes = computed(() => {
  const keyword = searchKeyword.value.trim().toLocaleLowerCase();
  if (!keyword) {
    return annotationTypes.value;
  }

  return annotationTypes.value.filter((record) => {
    const searchableText = [
      t(record.nameKey),
      t(record.descriptionKey),
      record.dataType,
      t(record.designerKey),
    ]
      .join(" ")
      .toLocaleLowerCase();
    return searchableText.includes(keyword);
  });
});

// 当前页只渲染对应区间，接口分页接入后可以直接替换数据来源。
const paginatedAnnotationTypes = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value;
  return filteredAnnotationTypes.value.slice(start, start + pageSize.value);
});

// 筛选条件变化后回到第一页，避免停留在不存在的结果页。
watch(searchKeyword, () => {
  currentPage.value = 1;
});

/** 使用 Ant Design 确认删除，确认后移除当前静态列表记录。 */
function handleDelete(record: AnnotationTypeRecord): void {
  Modal.confirm({
    title: t("developmentConfig.annotationType.deleteModal.title"),
    content: t("developmentConfig.annotationType.deleteModal.description", {
      name: t(record.nameKey),
    }),
    cancelText: t("developmentConfig.annotationType.deleteModal.cancel"),
    okText: t("developmentConfig.annotationType.deleteModal.confirm"),
    okButtonProps: { danger: true },
    centered: true,
    onOk: () => {
      annotationTypes.value = annotationTypes.value.filter(
        (item) => item.key !== record.key,
      );
    },
  });
}

/** 将当前记录转换为编辑表单数据并交给页面打开编辑弹窗。 */
function handleEdit(record: AnnotationTypeRecord): void {
  emit("edit", {
    key: record.key,
    name: t(record.nameKey),
    designer: record.designer,
    dataType: record.dataType,
    description: t(record.descriptionKey),
  });
}

/** 按 Ant Design 分页范围生成与原型一致的总数说明。 */
function formatPaginationTotal(total: number, range: [number, number]): string {
  return t("developmentConfig.annotationType.pagination.total", {
    start: range[0],
    end: range[1],
    total,
  });
}
</script>

<template>
  <section
    :aria-label="t('developmentConfig.annotationType.title')"
    class="annotation-type-table"
  >
    <!-- 工具栏按新原型仅保留搜索和新建入口。 -->
    <header class="annotation-type-table__toolbar">
      <a-input
        v-model:value="searchKeyword"
        :placeholder="t('developmentConfig.annotationType.searchPlaceholder')"
        allow-clear
        size="large"
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
      <a-button type="primary" size="large" @click="emit('create')">
        <template #icon><PlusOutlined /></template>
        {{ t("developmentConfig.annotationType.create") }}
      </a-button>
    </header>

    <!-- 固定最小内容宽度，在窄屏通过外层滚动保留字段可读性。 -->
    <div class="annotation-type-table__scroll">
      <div class="annotation-type-table__content" role="table">
        <div class="annotation-type-table__columns" role="row">
          <span role="columnheader">
            {{ t("developmentConfig.annotationType.fields.annotationType") }}
          </span>
          <span role="columnheader">
            {{ t("developmentConfig.annotationType.fields.dataType") }}
          </span>
          <span role="columnheader">
            {{ t("developmentConfig.annotationType.fields.designer") }}
          </span>
          <span class="text-right" role="columnheader">
            {{ t("developmentConfig.annotationType.fields.actions") }}
          </span>
        </div>
        <article
          v-for="record in paginatedAnnotationTypes"
          :key="record.key"
          class="annotation-type-row"
          role="row"
        >
          <div class="annotation-type-row__main" role="cell">
            <h3>{{ t(record.nameKey) }}</h3>
            <p>{{ t(record.descriptionKey) }}</p>
          </div>

          <div class="annotation-type-row__field" role="cell">
            {{ record.dataType }}
          </div>

          <div class="annotation-type-row__field" role="cell">
            {{ t(record.designerKey) }}
          </div>

          <!-- 纯图标按钮通过 title 和 aria-label 保留清晰的操作含义。 -->
          <div class="annotation-type-row__actions" role="cell">
            <a-button
              :aria-label="t('developmentConfig.annotationType.actions.edit')"
              :title="t('developmentConfig.annotationType.actions.edit')"
              shape="circle"
              @click="handleEdit(record)"
            >
              <template #icon><EditOutlined /></template>
            </a-button>
            <a-button
              :aria-label="t('developmentConfig.annotationType.actions.delete')"
              :title="t('developmentConfig.annotationType.actions.delete')"
              danger
              shape="circle"
              @click="handleDelete(record)"
            >
              <template #icon><DeleteOutlined /></template>
            </a-button>
          </div>
        </article>

        <div
          v-if="paginatedAnnotationTypes.length === 0"
          class="annotation-type-table__empty"
        >
          <a-empty
            :description="t('developmentConfig.annotationType.empty')"
            :image="null"
          />
        </div>
      </div>
    </div>

    <!-- 分页使用真实控件，为后续接口分页保留一致的交互结构。 -->
    <footer class="annotation-type-table__footer">
      <a-pagination
        v-model:current="currentPage"
        v-model:page-size="pageSize"
        :total="filteredAnnotationTypes.length"
        :show-total="formatPaginationTotal"
        show-size-changer
        size="small"
      />
    </footer>
  </section>
</template>

<style scoped lang="less">
/* 列表外壳形成截图中的完整白色业务面板。 */
.annotation-type-table {
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 0.08rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}

.annotation-type-table__toolbar {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: center;
  padding: 16px 20px 12px;
}

.annotation-type-table__toolbar .ant-input-affix-wrapper {
  width: min(540px, 100%);
}

.annotation-type-table__scroll {
  overflow-x: auto;
  margin: 0 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 0.08rem;
}

/* 固定列结构对应名称、数据类型、设计器和操作四个区域。 */
.annotation-type-table__content {
  min-width: 1120px;
}

.annotation-type-table__columns,
.annotation-type-row {
  display: grid;
  grid-template-columns: minmax(420px, 1fr) 150px 320px 96px;
  gap: 24px;
  padding-right: 20px;
  padding-left: 20px;
}

.annotation-type-table__columns {
  align-items: center;
  height: 40px;
  background: var(--dm-bg-layout);
  color: var(--dm-text-3);
  font-size: 0.12rem;
  font-weight: 600;
}

.text-right {
  text-align: right;
}

.annotation-type-row {
  align-items: center;
  min-height: 76px;
  padding-top: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--dm-border-2);
}

.annotation-type-row:last-of-type {
  border-bottom: 0;
}

.annotation-type-row__main {
  min-width: 0;
}

.annotation-type-row h3 {
  margin: 0;
  font-size: 0.16rem;
  line-height: 1.5;
}

.annotation-type-row__main p {
  overflow: hidden;
  margin: 5px 0 0;
  color: var(--dm-text-3);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.annotation-type-row__field {
  overflow: hidden;
  min-width: 0;
  color: var(--dm-text-3);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.annotation-type-row__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.annotation-type-row__actions .ant-btn {
  border-radius: 0.06rem;
}

.annotation-type-table__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 180px;
}

/* 页脚将分页固定在右侧，与原型阅读方向一致。 */
.annotation-type-table__footer {
  display: flex;
  justify-content: flex-end;
  min-height: 58px;
  padding: 14px 24px;
}

/* 窄屏允许标题操作换行，列表内容继续横向滚动。 */
@media (max-width: 720px) {
  .annotation-type-table__toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .annotation-type-table__toolbar .ant-input-affix-wrapper,
  .annotation-type-table__toolbar .ant-btn {
    width: 100%;
  }

  .annotation-type-table__footer {
    overflow-x: auto;
    justify-content: flex-start;
  }
}
</style>
