<template>
  <div class="health-label-panel">
    <div class="hlp-label">
      <ScenarioLabelForm
        :items="labels"
        :active="state.labelId"
        @active-change="handleLabelActiveChange"
      >
        <template #default>
          <ScenarioObjectForm
            :items="state.objects"
            :active="state.objectId"
            :annotation-id="state.annotationId"
            @list-change="handleObjectListChange"
            @active-change="handleObjectActiveChange"
            @annotation-active="handleAnnotationActiveChange"
            @annotation-delete="handleAnnotationDelete"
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
import { getScenarioLabelListApi } from "../api";
import { createObjectName, createObjectUuid } from "../../utils";
import type { ScenarioLabel, ScenarioTaskLabelAttribute } from "../api";
import type {
  ScenarioAnnotation,
  ScenarioAnnotationState,
  ScenarioAnnotationsSyncPayload,
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLabelPanelState,
} from "../../type";

const props = withDefaults(
  defineProps<{
    annotationInfo?: ScenarioAnnotationsSyncPayload | null;
  }>(),
  { annotationInfo: null },
);

const emit = defineEmits<{
  (
    event: "state-change",
    value: ScenarioAnnotationState<ScenarioLabelPanelState>,
  ): void;
}>();

const ScenarioLabelForm = SCENARIO_TEMPLATE_COMPONENTS.label;
const ScenarioObjectForm = SCENARIO_TEMPLATE_COMPONENTS.object;
const ScenarioPropertyForm = SCENARIO_TEMPLATE_COMPONENTS.property;

const route = useRoute();
const taskId = computed(() => getRouteParam(route.params.taskId));
const itemId = computed(() => getRouteParam(route.params.itemId));
const labels = ref<ScenarioLabelPanelLabel[]>([]);
const labelConfigs = ref<ScenarioLabel[]>([]);
/** 未收到标注信息时使用空列表；业务处理仍可读取完整 annotationInfo。 */
const annotations = computed<ScenarioAnnotation[]>(
  () => props.annotationInfo?.annotations ?? [],
);

const state = ref<ScenarioLabelPanelState>({
  labelId: null,
  labels: [],
  objectId: null,
  objects: [],
  annotationId: null,
  annotations: annotations.value,
});

/** 获取当前标签的属性配置，供属性模板转换为动态表单 schema。 */
const activeLabelAttributes = computed<ScenarioTaskLabelAttribute[]>(() => {
  const active = state.value.labelId;
  return (
    labelConfigs.value.find((item) => item.labelId === active)?.attributes ?? []
  );
});

/** 获取当前对象已保存的属性值，切换对象时动态表单据此回显。 */
const activeObjectForm = computed<Record<string, unknown>>(() => {
  const active = state.value.objectId;
  return state.value.objects.find((item) => item.id === active)?.form ?? {};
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

/** 单向同步统一状态包装；当前正常变更不代表已通过提交业务校验。 */
function emitState() {
  emit("state-change", {
    status: true,
    errorMessage: "",
    data: {
      labelId: state.value.labelId,
      labels: [...state.value.labels],
      objectId: state.value.objectId,
      objects: [...state.value.objects],
      annotationId: state.value.annotationId,
      annotations: [...state.value.annotations],
    },
  });
}

// 深度监听覆盖嵌套属性变化，默认批量调度只发送本轮业务处理完成后的状态。
watch(state, emitState, { deep: true });

/** 更新标签列表，并清理已不存在的激活标签。 */
function handleLabelListChange(list: ScenarioLabelPanelLabel[]) {
  const active = list.some((item) => item.id === state.value.labelId)
    ? state.value.labelId
    : (list[0]?.id ?? null);
  state.value = {
    ...state.value,
    labelId: active,
    labels: list,
    objectId: null,
  };
}

/** 切换标签保留对象列表，失去当前标签归属的激活对象不接收新标注。 */
function handleLabelActiveChange(active: number) {
  state.value = { ...state.value, labelId: active, objectId: null };
}

/**
 * 同步标注业务状态：保留空对象和属性，清理失效关联，将新标注挂到激活对象或新对象。
 */
function syncAnnotationState() {
  const labelId = state.value.labelId;
  const { annotations, objects } = state.value;
  const annotationIds = new Set(annotations.map((item) => item.annotationId));
  const knownIds = new Set<string>();
  const list = objects.map((item) => {
    const links = item.annotations.filter((id) => {
      const key = String(id);
      if (!annotationIds.has(key)) return false;
      knownIds.add(key);
      return true;
    });
    return { ...item, annotations: links };
  });
  // 先写入清理结果，后续业务条件不满足时仍保留失效关联的清理。
  state.value = { ...state.value, objects: list };
  const newAnnotations = annotations.filter((item) => {
    // 以对象已有关系为准，而不是上一份标注快照；同时排除本批次重复 ID。
    if (knownIds.has(item.annotationId)) return false;
    knownIds.add(item.annotationId);
    return true;
  });
  // 没有新建对象时保留原激活对象，只提交失效关联的清理结果。
  if (newAnnotations.length === 0 || labelId === null) {
    state.value = { ...state.value, objects: list };
    return;
  }
  const activeObject = list.find((item) => item.id === state.value.objectId);
  if (activeObject) {
    activeObject.annotations = [
      ...activeObject.annotations,
      ...newAnnotations.map((item) => item.annotationId),
    ];
    state.value = { ...state.value, objects: list };
    return;
  }
  // 删除对象后序号可能有空洞，递增查找空闲 ID，避免覆盖已有对象。
  const labelName =
    labels.value.find((item) => item.id === labelId)?.label ?? "对象";
  const newObjectId = createObjectUuid();
  list.push({
    id: newObjectId,
    label: createObjectName(labelName, list, labelId),
    annotations: newAnnotations.map((item) => item.annotationId),
    form: {},
    labelKey: labelId,
  });
  state.value = {
    ...state.value,
    objects: list,
    objectId: newObjectId,
  };
}

/** 接收对象组件的列表更新。 */
function handleObjectListChange(list: ScenarioLabelPanelObject[]) {
  state.value = { ...state.value, objects: list };
}

/** 接收对象组件的激活变化。 */
function handleObjectActiveChange(active: string | number) {
  state.value = { ...state.value, objectId: active };
}

/** 激活对象下的标注，并同步当前对象，供场景定位绘制结果。 */
function handleAnnotationActiveChange(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  state.value = {
    ...state.value,
    objectId: value.objectId,
    annotationId: value.annotationId,
  };
}

/** 删除对象与标注的关联，保留场景标注本身以便重新同步。 */
function handleAnnotationDelete(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  const objects = state.value.objects.map((item) =>
    item.id === value.objectId
      ? {
          ...item,
          annotations: item.annotations.filter(
            (annotationId) => annotationId !== value.annotationId,
          ),
        }
      : item,
  );
  state.value = {
    ...state.value,
    objects,
    annotationId:
      state.value.annotationId === value.annotationId
        ? null
        : state.value.annotationId,
  };
}

/** 将属性变化合并到当前对象的 form 字段中。 */
function handlePropertyChange(properties: Record<string, unknown>) {
  const active = state.value.objectId;
  if (active === null) return;
  const list = state.value.objects.map((item) =>
    item.id === active
      ? { ...item, form: { ...item.form, ...properties } }
      : item,
  );
  state.value = { ...state.value, objects: list };
}

watch(
  () => props.annotationInfo,
  (info) => {
    // 全量同步只对账关联，不重建用户已编辑的对象属性和合并关系。
    state.value = { ...state.value, annotations: info?.annotations ?? [] };
    syncAnnotationState();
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
}
</style>
