<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import {
  TableOutlined,
  AppstoreOutlined,
  CloseOutlined,
} from "@ant-design/icons-vue";
import type { TableColumnsType } from "ant-design-vue";
import text from "@/locales/messages/salt";
import {
  snapshots,
  dimensions,
  type ClipSample,
  type RoundSnapshot,
} from "../model";
const props = defineProps<{
  rows: ClipSample[];
  total: number;
  page: number;
  view: "table" | "cards";
  active?: ClipSample;
  snapshot: RoundSnapshot;
  covered: Set<string>;
}>();
const emit = defineEmits<{
  select: [id: string | null];
  page: [value: number];
  view: [value: "table" | "cards"];
  close: [];
}>();
const body = ref<HTMLDivElement>();
const tableHeight = ref(160);
const columns: TableColumnsType<ClipSample> = [
  { title: text.id, dataIndex: "id", width: 136 },
  {
    title: text.description,
    dataIndex: "description",
    ellipsis: true,
    width: 270,
  },
  ...dimensions.map((d) => ({ title: d.label, dataIndex: d.key, width: 90 })),
  { title: text.frames, dataIndex: "frameCount", width: 70, align: "right" },
  { title: text.selectionRound, key: "selectionRound", width: 86 },
  { title: text.state, key: "state", width: 108 },
];
const annotated = computed(() => new Set(props.snapshot.annotatedIds));
const added = computed(() => new Set(props.snapshot.newlySelectedIds));
/** 未到达的选样轮次不提前显示，保证历史快照独立。 */
function selectionRound(id: string) {
  if (!annotated.value.has(id)) return "—";
  const selected = snapshots.find((snapshot) =>
    snapshot.newlySelectedIds.includes(id),
  );
  return selected ? `R${selected.round}` : "—";
}
/** 当前轮业务状态与查看态分开。 */
function status(id: string) {
  return added.value.has(id)
    ? text.newSample
    : annotated.value.has(id)
      ? text.historical
      : text.candidate;
}
/** 行与卡片均使用原始ID联动，不依赖变动行号。 */
function customRow(sample: ClipSample) {
  return {
    onClick: () => emit("select", sample.id),
    onKeydown: (event: KeyboardEvent) => {
      if (event.key === "Enter") emit("select", sample.id);
    },
    tabindex: 0,
    "aria-selected": sample.id === props.active?.id,
    "data-clip-id": sample.id,
  };
}
/** Ant表格行类由脚本映射，模板不嵌复杂状态判断。 */
function rowClass(sample: ClipSample) {
  return sample.id === props.active?.id ? "sp-row--selected" : "";
}
/** 云图选中后滚动到当前页中的真实行；不改变结果集。 */
async function scrollSelected() {
  await nextTick();
  body.value
    ?.querySelector(`[data-clip-id="${props.active?.id}"]`)
    ?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
watch(() => props.active?.id, scrollSelected);
watch(() => props.page, scrollSelected);
let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    tableHeight.value = Math.max(55, entries[0]!.contentRect.height - 38);
  });
  observer.observe(body.value!);
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<template>
  <section class="salt-samples">
    <header class="sp-header">
      <div class="sp-heading">
        <strong>{{ text.samples }}</strong
        ><span>{{ total.toLocaleString() }} {{ text.records }}</span>
      </div>
      <div class="sp-tools">
        <a-button
          :type="view === 'table' ? 'primary' : 'text'"
          :aria-pressed="view === 'table'"
          :title="text.table"
          :aria-label="text.table"
          @click="emit('view', 'table')"
          ><TableOutlined /></a-button
        ><a-button
          :type="view === 'cards' ? 'primary' : 'text'"
          :aria-pressed="view === 'cards'"
          :title="text.cards"
          :aria-label="text.cards"
          @click="emit('view', 'cards')"
          ><AppstoreOutlined /></a-button
        ><a-button
          type="text"
          :title="text.collapse"
          :aria-label="text.collapse"
          @click="emit('close')"
          ><CloseOutlined
        /></a-button>
      </div>
    </header>
    <div class="sp-content">
      <div ref="body" class="sp-body">
        <a-table
          v-if="view === 'table'"
          :data-source="rows"
          :columns="columns"
          row-key="id"
          :pagination="false"
          :scroll="{ x: 1240, y: tableHeight }"
          size="small"
          :custom-row="customRow"
          :row-class-name="rowClass"
          :locale="{ emptyText: text.empty }"
        >
          <template #bodyCell="{ column, record }"
            ><span v-if="column.key === 'selectionRound'">{{
              selectionRound(record.id)
            }}</span
            ><span
              v-else-if="column.key === 'state'"
              class="sp-state"
              :class="{ 'sp-state--new': added.has(record.id) }"
              >{{ status(record.id) }}</span
            ></template
          >
        </a-table>
        <div v-else class="sp-cards">
          <button
            v-for="sample in rows"
            :key="sample.id"
            class="sp-card"
            :class="{ 'sp-card--selected': sample.id === active?.id }"
            :data-clip-id="sample.id"
            @click="emit('select', sample.id)"
          >
            <img :src="sample.thumbnailUrl" :alt="text.preview" />
            <div>
              <strong>{{ sample.id }}</strong
              ><span class="sp-card-state"
                >{{ status(sample.id) }} · {{ selectionRound(sample.id) }}</span
              >
              <div class="sp-tags">
                <span v-for="d in dimensions" :key="d.key">{{
                  sample[d.key]
                }}</span>
              </div>
            </div>
          </button>
          <div v-if="!rows.length" class="sp-empty">{{ text.empty }}</div>
        </div>
      </div>
    </div>
    <footer class="sp-footer">
      <a-pagination
        :current="page"
        :total="total"
        :page-size="20"
        :show-size-changer="false"
        size="small"
        @change="emit('page', $event)"
      />
    </footer>
  </section>
</template>
<style scoped>
.salt-samples {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: transparent;
  border: 0;
  border-radius: 4px;
  position: relative;
  min-height: 0;
}
.sp-header {
  height: 64px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  border-bottom: 0;
}
.sp-heading {
  display: flex;
  gap: 12px;
  align-items: center;
}
.sp-heading strong {
  font-size: 0.16rem;
  font-weight: 600;
}
.sp-heading > span {
  font-size: 0.12rem;
  color: var(--salt-muted);
}
.sp-tools {
  display: flex;
  align-items: center;
  gap: 5px;
}
.sp-tools .ant-btn {
  height: 27px;
  width: 28px;
  padding: 0;
}
.sp-content {
  display: flex;
  flex: 1;
  min-height: 0;
  padding: 0 24px;
}
.sp-body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}
.sp-body :deep(.ant-table) {
  font-size: 0.12rem;
  background: transparent;
  color: var(--salt-muted);
}
.sp-body :deep(.ant-table-thead > tr > th) {
  background: var(--salt-bg);
  color: var(--salt-muted);
  font-weight: 400;
  padding: 7px 12px;
  border: 0 !important;
}
.sp-body :deep(.ant-table-tbody > tr:not(.ant-table-measure-row) > td) {
  padding: 16px 12px !important;
  border: 0 !important;
  cursor: pointer;
}
.sp-body :deep(.ant-table-thead > tr > th::before) {
  display: none !important;
}
.sp-body :deep(.ant-table-tbody > tr:nth-child(even) > td) {
  background: var(--salt-table-stripe);
}
.sp-body :deep(.ant-table-tbody > tr > td.ant-table-cell-row-hover) {
  background: var(--salt-control);
}
.sp-body :deep(.ant-table-container),
.sp-body :deep(.ant-table-header) {
  border: 0;
}
.sp-body :deep(.sp-row--selected > td) {
  background: var(--salt-active) !important;
  color: var(--salt-text);
}
.sp-state {
  font-size: 0.12rem;
  color: var(--salt-secondary);
}
.sp-state--new {
  color: var(--salt-orange);
}
.sp-footer {
  height: 64px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 0 24px;
  border-top: 0;
}
.sp-footer > span {
  color: var(--salt-secondary);
  font-size: 0.12rem;
}
.sp-cards {
  height: 100%;
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-auto-rows: max-content;
  gap: 16px;
  padding: 12px;
  background: var(--salt-bg);
  align-content: start;
}
.sp-card {
  min-width: 0;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--salt-stat-bg);
  color: var(--salt-text);
  padding: 0;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
}
.sp-card--selected {
  box-shadow: inset 0 0 0 1px var(--salt-blue);
  background: var(--salt-active);
}
.sp-card > img {
  width: 100%;
  height: auto;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}
.sp-card > div {
  padding: 14px;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sp-card strong {
  font-family: monospace;
  font-size: 0.12rem;
}
.sp-card-state {
  display: block;
  font-size: 0.12rem;
  color: var(--salt-muted);
}
.sp-tags {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px 6px;
}
.sp-tags span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 40px;
  padding: 0 10px;
  justify-self: start;
  font-size: 0.12rem;
  line-height: 1;
  background: #e5edf8;
  color: #405570;
  border-radius: 999px;
  white-space: nowrap;
}
.sp-empty {
  padding: 35px;
  color: var(--salt-muted);
}
</style>
