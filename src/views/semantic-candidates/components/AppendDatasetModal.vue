<script setup lang="ts">
import { computed, h, ref, shallowRef, watch } from "vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { Radio } from "ant-design-vue";
import AppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import {
  appendCandidatesToDataset,
  type AppendCandidatesResult,
} from "@/api/semantic-search";
import {
  getAppendDatasetTargets,
  type AppendDatasetTarget,
} from "@/api/semantic-search/append-targets";
import { useSearchText } from "@/views/semantic-search/useText";

const props = defineProps<{ open: boolean; sampleIds: string[] }>();
const emit = defineEmits<{
  cancel: [];
  complete: [result: AppendCandidatesResult];
}>();
const { tr } = useSearchText();
const targets = shallowRef<AppendDatasetTarget[]>([]);
const keyword = ref("");
const page = ref(1);
const selected = ref<number>();
const loading = ref(false);
const submitting = ref(false);
const loadError = ref("");
const submitError = ref("");
let request = 0;
const rows = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase();
  return targets.value.filter(
    (row) =>
      !query ||
      row.datasetCode.includes(query) ||
      String(row.id).includes(query) ||
      row.name.toLocaleLowerCase().includes(query),
  );
});
const visibleRows = computed(() =>
  rows.value.slice((page.value - 1) * 10, page.value * 10),
);
// Use a normal selection column: this table's native synthetic selection column lacks cell metadata.
const columns = computed<DmTableColumn<AppendDatasetTarget>[]>(() => [
  {
    title: "",
    key: "selection",
    width: 44,
    customRender: ({ record }) =>
      h(Radio, {
        checked: selected.value === record.id,
        disabled: record.disabled || submitting.value,
        "aria-label": record.name,
        onChange: () => handleSelect([record.id]),
      }),
  },
  { title: tr("appendDatasetId"), dataIndex: "datasetCode", width: 170 },
  { title: tr("name"), dataIndex: "name", ellipsis: true },
  {
    title: tr("appendDataType"),
    key: "dataType",
    width: 100,
    customRender: () => tr("appendImageType"),
  },
]);
const pagination = computed(() => ({
  current: page.value,
  total: rows.value.length,
  pageSize: 10,
  showSizeChanger: false,
  hideOnSinglePage: false,
}));
const confirmDisabled = computed(
  () =>
    loading.value ||
    !!loadError.value ||
    selected.value === undefined ||
    !props.sampleIds.length ||
    !targets.value.some((row) => row.id === selected.value && !row.disabled),
);

/** 仅接受实际可写且未运行任务的单个目标，跨页不丢失选择。 */
function handleSelect(keys: (string | number)[]): void {
  if (submitting.value) return;
  const id = keys[0];
  selected.value = typeof id === "number" ? id : undefined;
  submitError.value = "";
}
/** 公共表格维护固定10条分页，外部搜索重新从第一页开始。 */
function handlePage(query: DmTableQuery): void {
  page.value = query.pagination.current;
}
/** 重新读取同源目标；关闭或再次打开后丢弃旧加载响应。 */
async function load(): Promise<void> {
  const current = ++request;
  loading.value = true;
  loadError.value = "";
  try {
    const list = await getAppendDatasetTargets();
    if (current === request && props.open) targets.value = list;
  } catch (cause: unknown) {
    if (current === request)
      loadError.value =
        cause instanceof Error ? cause.message : tr("loadFailed");
  } finally {
    if (current === request) loading.value = false;
  }
}
/** 服务器一次完成追加和候选移除，失败保留输入；本组件不再单独调用移除接口。 */
async function handleConfirm(): Promise<void> {
  if (submitting.value || confirmDisabled.value || selected.value === undefined)
    return;
  submitting.value = true;
  submitError.value = "";
  try {
    const result = await appendCandidatesToDataset(selected.value, [
      ...props.sampleIds,
    ]);
    emit("complete", result);
  } catch (cause: unknown) {
    submitError.value = cause instanceof Error ? cause.message : tr("failed");
  } finally {
    submitting.value = false;
  }
}
/** 写入期间不允许取消或遮罩关闭，避免丢失事务结果。 */
function handleCancel(): void {
  if (!submitting.value) emit("cancel");
}
watch(keyword, () => {
  page.value = 1;
});
watch(
  () => props.open,
  (open) => {
    request++;
    if (!open) return;
    keyword.value = "";
    page.value = 1;
    selected.value = undefined;
    targets.value = [];
    submitError.value = "";
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <a-modal
    :open="open"
    :title="tr('appendExisting')"
    :width="800"
    centered
    :confirm-loading="submitting"
    :ok-text="tr('confirm')"
    :cancel-text="tr('cancel')"
    :ok-button-props="{ disabled: confirmDisabled }"
    :cancel-button-props="{ disabled: submitting }"
    :closable="!submitting"
    :mask-closable="!submitting"
    :keyboard="!submitting"
    @ok="handleConfirm"
    @cancel="handleCancel"
  >
    <div class="append-dataset-modal flex-column gap-16">
      <div class="acd-intro font-sm">
        {{ tr("appendHint", { count: sampleIds.length }) }}
      </div>
      <a-input
        v-model:value="keyword"
        :aria-label="tr('appendSearch')"
        :placeholder="tr('appendSearch')"
        :disabled="submitting"
        allow-clear
      >
        <template #prefix><SearchOutlined /></template>
      </a-input>
      <a-alert v-if="loadError" type="error" :message="loadError" show-icon
        ><template #action
          ><a-button size="small" @click="load">{{
            tr("retry")
          }}</a-button></template
        ></a-alert
      >
      <a-alert
        v-if="submitError"
        type="error"
        :message="submitError"
        role="alert"
        show-icon
      />
      <div class="acd-table">
        <AppTable
          :columns="columns"
          :data-source="visibleRows"
          mode="service"
          row-key="id"
          :pagination="pagination"
          :column-manager="false"
          :loading="loading"
          :scroll="{ x: 620 }"
          @filter="handlePage"
        >
          <template #emptyText>{{ tr("appendNoTargets") }}</template>
        </AppTable>
      </div>
    </div>
  </a-modal>
</template>

<style scoped>
.append-dataset-modal {
  height: min(640px, calc(90vh - 160px));
  min-height: 240px;
}
.acd-intro {
  color: var(--dm-text-3);
}
.acd-table {
  flex: 1;
  min-height: 0;
}
</style>
