<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, useAttrs } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import type { DynamicFormField } from "@/dynamic-form/types";
import {
  scenarioIframeApi,
  type ScenarioIframeJson,
} from "@/views/scenario-iframe/api";

import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLayoutMessageProps,
} from "../../type";
import {
  toGlobalLabelPanelObjects,
  toLabelPanelLabels,
  toLabelSchemas,
} from "../2d/data";
import CommonLabelPanel from "../common/LabelPanel.vue";
import { applyGlobalLabelAttributes } from "./globalAttributes";
import { readSyncedFrames } from "./syncFrames";

defineOptions({ name: "HealthLabelPanel", inheritAttrs: false });

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (
    event: "label-catalog",
    payload: { labels: { id: number; name: string }[] },
  ): void;
}>();
const attrs = useAttrs();
const route = useRoute();
const { t } = useI18n();

const labels = shallowRef<ScenarioLabelPanelLabel[]>([]);
const globalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
const loaded = ref(false);
const frames = shallowRef<unknown[]>([]);

function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 收集器只回传宿主刚同步的帧，不在面板内重算几何。暂存与提交共用这份快照。 */
const unregisterMessage = props.registerMessageHandler?.((incoming) => {
  if (incoming.source !== "scenario" || incoming.type !== "ANNOTATIONS_SYNC")
    return;
  const next = readSyncedFrames(incoming.payload);
  if (next) frames.value = next;
});
function collectSyncedFrames() {
  return {
    status: true,
    message: "",
    data: { frames: frames.value },
  };
}
const unregisterCollectors = [
  props.registerCollector?.("annotation-draft", collectSyncedFrames),
  props.registerCollector?.("annotation-submit", collectSyncedFrames),
];

onBeforeUnmount(() => {
  unregisterMessage?.();
  unregisterCollectors.forEach((unregister) => unregister?.());
});

/** 先写好全局标签属性再挂载公共面板，避免后续替换 objects 清掉画布对象。 */
async function loadData() {
  const taskId = getRouteId(route.params.taskId);
  const itemId = getRouteId(route.params.itemId);
  let catalog: { id: number; name: string }[] = [];
  try {
    if (!taskId) return;
    const config = await scenarioIframeApi.getLabelConfig(taskId);
    labels.value = toLabelPanelLabels(
      config,
      t("scenarioIframeLayout.globalLabels"),
    );
    schemasByLabel.value = toLabelSchemas(config);
    catalog = (Array.isArray(config.labels) ? config.labels : []).map(
      (label) => ({ id: label.labelId, name: label.labelName }),
    );
    let objects = toGlobalLabelPanelObjects(config);
    if (itemId) {
      try {
        const result = await scenarioIframeApi.queryAnnotations(taskId, itemId);
        objects = applyGlobalLabelAttributes(
          objects,
          result.globalLabelAttributes as ScenarioIframeJson,
        );
      } catch (error) {
        message.error(
          error instanceof Error
            ? error.message
            : t("scenarioIframeLayout.loadFailed"),
        );
      }
    }
    globalObjects.value = objects;
  } catch (error) {
    labels.value = [];
    globalObjects.value = [];
    schemasByLabel.value = {};
    catalog = [];
    message.error(
      error instanceof Error
        ? error.message
        : t("scenarioIframeLayout.loadFailed"),
    );
  } finally {
    emit("label-catalog", { labels: catalog });
    loaded.value = true;
  }
}

onMounted(() => void loadData());
</script>

<template>
  <CommonLabelPanel
    v-if="loaded"
    v-bind="attrs"
    :register-collector="props.registerCollector"
    :register-message-handler="props.registerMessageHandler"
    :labels="labels"
    :objects="globalObjects"
    :schemas-by-label="schemasByLabel"
    :quality-enabled="false"
    allow-multiple-annotations-per-object
  />
</template>
