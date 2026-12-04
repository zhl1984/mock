<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";

interface AttributeRow {
  id: number;
  key: string;
  value: string;
}

const SCOPE_PRESETS: Record<
  "segment" | "target" | "episode",
  readonly string[]
> = {
  segment: ["力度", "速度", "接触状态", "异常原因"],
  target: ["材质", "刚性/柔性", "抓取部位", "颜色"],
  episode: ["光照条件", "机械臂型号", "采集场地", "桌面材质"],
};

const props = defineProps<{
  modelValue?: Record<string, string>;
  locked: boolean;
  scope: "segment" | "target" | "episode";
}>();

const emit = defineEmits<{
  "update:modelValue": [value: Record<string, string> | undefined];
}>();

const { t } = useI18n();
const prefix = "embodiedWorkbench.nextUi.attributes";
const rows = ref<AttributeRow[]>([]);
let nextRowId = 1;

const presetKeys = computed(() => SCOPE_PRESETS[props.scope]);

const activeKeySet = computed(
  () => new Set(rows.value.map((row) => row.key.trim()).filter(Boolean)),
);

const hasDuplicateKeys = computed(() => {
  const seen = new Set<string>();
  for (const row of rows.value) {
    const key = row.key.trim();
    if (!key) continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
});

/** 将行列表规范化为紧凑字典，空属性名不参与存储序列化。 */
function serializeRows(
  list: AttributeRow[],
): Record<string, string> | undefined {
  const record: Record<string, string> = {};
  for (const row of list) {
    const key = row.key.trim();
    if (!key) continue;
    record[key] = row.value;
  }
  return Object.keys(record).length ? record : undefined;
}

/** 比较两个属性字典内容是否一致，避免用户输入空白新行时被外部同步打断焦点。 */
function isSameRecord(
  left: Record<string, string> | undefined,
  right: Record<string, string> | undefined,
): boolean {
  const a = left ? Object.entries(left) : [];
  const b = right ? Object.entries(right) : [];
  if (a.length !== b.length) return false;
  return a.every(([key, val]) => right?.[key] === val);
}

watch(
  () => props.modelValue,
  (incoming) => {
    const cleanedIncoming = serializeRows(
      Object.entries(incoming ?? {}).map(([key, value]) => ({
        id: 0,
        key,
        value: typeof value === "string" ? value : "",
      })),
    );
    if (isSameRecord(cleanedIncoming, serializeRows(rows.value))) return;
    rows.value = Object.entries(cleanedIncoming ?? {}).map(([key, value]) => ({
      id: nextRowId++,
      key,
      value,
    }));
  },
  { immediate: true, deep: true },
);

/** 向父级同步当前有效的非空自定义属性键。 */
function commitRows(): void {
  emit("update:modelValue", serializeRows(rows.value));
}

/** 新增一行空白自定义属性，立即保留本地行供连续输入。 */
function handleAddRow(): void {
  if (props.locked) return;
  rows.value.push({ id: nextRowId++, key: "", value: "" });
}

/** 点击常用预设属性名快捷插入新行；已存在相同属性名时不重复添加。 */
function handleAddPreset(key: string): void {
  if (props.locked || activeKeySet.value.has(key)) return;
  rows.value.push({ id: nextRowId++, key, value: "" });
  commitRows();
}

/** 更新单行属性名并同步导出快照。 */
function handleUpdateKey(id: number, value: string): void {
  if (props.locked) return;
  const target = rows.value.find((row) => row.id === id);
  if (!target) return;
  target.key = value;
  commitRows();
}

/** 更新单行属性值并同步导出快照。 */
function handleUpdateValue(id: number, value: string): void {
  if (props.locked) return;
  const target = rows.value.find((row) => row.id === id);
  if (!target) return;
  target.value = value;
  commitRows();
}

/** 删除指定行属性并清理空字典。 */
function handleRemoveRow(id: number): void {
  if (props.locked) return;
  rows.value = rows.value.filter((row) => row.id !== id);
  commitRows();
}
</script>

<template>
  <section class="custom-attributes-editor" :data-custom-scope="scope">
    <div class="cae-header flex-between items-center gap-8 m-b-8">
      <span class="cae-title font-xs">{{ t(`${prefix}.customTitle`) }}</span>
      <a-button
        size="small"
        type="dashed"
        :disabled="locked"
        @click="handleAddRow"
      >
        <template #icon><PlusOutlined /></template>
        {{ t(`${prefix}.customAdd`) }}
      </a-button>
    </div>

    <div v-if="!locked" class="cae-presets flex flex-wrap gap-6 m-b-8">
      <a-button
        v-for="preset in presetKeys"
        :key="preset"
        size="small"
        :disabled="activeKeySet.has(preset)"
        @click="handleAddPreset(preset)"
      >
        + {{ preset }}
      </a-button>
    </div>

    <div v-if="rows.length" class="cae-list flex-column gap-8">
      <div v-for="row in rows" :key="row.id" class="cae-row items-center gap-6">
        <a-input
          size="small"
          :disabled="locked"
          :value="row.key"
          :placeholder="t(`${prefix}.customKeyPlaceholder`)"
          :aria-label="t(`${prefix}.customKeyPlaceholder`)"
          @update:value="handleUpdateKey(row.id, $event)"
        />
        <a-input
          size="small"
          :disabled="locked"
          :value="row.value"
          :placeholder="t(`${prefix}.customValuePlaceholder`)"
          :aria-label="t(`${prefix}.customValuePlaceholder`)"
          @update:value="handleUpdateValue(row.id, $event)"
        />
        <a-tooltip :title="t(`${prefix}.customRemove`)">
          <a-button
            size="small"
            type="text"
            danger
            :disabled="locked"
            :aria-label="t(`${prefix}.customRemove`)"
            @click="handleRemoveRow(row.id)"
          >
            <template #icon><DeleteOutlined /></template>
          </a-button>
        </a-tooltip>
      </div>
    </div>

    <p v-else class="cae-empty font-xs m-0">
      {{ t(`${prefix}.customEmpty`) }}
    </p>

    <p v-if="hasDuplicateKeys" class="cae-warning font-xs m-t-6 m-b-0">
      {{ t(`${prefix}.customDuplicateKey`) }}
    </p>
  </section>
</template>

<style scoped>
.custom-attributes-editor {
  padding-top: 10px;
  border-top: 1px dashed var(--dm-border);
}
.cae-title {
  font-weight: 600;
  color: var(--dm-text-2);
}
.cae-presets {
  display: flex;
}
.cae-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) 24px;
}
.cae-empty {
  color: var(--dm-text-3);
}
.cae-warning {
  color: var(--dm-warning, #faad14);
}
</style>
