<template>
  <div class="health-label-panel">
    <div class="hlp-label">
      <ScenarioLabelForm
        :items="labels"
        :active="state.labels.active"
        @active-change="handleLabelActiveChange"
      >
        <template #default>
          <ScenarioObjectForm
            :items="state.objects.list"
            :active="state.objects.active"
            @list-change="handleObjectListChange"
            @active-change="handleObjectActiveChange"
          />
        </template>
      </ScenarioLabelForm>
    </div>
    <div class="hlp-form flex-1">
      <ScenarioPropertyForm
        :attributes="activeLabelAttributes"
        :values="activeObjectForm"
        @change="handlePropertyChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import { getScenarioLabelListApi } from "@/views/scenario-iframe/api";
import type {
  ScenarioLabel,
  ScenarioTaskLabelAttribute,
} from "@/views/scenario-iframe/api";
import type {
  ScenarioAnnotation,
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLabelPanelState,
} from "../../type";

const props = withDefaults(
  defineProps<{
    annotations?: ScenarioAnnotation[];
  }>(),
  { annotations: () => [] },
);

const emit = defineEmits<{
  (event: "state-change", value: ScenarioLabelPanelState): void;
}>();

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;

const route = useRoute();
const taskId = computed(() => getRouteParam(route.params.taskId));
const itemId = computed(() => getRouteParam(route.params.itemId));
const labels = ref<ScenarioLabelPanelLabel[]>([]);
const labelConfigs = ref<ScenarioLabel[]>([]);

const state = ref<ScenarioLabelPanelState>({
  labels: { active: null, list: [] },
  objects: { active: null, list: [] },
  annotations: props.annotations,
});

/** 获取当前标签的属性配置，供属性模板转换为动态表单 schema。 */
const activeLabelAttributes = computed<ScenarioTaskLabelAttribute[]>(() => {
  const active = state.value.labels.active;
  return (
    labelConfigs.value.find((item) => item.labelId === active)?.attributes ?? []
  );
});

/** 获取当前对象已保存的属性值，切换对象时动态表单据此回显。 */
const activeObjectForm = computed<Record<string, unknown>>(() => {
  const active = state.value.objects.active;
  return (
    state.value.objects.list.find((item) => item.id === active)?.form ?? {}
  );
});

/** 从路由参数中提取单值字符串，兼容 Vue Router 的数组参数。 */
function getRouteParam(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 从任务接口加载标签配置，面板负责数据请求，模板只负责渲染。 */
async function loadLabels() {
  if (!taskId.value) return;
  labelConfigs.value = await getScenarioLabelListApi(taskId.value);
  labels.value = labelConfigs.value.map((item) => ({
    id: item.labelId,
    label: item.labelName,
  }));
  handleLabelListChange(labels.value);
  if (labels.value.length > 0) handleLabelActiveChange(labels.value[0].id);
}

onMounted(() => {
  // itemId 作为当前样本上下文保留，供后续对象和标注接口使用。
  void itemId.value;
  void loadLabels();
});

/** 向场景同步标签面板的完整状态，避免由多个 iframe 分散收集。 */
function emitState() {
  emit("state-change", {
    labels: { ...state.value.labels },
    objects: { ...state.value.objects },
    annotations: [...state.value.annotations],
  });
}

/** 更新标签列表，并清理已不存在的激活标签。 */
function handleLabelListChange(list: ScenarioLabelPanelLabel[]) {
  const active = list.some((item) => item.id === state.value.labels.active)
    ? state.value.labels.active
    : (list[0]?.id ?? null);
  state.value = { ...state.value, labels: { active, list } };
  refreshObjects(active);
  emitState();
}

/** 切换标签时重建对象列表并同步当前状态。 */
function handleLabelActiveChange(active: number) {
  state.value = { ...state.value, labels: { ...state.value.labels, active } };
  refreshObjects(active);
  emitState();
}

/** 基于当前标签和标注生成最小对象列表，后续可替换为真实对象接口。 */
function refreshObjects(labelId: number | null) {
  const annotations = state.value.annotations;
  const list: ScenarioLabelPanelObject[] = annotations.length
    ? annotations.map((annotation) => ({
        id: annotation.annotationId,
        label: annotation.annotationName,
        annotations: [annotation.annotationId],
        form: { ...annotation.annotation },
        labelKey: labelId ?? 0,
      }))
    : labelId
      ? [
          {
            id: `${labelId}-object-1`,
            label: "对象1",
            annotations: [],
            form: {},
            labelKey: labelId,
          },
        ]
      : [];
  state.value = {
    ...state.value,
    objects: { active: list[0]?.id ?? null, list },
  };
}

/** 接收对象组件的列表更新。 */
function handleObjectListChange(list: ScenarioLabelPanelObject[]) {
  state.value = { ...state.value, objects: { ...state.value.objects, list } };
  emitState();
}

/** 接收对象组件的激活变化。 */
function handleObjectActiveChange(active: string | number) {
  state.value = { ...state.value, objects: { ...state.value.objects, active } };
  emitState();
}

/** 将属性变化合并到当前对象的 form 字段中。 */
function handlePropertyChange(properties: Record<string, unknown>) {
  const active = state.value.objects.active;
  if (active === null) return;
  const list = state.value.objects.list.map((item) =>
    item.id === active
      ? { ...item, form: { ...item.form, ...properties } }
      : item,
  );
  state.value = { ...state.value, objects: { ...state.value.objects, list } };
  emitState();
}

watch(
  () => props.annotations,
  (annotations) => {
    state.value = { ...state.value, annotations: annotations ?? [] };
    refreshObjects(state.value.labels.active);
    emitState();
  },
  { deep: true },
);
</script>

<style scoped lang="less">
.health-label-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
