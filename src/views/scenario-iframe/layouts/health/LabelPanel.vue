<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useAttrs,
} from "vue";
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
import { formatHealthAnnotationResults } from "./formatAnnotations";
import { applyGlobalLabelAttributes } from "./globalAttributes";
import { readSyncedFrames } from "./syncFrames";

defineOptions({ name: "HealthLabelPanel", inheritAttrs: false });

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (
    event: "label-catalog",
    payload: { labels: { id: number; name: string }[] },
  ): void;
  (event: "annotation-results", payload: Record<string, unknown>): void;
}>();
const attrs = useAttrs();
const route = useRoute();
const { t } = useI18n();

const labels = shallowRef<ScenarioLabelPanelLabel[]>([]);
const globalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
const baseGlobalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
const loaded = ref(false);
const frames = shallowRef<unknown[]>([]);
/** 公共属性面板和样本批注入口只认 iframe 上的 quality，与工作台 query 的 qc 区分。 */
const qualityEnabled = computed(() => route.query.mode === "quality");
let annotationQuery: Promise<void> | null = null;

function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

function annotationFailure(taskId: string, itemId: string, error: unknown) {
  const text =
    error instanceof Error
      ? error.message
      : t("scenarioIframeLayout.loadFailed");
  message.error(text);
  emit("annotation-results", { status: false, taskId, itemId, message: text });
}

/**
 * 标注 query 只发生在面板。格式化后交给查看器绘制；
 * 进行中的同一次查询同时满足初次加载和查看器补发的刷新。
 */
function publishAnnotationResults(taskId: string, itemId: string) {
  if (annotationQuery) return annotationQuery;
  annotationQuery = (async () => {
    try {
      const result = await scenarioIframeApi.queryAnnotations(taskId, itemId);
      const formatted = formatHealthAnnotationResults(result, itemId);
      globalObjects.value = applyGlobalLabelAttributes(
        baseGlobalObjects.value,
        result.globalLabelAttributes as ScenarioIframeJson,
      );
      emit("annotation-results", {
        status: true,
        taskId,
        itemId,
        result: formatted,
      });
    } catch (error) {
      annotationFailure(taskId, itemId, error);
    } finally {
      annotationQuery = null;
    }
  })();
  return annotationQuery;
}

/** 收集器只回传宿主刚同步的帧，不在面板内重算几何。暂存与提交共用这份快照。 */
const unregisterMessage = props.registerMessageHandler?.((incoming) => {
  if (incoming.source !== "scenario") return;
  if (incoming.type === "ANNOTATIONS_SYNC") {
    const next = readSyncedFrames(incoming.payload);
    if (next) frames.value = next;
    return;
  }
  if (incoming.type !== "ANNOTATION_RESULTS_REFRESH" || !loaded.value) return;
  const taskId = getRouteId(route.params.taskId);
  const itemId = getRouteId(route.params.itemId);
  if (taskId && itemId) void publishAnnotationResults(taskId, itemId);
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
    if (!taskId) {
      annotationFailure("", itemId, new Error("缺少任务，无法加载标注"));
      return;
    }
    const config = await scenarioIframeApi.getLabelConfig(taskId);
    labels.value = toLabelPanelLabels(
      config,
      t("scenarioIframeLayout.globalLabels"),
    );
    schemasByLabel.value = toLabelSchemas(config);
    catalog = (Array.isArray(config.labels) ? config.labels : []).map(
      (label) => ({ id: label.labelId, name: label.labelName }),
    );
    const objects = toGlobalLabelPanelObjects(config);
    baseGlobalObjects.value = objects;
    globalObjects.value = objects;
    if (itemId) await publishAnnotationResults(taskId, itemId);
    else annotationFailure(taskId, "", new Error("缺少样本，无法加载标注"));
  } catch (error) {
    labels.value = [];
    globalObjects.value = [];
    baseGlobalObjects.value = [];
    schemasByLabel.value = {};
    catalog = [];
    annotationFailure(taskId, itemId, error);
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
    :quality-enabled="qualityEnabled"
    allow-multiple-annotations-per-object
  />
</template>
