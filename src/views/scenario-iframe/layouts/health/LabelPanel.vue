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
            @delete="handleObjectDelete"
          />
        </template>
      </ScenarioLabelForm>
    </div>
    <div class="hlp-form flex-1">
      <ScenarioPropertyForm
        ref="propertyForm"
        :attributes="activeLabelAttributes"
        :values="activeObjectForm"
        @change="handlePropertyChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute } from "vue-router";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import { createObjectName, createObjectUuid } from "../../utils";
import type {
  ScenarioIframeLabel as ScenarioLabel,
  ScenarioIframeLabelAttribute as ScenarioTaskLabelAttribute,
} from "@/views/scenario-iframe/api";
import type {
  ScenarioCollectError,
  ScenarioRegisterCollector,
  ScenarioRegisterMessageHandler,
  ScenarioAnnotationsSyncPayload,
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLabelPanelState,
} from "../../type";

const props = withDefaults(
  defineProps<{
    registerCollector?: ScenarioRegisterCollector;
    registerMessageHandler?: ScenarioRegisterMessageHandler;
  }>(),
  { registerCollector: undefined, registerMessageHandler: undefined },
);

const emit = defineEmits<{
  (
    event: "annotation-activate",
    value: { annotationId: string | number | null },
  ): void;

  (
    event: "annotation-remove",
    value: { annotationIds: Array<string | number> },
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

const state = ref<ScenarioLabelPanelState>({
  labelId: null,
  labels: [],
  objectId: null,
  objects: [],
  annotationId: null,
  annotations: [],
});

/** 属性模板提供同一套字段校验，避免提交与编辑时的规则分叉。 */
const propertyForm = ref<{
  validateValues: (
    attributes: ScenarioTaskLabelAttribute[],
    values: Record<string, unknown>,
    showErrors?: boolean,
  ) => ScenarioCollectError[];
} | null>(null);

/** 暂存直接返回快照；提交逐对象校验并定位首个错误，规则留在业务面板。 */
async function collectAnnotations(request: { purpose: string }) {
  const errors: ScenarioCollectError[] = [];
  if (request.purpose === "annotation-submit") {
    for (const object of state.value.objects) {
      const attributes =
        labelConfigs.value.find((label) => label.labelId === object.labelKey)
          ?.attributes ?? [];
      if (!propertyForm.value) throw new Error("Property panel is not ready");
      const issues = propertyForm.value.validateValues(attributes, object.form);
      if (issues.length) {
        state.value.labelId = object.labelKey;
        state.value.objectId = object.id;
        await nextTick();
        propertyForm.value.validateValues(attributes, object.form, true);
        errors.push(...issues);
        break;
      }
    }
  }
  return { valid: errors.length === 0, data: { ...state.value }, errors };
}

// 只登记本面板负责的用途，质检用途由质检业务自行登记。
const unregisterCollectors = [
  props.registerCollector?.("annotation-draft", collectAnnotations),
  props.registerCollector?.("annotation-submit", collectAnnotations),
];
onBeforeUnmount(() =>
  unregisterCollectors.forEach((unregister) => unregister?.()),
);

/** 获取当前标签的属性配置，供属性模板转换为动态表单 schema。 */
const activeLabelAttributes = computed<ScenarioTaskLabelAttribute[]>(() => {
  const active = state.value.labelId;
  return (
    labelConfigs.value.find((item) => item.labelId === active)?.attributes ?? []
  );
});

/** 获取当前对象已保存的属性值，切换对象时动态表单据此回显。 */
const activeObjectForm = computed<Record<string, unknown> | null>(() => {
  const active = state.value.objectId;
  return state.value.objects.find((item) => item.id === active)?.form ?? null;
});

/** 从路由参数中提取单值字符串，兼容 Vue Router 的数组参数。 */
function getRouteParam(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** 从新版配置接口读取 labels 数组，面板负责请求，模板只负责渲染。 */
async function loadLabels() {
  if (!taskId.value) return;
  const config = await scenarioIframeApi.getLabelConfig(taskId.value);
  labelConfigs.value = config.labels;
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

// 对象切换、标注点击及删除引起的选中变化统一通知场景，null 同步取消激活。
watch(
  () => state.value.annotationId,
  (annotationId) => emit("annotation-activate", { annotationId }),
);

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
    annotationId: null,
  };
}

/** 切换标签保留对象列表，失去当前标签归属的激活对象不接收新标注。 */
function handleLabelActiveChange(active: number) {
  state.value = {
    ...state.value,
    labelId: active,
    objectId: null,
    annotationId: null,
  };
}

/**
 * 按动作同步标注；只有 add 分配对象，避免编辑和激活重新关联已解除的标注。
 */
function syncAnnotationState(info: ScenarioAnnotationsSyncPayload) {
  if (info.action === "sync") {
    // 全量对账只保留快照中的数据与关联，不把历史未关联标注重新分配给对象。
    const ids = new Set(info.annotations.map((item) => item.annotationId));
    const objects = state.value.objects.map((item) => ({
      ...item,
      annotations: item.annotations.filter((id) => ids.has(String(id))),
    }));
    state.value = {
      ...state.value,
      annotations: info.annotations,
      objects,
      annotationId:
        state.value.annotationId !== null &&
        ids.has(String(state.value.annotationId))
          ? state.value.annotationId
          : null,
      objectId: objects.some((item) => item.id === state.value.objectId)
        ? state.value.objectId
        : null,
      labelId: state.value.labels.some(
        (item) => item.id === state.value.labelId,
      )
        ? state.value.labelId
        : null,
    };
    return;
  }
  const currentId = info.annotation.annotationId;
  // 单条动作以本地 state 为基准；可选全量字段不覆盖本次动作之外的数据。
  if (info.action === "add") {
    state.value.annotations = [
      ...state.value.annotations.filter(
        (item) => item.annotationId !== currentId,
      ),
      info.annotation,
    ];
  } else if (info.action === "update") {
    state.value.annotations = state.value.annotations.map((item) =>
      item.annotationId === currentId ? info.annotation : item,
    );
  } else if (info.action === "delete") {
    state.value.annotations = state.value.annotations.filter(
      (item) => item.annotationId !== currentId,
    );
  }
  switch (info.action) {
    case "active": {
      // 空标注表示取消激活；未知 ID 不产生虚假的选中状态。
      const id = info.annotation?.annotationId;
      const annotationId = state.value.annotations.some(
        (item) => item.annotationId === id,
      )
        ? (id ?? null)
        : null;
      const object =
        annotationId === null
          ? undefined
          : state.value.objects.find((item) =>
              item.annotations.some((id) => String(id) === annotationId),
            );
      state.value = {
        ...state.value,
        annotationId,
        objectId: object?.id ?? null,
        labelId: object?.labelKey ?? state.value.labelId,
      };
      return;
    }
    case "update":
      // 编辑只替换数据，不改变用户维护的对象关联、属性和选中状态。
      return;
    case "delete": {
      const ids = new Set(
        state.value.annotations.map((item) => item.annotationId),
      );
      state.value = {
        ...state.value,
        objects: state.value.objects.map((item) => ({
          ...item,
          annotations: item.annotations.filter((id) => ids.has(String(id))),
        })),
        annotationId:
          state.value.annotationId !== null &&
          ids.has(String(state.value.annotationId))
            ? state.value.annotationId
            : null,
      };
      return;
    }
    case "add":
      // 新增沿用全量去重规则，重复投递不会生成重复对象或关系。
      break;
    default:
      return;
  }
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
    if (item.annotationId !== currentId) return false;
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
    annotationId: newAnnotations[0]?.annotationId ?? null,
  };
}

/** 更新对象列表，清理删除对象后残留的对象和标注激活状态。 */
function handleObjectListChange(list: ScenarioLabelPanelObject[]) {
  const object = list.find((item) => item.id === state.value.objectId);
  state.value = {
    ...state.value,
    objects: list,
    objectId: object?.id ?? null,
    annotationId: object
      ? object.annotations.includes(state.value.annotationId ?? "")
        ? state.value.annotationId
        : (object.annotations[0] ?? null)
      : null,
  };
}

/** 对象切换默认选中其首个标注，取消激活或空对象时清空标注选择。 */
function handleObjectActiveChange(active: string | number | null) {
  const object = state.value.objects.find((item) => item.id === active);
  state.value = {
    ...state.value,
    objectId: object?.id ?? null,
    annotationId: object?.annotations[0] ?? null,
  };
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
  emit("annotation-remove", { annotationIds: [value.annotationId] });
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

/** 删除对象时通知场景移除该对象关联的全部标注。 */
function handleObjectDelete(item: ScenarioLabelPanelObject) {
  if (item.annotations.length > 0) {
    emit("annotation-remove", { annotationIds: [...item.annotations] });
  }
  if (state.value.objectId === item.id) {
    state.value = { ...state.value, objectId: null, annotationId: null };
  }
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

/** 标注业务由布局按需订阅，卸载时清理，通用管理器不保留快照。 */
const unregisterMessages = props.registerMessageHandler?.((message) => {
  if (message.source === "scenario" && message.type === "ANNOTATIONS_SYNC") {
    syncAnnotationState(message.payload as ScenarioAnnotationsSyncPayload);
  }
});
onBeforeUnmount(() => unregisterMessages?.());
</script>

<style scoped lang="less">
.health-label-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>
