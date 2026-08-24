<script
  setup
  lang="ts"
  generic="RecordType extends object = Record<string, unknown>"
>
import { computed, h, ref, useAttrs, useSlots, watch } from "vue";
import { useI18n } from "vue-i18n";
import ATable from "ant-design-vue/es/table";
import APopover from "ant-design-vue/es/popover";
import AButton from "ant-design-vue/es/button";
import AEmpty from "ant-design-vue/es/empty";
import { BarsOutlined } from "@ant-design/icons-vue";
import ColumnManager from "./ColumnManager.vue";
import utils from "@/utils";
import { deepFilter, deepMap } from "@/utils/tree";
import type { TableProps, TablePaginationConfig } from "ant-design-vue";
import type {
  DmTableColumn,
  DmTableProps,
  DmTableRuntimeColumn,
} from "./types";
import DmFilterDropdown from "./filters/DmFilterDropdown.vue";
import { matchesDmFilter } from "./utils/dm-filter";

// 全局注册器会统一增加 Dm 前缀，因此组件自身只声明业务名称。
defineOptions({ name: "AppTable", inheritAttrs: false });

const props = withDefaults(defineProps<DmTableProps<RecordType>>(), {
  tableTitle: false,
  pagination: true,
  columnManager: true,
  // Vue 会把缺省 Boolean Prop 解析为 false，这里恢复 a-table 的原生默认值。
  showHeader: true,
});

const { t } = useI18n();
const attrs = useAttrs();
const slots = useSlots();
const columnState = ref<DmTableRuntimeColumn[]>([]);
const initialColumns = ref<DmTableRuntimeColumn[]>([]);
const paginationCurrent = ref(
  typeof props.pagination === "object"
    ? (props.pagination.current ?? props.pagination.defaultCurrent ?? 1)
    : 1,
);
const paginationPageSize = ref(
  typeof props.pagination === "object"
    ? (props.pagination.pageSize ?? props.pagination.defaultPageSize ?? 10)
    : 10,
);

/** 空数据加载期间仍渲染 a-table，只有稳定空状态才交给平台 AEmpty 托管。 */
const isTableLoading = computed(() =>
  typeof props.loading === "boolean"
    ? props.loading
    : Boolean(props.loading?.spinning),
);
const showEmptyState = computed(
  () => !isTableLoading.value && (props.dataSource?.length ?? 0) === 0,
);

watch(
  () => props.columns,
  (columns: DmTableColumn<RecordType>[]) => {
    const snapshot = utils.cloneDeep(columns) as DmTableRuntimeColumn[];
    columnState.value = snapshot;
    initialColumns.value = utils.cloneDeep(snapshot);
  },
  { immediate: true },
);

watch(
  () => props.dataSource,
  () => {
    // 受控 current 由调用方负责；非受控分页在查询结果变化后统一回到第一页。
    if (
      props.pagination !== false &&
      (typeof props.pagination !== "object" ||
        props.pagination.current === undefined)
    ) {
      paginationCurrent.value = 1;
    }
  },
);

/** 判断列自身是否允许显示；分组列还会在 deepFilter 中检查可见子列。 */
function isColumnVisible(column: DmTableRuntimeColumn): boolean {
  if (typeof column.visible === "boolean") return column.visible;
  return column.visible?.value ?? true;
}

/** 按 dataIndex 读取普通字段或嵌套字段值。 */
function getRecordValue(
  record: RecordType,
  dataIndex: DmTableRuntimeColumn["dataIndex"],
): unknown {
  const source = record as Record<string, unknown>;

  if (Array.isArray(dataIndex)) {
    return dataIndex.reduce<unknown>(
      (value, key) =>
        (value as Record<string, unknown> | undefined)?.[String(key)],
      source,
    );
  }
  return dataIndex === undefined ? undefined : source[String(dataIndex)];
}

/** 递归把所有叶子列的 dmFilter 转换成 a-table 原生过滤配置。 */
const mappedColumns = computed(() =>
  deepMap<DmTableRuntimeColumn, DmTableRuntimeColumn>(
    columnState.value,
    (column) => {
      if (
        column.children?.length ||
        !column.dmFilter ||
        column.filterDropdown
      ) {
        return { ...column };
      }
      const dmFilter = column.dmFilter;
      return {
        ...column,
        filterDropdown: (scope: Record<string, unknown>) =>
          h(DmFilterDropdown, { config: dmFilter, ...scope }),
        onFilter: (value: unknown, record: RecordType) =>
          matchesDmFilter(
            getRecordValue(record, column.dataIndex),
            dmFilter,
            value as never,
          ),
      };
    },
  ),
);

/** 递归移除隐藏列，并避免保留没有可见子列的空分组表头。 */
const filterColumns = computed(() =>
  deepFilter(mappedColumns.value, (column) => {
    if (!isColumnVisible(column)) return false;
    return !column.children || column.children.length > 0;
  }),
);

/** 运行时列源自完整原生列，仅在传给 a-table 的边界恢复原生类型。 */
const tableColumns = computed(
  () => filterColumns.value as unknown as TableProps["columns"],
);
const showColumnManager = computed(
  () =>
    props.columnManager !== false &&
    (typeof props.columnManager === "boolean" ||
      props.columnManager?.enabled !== false),
);
const columnManagerTitle = computed(() => {
  if (props.columnManager && typeof props.columnManager === "object") {
    return (
      props.columnManager.title ?? t("components.table.columnManager.title")
    );
  }
  return t("components.table.columnManager.title");
});
const forwardedSlotNames = computed(() =>
  Object.keys(slots).filter(
    (slotName) => slotName !== "titleTool" && slotName !== "emptyText",
  ),
);
/** 过滤平台自有 Props，保留所有原生 Table Props 交给 a-table。 */
const tableProps = computed(() => {
  const forwarded = { ...props } as Partial<TableProps> &
    Record<string, unknown>;
  delete forwarded.tableTitle;
  delete forwarded.columnManager;
  delete forwarded.columns;
  delete forwarded.pagination;
  delete forwarded.scroll;
  return forwarded;
});

/** 默认让表体使用容器剩余高度滚动，同时保留调用方的横向滚动配置。 */
const resolvedScroll = computed<TableProps["scroll"]>(() => ({
  ...props.scroll,
  y: props.scroll?.y ?? "100%",
}));

/** 仅补充分页默认值，调用方显式传入的配置和回调保持优先。 */
const resolvedPagination = computed<false | TablePaginationConfig>(() => {
  if (props.pagination === false) {
    return false;
  }

  // Vue 的布尔属性推断可能产生 true；原生 a-table 中 true 等价于默认配置。
  const pagination: TablePaginationConfig =
    props.pagination && typeof props.pagination === "object"
      ? props.pagination
      : {};
  const defaultShowTotal = (total: number, range: [number, number]): string =>
    t("ruleCenter.pagination", {
      start: range[0],
      end: range[1],
      total,
    });

  /** 同步非受控页码和页大小，再调用业务侧原生分页回调。 */
  const handlePaginationChange = (current: number, pageSize: number): void => {
    const pageSizeChanged = pageSize !== paginationPageSize.value;

    if (pagination.current === undefined) {
      paginationCurrent.value = pageSizeChanged ? 1 : current;
    }
    if (pagination.pageSize === undefined) paginationPageSize.value = pageSize;
    pagination.onChange?.(pageSizeChanged ? 1 : current, pageSize);
  };

  return {
    ...pagination,
    current: pagination.current ?? paginationCurrent.value,
    pageSize: pagination.pageSize ?? paginationPageSize.value,
    showSizeChanger: pagination.showSizeChanger ?? true,
    pageSizeOptions: pagination.pageSizeOptions ?? ["10", "20", "50"],
    showTotal: pagination.showTotal ?? defaultShowTotal,
    onChange: handlePaginationChange,
  } satisfies TablePaginationConfig;
});

/** `$attrs` 主要承载未声明属性和原生事件监听器，必须继续透传。 */
const mergedTableProps = computed<Partial<TableProps>>(
  () =>
    ({
      ...tableProps.value,
      ...attrs,
      pagination: resolvedPagination.value,
      scroll: resolvedScroll.value,
    }) as Partial<TableProps>,
);

/** 字段显隐变更只更新列配置，并向外派发完整列快照。 */
function handleColumnChange(columns: DmTableRuntimeColumn[]) {
  columnState.value = utils.cloneDeep(columns);
  emit("column-change", columns as unknown as DmTableColumn<RecordType>[]);
}

/** 恢复首次传入的列显隐和顺序配置。 */
function handleColumnReset(): void {
  columnState.value = utils.cloneDeep(initialColumns.value);
  emit(
    "column-change",
    columnState.value as unknown as DmTableColumn<RecordType>[],
  );
}

const emit = defineEmits<{
  (event: "column-change", columns: DmTableColumn<RecordType>[]): void;
}>();
</script>

<template>
  <section class="dm-table">
    <header
      v-if="props.tableTitle !== false || $slots.titleTool || showColumnManager"
      class="dm-table__header"
    >
      <h3 v-if="props.tableTitle" class="dm-table__title font-lg">
        {{ props.tableTitle }}
      </h3>
      <div class="dm-table__tools">
        <slot name="titleTool" />
        <APopover
          v-if="showColumnManager"
          trigger="click"
          placement="bottomRight"
        >
          <template #content>
            <ColumnManager
              :columns="columnState"
              :config="props.columnManager"
              @change="handleColumnChange"
              @reset="handleColumnReset"
            />
          </template>
          <a-tooltip :title="columnManagerTitle">
            <AButton size="large" :aria-label="columnManagerTitle">
              <template #icon><BarsOutlined /></template>
            </AButton>
          </a-tooltip>
        </APopover>
      </div>
    </header>
    <div class="dm-table__content">
      <ATable v-bind="mergedTableProps" :columns="tableColumns">
        <template #emptyText />
        <template
          v-for="slotName in forwardedSlotNames"
          #[slotName]="slotProps"
        >
          <slot :name="slotName" v-bind="slotProps ?? {}" />
        </template>
      </ATable>
      <div v-if="showEmptyState" class="dm-table__empty">
        <slot name="emptyText">
          <AEmpty :description="t('components.table.empty')" />
        </slot>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dm-table {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.dm-table__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.dm-table__title {
  display: flex;
  align-items: center;
  margin: 0;
  font-weight: 600;
}
.dm-table__title::before {
  display: inline-block;
  width: 4px;
  height: 18px;
  margin-right: 10px;
  background: var(--dm-primary);
  content: "";
}
.dm-table__tools {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-left: auto;
}
.dm-table__column-manager-label {
  margin-left: 4px;
}
.dm-table__content {
  display: flex;
  flex: 1;
  position: relative;
  min-height: 0;
}
.dm-table__empty {
  display: flex;
  position: absolute;
  z-index: 1;
  inset: 0;
  align-items: center;
  justify-content: center;
  padding: 55px 0 64px;
  pointer-events: none;
}
.dm-table :deep(.ant-table-wrapper),
.dm-table :deep(.ant-spin-nested-loading),
.dm-table :deep(.ant-spin-container) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.dm-table :deep(.ant-table),
.dm-table :deep(.ant-table-container),
.dm-table :deep(.ant-table-body) {
  flex: 1;
  min-height: 0;
}
.dm-table :deep(.ant-table-container) {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.dm-table :deep(.ant-table-header) {
  position: relative;
  z-index: 2;
  flex: 0 0 auto;
  background: var(--dm-bg-container);
}
.dm-table :deep(.ant-table-body) {
  /* Ant 的内联 max-height: 100% 未扣除表头，会把横向滚动条挤到分页下方。 */
  height: 0;
  max-height: none !important;
  /* Ant 固定表头默认强制使用 scroll，内容不足时也会保留右侧滚动条。 */
  overflow-y: auto !important;
  .ant-table-placeholder {
    display: none;
  }
}
.dm-table :deep(.ant-table-wrapper .ant-table-thead > tr > th) {
  padding: 10px 16px;
}
.dm-table :deep(.ant-spin-nested-loading > div > .ant-spin) {
  max-height: 100%;
}
.dm-table :deep(.ant-pagination) {
  position: relative;
  z-index: 2;
  flex: 0 0 auto;
  margin-bottom: 0;
  background: var(--dm-bg-container);
}
</style>
