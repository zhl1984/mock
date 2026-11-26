<script setup lang="ts">
import { computed } from "vue";
import {
  DeleteOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type { MedicalMeasurementEntry } from "../types";
import MedicalMeasurementIcon from "./MedicalMeasurementIcon.vue";

const props = withDefaults(
  defineProps<{
    measurements: MedicalMeasurementEntry[];
    selectedId?: string;
    busy: boolean;
    readonly: boolean;
  }>(),
  { selectedId: undefined },
);
const emit = defineEmits<{
  select: [id: string];
  visibility: [id: string];
  remove: [id: string];
}>();
const { t } = useI18n();
// 编号仅用于当前对象的测量行，和标注对象的编号独立。
const rows = computed(() =>
  props.measurements.map((item, index) => {
    const name = t("medicalWorkbench.measurement.rowName", {
      tool: t(`medicalWorkbench.measurement.tools.${item.measurement.tool}`),
      number: index + 1,
    });
    return {
      item,
      name,
      visibilityLabel: t(
        item.visible
          ? "medicalWorkbench.measurement.hide"
          : "medicalWorkbench.measurement.show",
        { item: name },
      ),
      deleteLabel: t("medicalWorkbench.measurement.remove", { item: name }),
    };
  }),
);
</script>

<template>
  <fieldset class="adp-fieldset">
    <legend>{{ t("medicalWorkbench.measurement.data") }}</legend>
    <ul v-if="rows.length" class="mml-list">
      <li v-for="row in rows" :key="row.item.id" class="arp-result-row">
        <button
          type="button"
          class="arp-result font-sm"
          :class="{ 'arp-result--selected': row.item.id === selectedId }"
          :disabled="busy"
          :title="row.name"
          @click="emit('select', row.item.id)"
        >
          <MedicalMeasurementIcon :tool="row.item.measurement.tool" />
          <span class="arp-result-name">{{ row.name }}</span>
        </button>
        <template v-if="!readonly">
          <button
            type="button"
            class="arp-visible mml-action font-sm"
            :title="row.visibilityLabel"
            :aria-label="row.visibilityLabel"
            :disabled="busy"
            @click="emit('visibility', row.item.id)"
          >
            <EyeOutlined v-if="row.item.visible" />
            <EyeInvisibleOutlined v-else />
          </button>
          <button
            type="button"
            class="arp-result-delete font-sm"
            :title="row.deleteLabel"
            :aria-label="row.deleteLabel"
            :disabled="busy"
            @click="emit('remove', row.item.id)"
          >
            <DeleteOutlined />
          </button>
        </template>
      </li>
    </ul>
    <p v-else class="mml-empty font-sm">
      {{ t("medicalWorkbench.measurement.empty") }}
    </p>
  </fieldset>
</template>

<style scoped>
.mml-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.mml-list .arp-result {
  padding-right: 9px;
}
.mml-list .arp-result-row:has(.arp-result-delete) .arp-result {
  padding-right: 62px;
}
.mml-list .medical-measurement-icon {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
}
.mml-action {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.mml-empty {
  margin: 0;
  color: var(--iaw-text-muted);
}
:global(.annotation-workbench--light) .mml-empty {
  color: var(--iaw-light-text-muted);
}
</style>
