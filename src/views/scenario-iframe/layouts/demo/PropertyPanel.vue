<template>
  <section class="demo-property-panel">
    <PropertyForm
      ref="form"
      :attributes="attributes"
      :values="values"
      @change="handleChange"
    />
  </section>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import PropertyForm from "./templates/PropertyForm.vue";
import type { DemoLabelAttribute } from "@/views/scenario-iframe/layouts/demo/types";
import type { ScenarioRegisterMessageHandler } from "../../type";

const props = defineProps<{
  registerMessageHandler?: ScenarioRegisterMessageHandler;
}>();
const emit = defineEmits<{
  (event: "property-ready", payload: object): void;
  (
    event: "property-change",
    payload: { objectId: string | number; values: Record<string, unknown> },
  ): void;
}>();
const attributes = ref<DemoLabelAttribute[]>([]);
const values = ref<Record<string, unknown> | null>(null);
const objectId = ref<string | number | null>(null);
const form = ref<{
  validateValues: (
    attributes: DemoLabelAttribute[],
    values: Record<string, unknown>,
    showErrors: boolean,
  ) => unknown;
} | null>(null);

/** 标签面板决定当前对象与字段；无对象时清空，避免沿用上个对象的输入。 */
const unregister = props.registerMessageHandler?.((message) => {
  if (message.source !== "label" || message.type !== "PROPERTY_OBJECT_SYNC")
    return;
  const payload = message.payload as
    | {
        objectId: string | number | null;
        attributes: DemoLabelAttribute[];
        values: Record<string, unknown> | null;
        showErrors?: boolean;
      }
    | undefined;
  if (!payload || !Array.isArray(payload.attributes)) return;
  objectId.value = payload.objectId;
  attributes.value = payload.attributes;
  values.value = payload.values;
  if (payload.showErrors && payload.values) {
    void nextTick(() =>
      form.value?.validateValues(payload.attributes, payload.values!, true),
    );
  }
});

/** 回传时携带编辑对象，标签按 ID 合并，不依赖对方当前选择。 */
function handleChange(changes: Record<string, unknown>) {
  if (objectId.value === null) return;
  emit("property-change", { objectId: objectId.value, values: changes });
}

onMounted(() => emit("property-ready", {}));
onBeforeUnmount(() => unregister?.());
</script>

<style scoped>
.demo-property-panel {
  height: 100%;
  overflow: auto;
}
</style>
