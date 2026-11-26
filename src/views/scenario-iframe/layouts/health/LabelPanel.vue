<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, useAttrs } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import type { DynamicFormField } from "@/dynamic-form/types";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";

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
import { getPanelPermissions } from "../common/permissions";
import CommonLabelPanel from "../common/LabelPanel.vue";
import { formatHealthAnnotationResults } from "./formatAnnotations";
import {
  applyGlobalAttributeChange,
  applyGlobalLabelAttributes,
  toCollectedGlobalLabelAttributes,
} from "./globalAttributes";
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
const globalDrafts = shallowRef<ScenarioLabelPanelObject[]>([]);
const baseGlobalObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
const schemasByLabel = shallowRef<Record<number, DynamicFormField[]>>({});
const loaded = ref(false);
const frames = shallowRef<unknown[]>([]);
let annotationQuery: Promise<void> | null = null;

function getRouteId(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 展示用对象与保存草稿一起替换，避免刷新后仍提交上一份全局属性。 */
function publishGlobalObjects(objects: ScenarioLabelPanelObject[]) {
  globalObjects.value = objects;
  globalDrafts.value = objects;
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
      const result = await scenarioIframeApi.queryAnnotations(taskId, itemId, {
        scope: { targetTypes: ["GLOBAL", "FRAME"], frameIds: [] },
      });
      const formatted = formatHealthAnnotationResults(result, itemId);
      publishGlobalObjects(
        applyGlobalLabelAttributes(baseGlobalObjects.value, result.GLOBAL),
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

/** 收集器回传宿主刚同步的帧，并附上当前全局标签。暂存与提交共用这份快照。 */
const unregisterMessage = props.registerMessageHandler?.((incoming) => {
  // 全局属性增量只留在草稿里，不替换 objects，避免清掉画布同步进来的普通对象。
  if (
    incoming.source === "property" &&
    incoming.type === "PROPERTY_VALUES_CHANGE"
  ) {
    if (!getPanelPermissions(route)?.annotation) return;
    globalDrafts.value = applyGlobalAttributeChange(
      globalDrafts.value,
      incoming.payload,
    );
    return;
  }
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
  const GLOBAL = toCollectedGlobalLabelAttributes(globalDrafts.value);
  return {
    status: true,
    message: "",
    data: {
      FRAME: frames.value,
      // 没有全局标签时不带空数组，避免改变无全局标签任务的保存体。
      ...(GLOBAL.length ? { GLOBAL } : {}),
    },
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

/** 初始化完整面板配置，仅向宿主下发普通标签选项；挂载前写好全局属性，避免清掉画布对象。 */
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
    // 画布只能用普通标签创建对象，全局标签与操作片段仍留在完整配置中供面板使用。
    catalog = (Array.isArray(config.labels) ? config.labels : [])
      .filter((label) => label.labelType === "NORMAL")
      .map((label) => ({ id: label.labelId, name: label.labelName }));
    const objects = toGlobalLabelPanelObjects(config);
    baseGlobalObjects.value = objects;
    publishGlobalObjects(objects);
    if (itemId) await publishAnnotationResults(taskId, itemId);
    else annotationFailure(taskId, "", new Error("缺少样本，无法加载标注"));
  } catch (error) {
    labels.value = [];
    publishGlobalObjects([]);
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
    allow-multiple-annotations-per-object
  />
</template>
