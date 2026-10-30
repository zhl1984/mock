<template>
  <div class="health-label-panel">
    <div class="hlp-label">
      <component
        :is="labelFormComponent"
        :items="labelItems"
        :active="state.labelId"
        v-bind="labelTemplateProps"
        @active-change="handleLabelActiveChange"
        @visibility-change="handleLabelVisibilityChange"
        @objects-delete="handleLabelObjectsDelete"
      >
        <template #default="{ label }">
          <component
            :is="objectFormComponent"
            :items="objectsByLabel.get(label.id) ?? []"
            :active="state.objectId"
            v-bind="objectTemplateProps"
            @list-change="handleObjectListChange(label.id, $event)"
            @active-change="handleObjectActiveChange"
            @annotation-active="handleAnnotationActiveChange"
            @annotation-delete="handleAnnotationDelete"
            @visibility-change="handleObjectVisibilityChange"
            @delete="handleObjectDelete"
            @quality-comment="handleQualityComment"
          >
            <!-- 公共对象模板通过插槽展示 Demo 的标注关系；原 Demo 自带明细。 -->
            <template #suffix="{ item }">
              <ul
                v-if="
                  allowMultipleAnnotationsPerObject && item.annotations.length
                "
                class="hlp-annotations"
              >
                <li
                  v-for="annotationId in item.annotations"
                  :key="annotationId"
                  class="hlp-annotation"
                  @click.stop
                >
                  <button
                    type="button"
                    class="hlp-annotation-select"
                    :title="String(annotationId)"
                    :aria-pressed="annotationId === state.annotationId"
                    :disabled="!isAnnotationVisible(annotationId)"
                    @click="
                      handleAnnotationActiveChange({
                        objectId: item.id,
                        annotationId,
                      })
                    "
                  >
                    {{ getAnnotationName(annotationId) }}
                  </button>
                  <a-button
                    v-if="!readOnly"
                    type="text"
                    size="small"
                    :title="$t('scenarioTemplates.deleteAnnotation')"
                    :aria-label="$t('scenarioTemplates.deleteAnnotation')"
                    @click="
                      handleAnnotationDelete({
                        objectId: item.id,
                        annotationId,
                      })
                    "
                  >
                    <DeleteOutlined />
                  </a-button>
                </li>
              </ul>
            </template>
          </component>
        </template>
      </component>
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
import { message } from "ant-design-vue";
import { DeleteOutlined } from "@ant-design/icons-vue";
import { i18n } from "@/locales";
import type { QualityTarget } from "../../templates/qualityComment";
import { validateDemoValues } from "./propertyValidation";
import { validateSchemaValues } from "@/views/scenario-iframe/templates/propertyForm";
import type { DynamicFormField } from "@/dynamic-form/types";

import { SCENARIO_TEMPLATE_COMPONENTS as DEMO_TEMPLATE_COMPONENTS } from "./templates";
import { SCENARIO_TEMPLATE_COMPONENTS as PUBLIC_TEMPLATE_COMPONENTS } from "../../templates";
import { createDemoLabels, createDemoObjects } from "./mock";
import { createObjectName, createObjectUuid } from "../../utils";
import { assignAnnotationsToObjects } from "../common/composables/objectRelations";
import type {
  DemoLabel,
  DemoLabelAttribute,
} from "@/views/scenario-iframe/layouts/demo/types";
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
    /** 同时控制新增标注归属和子层级显示，不拆分已有多标注对象。 */
    allowMultipleAnnotationsPerObject?: boolean;
  }>(),
  {
    registerCollector: undefined,
    registerMessageHandler: undefined,
    allowMultipleAnnotationsPerObject: true,
  },
);

const emit = defineEmits<{
  (
    event: "quality-create",
    target: Extract<QualityTarget, { scope: "OBJECT" }>,
  ): void;
  (event: "label-ready"): void;
  (
    event: "property-sync",
    payload: {
      objectId: string | number | null;
      attributes: DemoLabelAttribute[];
      schema?: DynamicFormField[];
      values: Record<string, unknown> | null;
      showErrors: boolean;
    },
  ): void;
  (
    event: "annotation-activate",
    value: { annotationId: string | number | null },
  ): void;

  (
    event: "annotation-remove",
    value: { annotationIds: Array<string | number> },
  ): void;
  (
    event: "annotation-visibility",
    value: { annotationIds: string[]; visible: boolean },
  ): void;
}>();

const route = useRoute();
const taskId = computed(() => getRouteParam(route.params.taskId));
const itemId = computed(() => getRouteParam(route.params.itemId));
const labelFormMode = ref(getTemplateMode(route.query?.labelForm));
const objectFormMode = ref(getTemplateMode(route.query?.objectForm));
const annotationPolicyOverride = ref<boolean | undefined>(
  route.query?.allowMultipleAnnotationsPerObject === "false"
    ? false
    : route.query?.allowMultipleAnnotationsPerObject === "true"
      ? true
      : undefined,
);
// URL/消息选择优先于默认值，同时控制新增归属与子层级，不迁移已有关系。
const allowMultipleAnnotationsPerObject = computed(
  () =>
    annotationPolicyOverride.value ?? props.allowMultipleAnnotationsPerObject,
);
// 组件选择只改变展示层；这些计算属性不重新初始化业务 state。
const labelFormComponent = computed(() =>
  labelFormMode.value === "templates"
    ? PUBLIC_TEMPLATE_COMPONENTS.label
    : DEMO_TEMPLATE_COMPONENTS.label,
);
const objectFormComponent = computed(() =>
  objectFormMode.value === "templates"
    ? PUBLIC_TEMPLATE_COMPONENTS.object
    : DEMO_TEMPLATE_COMPONENTS.object,
);
const labels = ref<ScenarioLabelPanelLabel[]>([]);
const labelConfigs = ref<DemoLabel[]>([]);

const state = ref<ScenarioLabelPanelState>({
  labelId: null,
  labels: [],
  objectId: null,
  objects: [],
  annotationId: null,
  annotations: [],
});

// layout 负责标签归属和数量聚合，公共标签组件无需知道对象的数据结构。
const objectsByLabel = computed(() => {
  const groups = new Map<number, ScenarioLabelPanelObject[]>();
  for (const object of state.value.objects) {
    const group = groups.get(object.labelKey) ?? [];
    group.push(object);
    groups.set(object.labelKey, group);
  }
  return groups;
});
const labelItems = computed(() =>
  labels.value.map((label) => {
    const objects = objectsByLabel.value.get(label.id) ?? [];
    return {
      ...label,
      objectCount: objects.length,
      visible: objects.some((object) => object.visible !== false),
    };
  }),
);
// 扩展能力只向新模板传入，原 Demo 组件保持原有 props 和行为。
const readOnly = computed(() =>
  ["quality", "view"].includes(String(route.query?.mode)),
);
const labelTemplateProps = computed(() =>
  labelFormMode.value === "templates"
    ? {
        objectActions: true,
        deleteEnabled: !readOnly.value,
        disabled: readOnly.value,
      }
    : {},
);
const objectTemplateProps = computed(() =>
  objectFormMode.value === "templates"
    ? {
        visibilityEnabled: true,
        disabled: readOnly.value,
        qualityCommentEnabled: route.query?.mode === "quality",
      }
    : {
        annotationId: state.value.annotationId,
        allowMultipleAnnotationsPerObject:
          allowMultipleAnnotationsPerObject.value,
      },
);

/** 对象质检固定点击目标，不修改当前对象和标注的激活状态。 */
function handleQualityComment({ objectId }: { objectId: string | number }) {
  if (route.query?.mode !== "quality") return;
  const object = state.value.objects.find((item) => item.id === objectId);
  const label = labels.value.find((item) => item.id === object?.labelKey);
  // 外部更新可能已移除目标，不能把无效对象降级为样本意见。
  if (!object || !label) {
    message.warning(i18n.global.t("scenarioQuality.targetUnavailable"));
    return;
  }
  emit("quality-create", {
    scope: "OBJECT",
    objectId: object.id,
    objectName: object.label,
    labelId: label.id,
    labelName: label.label,
    annotationIds: [...object.annotations],
  });
}

/** 暂存直接返回快照；提交逐对象校验并定位首个错误，规则留在业务面板。 */
async function collectAnnotations(request: { purpose: string }) {
  const errors: ScenarioCollectError[] = [];
  if (request.purpose === "annotation-submit") {
    for (const object of state.value.objects) {
      const config = labelConfigs.value.find(
        (label) => label.labelId === object.labelKey,
      );
      // 新调试标签与公共模板共用旧引擎校验，其他 Demo 标签保留原规则。
      const issues = config?.schema
        ? validateSchemaValues(config.schema, object.form)
        : validateDemoValues(config?.attributes ?? [], object.form);
      if (issues.length) {
        state.value.labelId = object.labelKey;
        state.value.objectId = object.id;

        // 等普通切换快照发送后再展示错误，避免后到的普通快照清掉提示。
        await nextTick();
        sendPropertySnapshot(true);
        errors.push(...issues);
        break;
      }
    }
  }
  return {
    status: errors.length === 0,
    message: errors[0]?.message ?? "",
    data: { ...state.value },
  };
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
const activeLabelAttributes = computed<DemoLabelAttribute[]>(() => {
  const active = state.value.labelId;
  return (
    labelConfigs.value.find((item) => item.labelId === active)?.attributes ?? []
  );
});

/** 配置由标签状态提供，属性 iframe 重建后仍能恢复完整七类字段。 */
const activeLabelSchema = computed(
  () =>
    labelConfigs.value.find((item) => item.labelId === state.value.labelId)
      ?.schema,
);

/** 获取当前对象已保存的属性值，切换对象时动态表单据此回显。 */
const activeObjectForm = computed<Record<string, unknown> | null>(() => {
  const active = state.value.objectId;
  return state.value.objects.find((item) => item.id === active)?.form ?? null;
});

/** 发送普通快照，由管理器深拷贝后经场景中继到属性 iframe。 */
function sendPropertySnapshot(showErrors = false) {
  emit("property-sync", {
    objectId: state.value.objectId,
    attributes: activeLabelAttributes.value,
    schema: activeLabelSchema.value,
    values: activeObjectForm.value,
    showErrors,
  });
}

/** 布局自行处理标注同步；属性变化按对象 ID 更新，避免快速切换时串写。 */
const unregisterMessages = props.registerMessageHandler?.((message) => {
  if (message.source === "scenario") {
    if (message.type === "OBJECT_ANNOTATION_POLICY_CHANGE") {
      const enabled = (
        message.payload as
          | { allowMultipleAnnotationsPerObject?: unknown }
          | undefined
      )?.allowMultipleAnnotationsPerObject;
      // 只接受布尔配置，防止字符串 "false" 被当成开启。
      if (typeof enabled === "boolean")
        annotationPolicyOverride.value = enabled;
      return;
    }
    if (message.type === "LABEL_FORM_SWITCH") {
      const form = (message.payload as { form?: unknown } | undefined)?.form;
      if (form === "demo" || form === "templates") labelFormMode.value = form;
      return;
    }
    if (message.type === "OBJECT_FORM_SWITCH") {
      const form = (message.payload as { form?: unknown } | undefined)?.form;
      if (form === "demo" || form === "templates") objectFormMode.value = form;
      return;
    }
  }
  // 标注消息在布局消费，避免通用管理器持有业务状态。
  if (message.source === "scenario" && message.type === "ANNOTATIONS_SYNC") {
    applyingScenarioState = true;
    try {
      syncAnnotationState(message.payload as ScenarioAnnotationsSyncPayload);
      syncObjectVisibility();
    } finally {
      applyingScenarioState = false;
    }
    return;
  }
  if (message.source !== "property") return;
  if (message.type === "PROPERTY_PANEL_READY") sendPropertySnapshot();
  if (message.type === "PROPERTY_VALUES_CHANGE") {
    const payload = message.payload as
      | { objectId?: string | number; values?: Record<string, unknown> }
      | undefined;
    if (
      !payload?.values ||
      typeof payload.values !== "object" ||
      Array.isArray(payload.values)
    )
      return;
    state.value = {
      ...state.value,
      objects: state.value.objects.map((object) =>
        object.id === payload.objectId
          ? { ...object, form: { ...object.form, ...payload.values } }
          : object,
      ),
    };
  }
});
onBeforeUnmount(() => unregisterMessages?.());
// 仅对象切换同步快照，避免属性输入回传后再反向覆盖表单；就绪补发单独处理。
watch(
  () => state.value.objectId,
  () => sendPropertySnapshot(),
  { flush: "post" },
);
/** 从路由参数中提取单值字符串，兼容 Vue Router 的数组参数。 */
function getRouteParam(value: unknown): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  return typeof value === "string" ? value : "";
}

/** URL 或场景切换消息只接受已知组件模式，其他值沿用原 Demo。 */
function getTemplateMode(value: unknown): "demo" | "templates" {
  return value === "templates" ? "templates" : "demo";
}

/** 加载固定 Demo 标签配置，不调用业务接口。 */
async function loadLabels() {
  if (!taskId.value) return;
  labelConfigs.value = createDemoLabels();
  labels.value = labelConfigs.value.map((item) => ({
    id: item.labelId,
    label: item.labelName,
  }));
  handleLabelListChange(labels.value);
  state.value.objects = createDemoObjects();
  if (labels.value.length > 0) handleLabelActiveChange(labels.value[0].id);
}

onMounted(async () => {
  // itemId 作为当前样本上下文保留，供后续对象和标注接口使用。
  void itemId.value;
  await loadLabels();
  // 配置与订阅完成后才通知场景，iframe load 可能早于异步布局挂载。
  if (taskId.value) emit("label-ready");
});

let applyingScenarioState = false;
// 只有本地操作通知场景；同步 watcher 让入站消息的抑制边界覆盖本次状态更新。
watch(
  () => state.value.annotationId,
  (annotationId) => {
    if (!applyingScenarioState) emit("annotation-activate", { annotationId });
  },
  { flush: "sync" },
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
  // 每个标签默认展示第一个对象的表单，切换不修改已有属性值。
  const object = state.value.objects.find(
    (item) => item.labelKey === active && item.visible !== false,
  );
  state.value = {
    ...state.value,
    labelId: active,
    objectId: object?.id ?? null,
    annotationId: firstVisibleAnnotation(object),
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
  const currentId = info.annotation?.annotationId;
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
      // 动作携带全量快照时优先采用，避免异步挂载或快速连续消息留下旧列表。
      const annotations = info.annotations ?? state.value.annotations;
      const annotationId = annotations.some(
        (item) => item.annotationId === id && item.visible !== false,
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
        annotations,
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
  const label = labels.value.find((item) => item.id === labelId);
  if (newAnnotations.length === 0 || labelId === null || !label) {
    state.value = { ...state.value, objects: list };
    return;
  }
  // 归属与去重共用 common 策略，Demo 只提供自身对象身份和命名规则。
  const assignment = assignAnnotationsToObjects({
    objects: list,
    annotationIds: newAnnotations.map((item) => item.annotationId),
    labelId,
    objectId: state.value.objectId,
    allowMultipleAnnotationsPerObject: allowMultipleAnnotationsPerObject.value,
    createObject: () => ({
      id: createObjectUuid(),
      label: createObjectName(label.label, list, labelId),
      annotations: [],
      form: {},
      labelKey: labelId,
    }),
  });
  state.value = {
    ...state.value,
    ...assignment,
  };
}

/** 更新对象列表，清理删除对象后残留的对象和标注激活状态。 */
function handleObjectListChange(
  labelId: number,
  list: ScenarioLabelPanelObject[],
) {
  if (readOnly.value) return;
  // 折叠面板中的编辑回调也按其标签更新，不依赖当前激活标签。
  const replacements = new Map(list.map((item) => [item.id, item]));
  const objects = state.value.objects.flatMap((item) =>
    item.labelKey === labelId ? (replacements.get(item.id) ?? []) : item,
  );
  const object = objects.find((item) => item.id === state.value.objectId);
  state.value = {
    ...state.value,
    // 子组件只回传当前标签的列表，保留其他标签对象和属性。
    objects,
    objectId: object?.id ?? null,
    annotationId: object
      ? object.annotations.includes(state.value.annotationId ?? "")
        ? state.value.annotationId
        : firstVisibleAnnotation(object)
      : null,
  };
}

/** 对象切换默认选中其首个标注，取消激活或空对象时清空标注选择。 */
function handleObjectActiveChange(active: string | number | null) {
  const object = state.value.objects.find((item) => item.id === active);
  if (object?.visible === false) return;
  state.value = {
    ...state.value,
    labelId: object?.labelKey ?? state.value.labelId,
    objectId: object?.id ?? null,
    annotationId: firstVisibleAnnotation(object),
  };
}

/** 对象可能包含多条标注，选择时跳过已隐藏项；初始快照到达前兼容已有关系。 */
function firstVisibleAnnotation(object?: ScenarioLabelPanelObject) {
  return object?.annotations.find(isAnnotationVisible) ?? null;
}

/** 可见性以场景回填为准，缺省 visible 延续旧版可见语义。 */
function isAnnotationVisible(id: string | number) {
  return (
    state.value.annotations.find((item) => item.annotationId === String(id))
      ?.visible !== false
  );
}

/** 明细显示场景最新名称；快照未到达或名称为空时保留真实 ID，避免空白入口。 */
function getAnnotationName(id: string | number): string {
  return (
    state.value.annotations
      .find((item) => item.annotationId === String(id))
      ?.annotationName?.trim() || String(id)
  );
}

/** 激活对象下的标注，并同步当前对象，供场景定位绘制结果。 */
function handleAnnotationActiveChange(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  const object = state.value.objects.find((item) => item.id === value.objectId);
  if (
    !object ||
    object.visible === false ||
    !object.annotations.includes(value.annotationId) ||
    !isAnnotationVisible(value.annotationId)
  )
    return;
  state.value = {
    ...state.value,
    labelId: object.labelKey,
    objectId: value.objectId,
    annotationId: value.annotationId,
  };
}

/** 删除标注及其对象关联；最后一个标注删除后保留空对象及属性。 */
function handleAnnotationDelete(value: {
  objectId: string | number;
  annotationId: string | number;
}) {
  if (readOnly.value) return;
  const object = state.value.objects.find((item) => item.id === value.objectId);
  // 确认期间标注可能已由场景删除，过期操作不再发出重复删除消息。
  if (!object?.annotations.includes(value.annotationId)) return;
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
    annotations: state.value.annotations.filter(
      (item) => item.annotationId !== String(value.annotationId),
    ),
    annotationId:
      state.value.annotationId === value.annotationId
        ? null
        : state.value.annotationId,
  };
  emit("annotation-remove", { annotationIds: [value.annotationId] });
}

/** 删除对象时通知场景移除该对象关联的全部标注。 */
function handleObjectDelete(item: ScenarioLabelPanelObject) {
  if (readOnly.value) return;
  removeObjects([item]);
}

/** 显隐只更新当前对象及其关联标注，不改动对象属性和标签归属。 */
function handleObjectVisibilityChange(value: {
  objectId: string | number;
  visible: boolean;
}) {
  const object = state.value.objects.find((item) => item.id === value.objectId);
  if (!object) return;

  setObjectsVisibility([object], value.visible);
}

/** 标签级操作只作用于该标签下已有对象，不修改标签中心配置。 */
function handleLabelVisibilityChange(value: {
  labelId: number;
  visible: boolean;
}) {
  setObjectsVisibility(
    objectsByLabel.value.get(value.labelId) ?? [],
    value.visible,
  );
}

/** 确认后批量删除标签下对象，保留标签本身作为后续新建入口。 */
function handleLabelObjectsDelete(label: ScenarioLabelPanelLabel) {
  if (readOnly.value) return;
  removeObjects(objectsByLabel.value.get(label.id) ?? []);
}

/** 同步对象及全部关联标注可见性，隐藏选中对象时清空属性和场景选择。 */
function setObjectsVisibility(
  objects: ScenarioLabelPanelObject[],
  visible: boolean,
) {
  const ids = new Set(objects.map((item) => item.id));
  const annotationIds = [
    ...new Set(objects.flatMap((item) => item.annotations.map(String))),
  ];
  const activeObjectWasHidden = !visible && ids.has(state.value.objectId ?? "");
  const activeWasHidden =
    !visible &&
    state.value.annotationId !== null &&
    annotationIds.includes(String(state.value.annotationId));
  state.value = {
    ...state.value,
    objects: state.value.objects.map((item) =>
      ids.has(item.id) ? { ...item, visible } : item,
    ),
    annotations: state.value.annotations.map((item) =>
      annotationIds.includes(item.annotationId) ? { ...item, visible } : item,
    ),
    objectId: activeObjectWasHidden ? null : state.value.objectId,
    annotationId: activeWasHidden ? null : state.value.annotationId,
  };
  if (annotationIds.length > 0)
    emit("annotation-visibility", { annotationIds, visible });
}

/** 本地先清理完整关联再通知宿主，收集不依赖宿主消息回来的时间。 */
function removeObjects(objects: ScenarioLabelPanelObject[]) {
  const ids = new Set(objects.map((item) => item.id));
  const annotationIds = [
    ...new Set(objects.flatMap((item) => item.annotations.map(String))),
  ];
  const activeDeleted = ids.has(state.value.objectId ?? "");
  state.value = {
    ...state.value,
    objects: state.value.objects.filter((item) => !ids.has(item.id)),
    annotations: state.value.annotations.filter(
      (item) => !annotationIds.includes(item.annotationId),
    ),
    objectId: activeDeleted ? null : state.value.objectId,
    annotationId:
      activeDeleted || annotationIds.includes(String(state.value.annotationId))
        ? null
        : state.value.annotationId,
  };
  if (annotationIds.length) emit("annotation-remove", { annotationIds });
}

/** 场景更新或重载后的真实可见性回填到对象，避免按钮状态与绘制器不一致。 */
function syncObjectVisibility() {
  const annotations = new Map(
    state.value.annotations.map((item) => [item.annotationId, item]),
  );
  state.value.objects = state.value.objects.map((object) => {
    const linked = object.annotations.flatMap(
      (id) => annotations.get(String(id)) ?? [],
    );
    if (!linked.length) return object;
    const visible = linked.some((item) => item.visible !== false);
    return visible === (object.visible !== false)
      ? object
      : { ...object, visible };
  });
  const active = state.value.objects.find(
    (item) => item.id === state.value.objectId,
  );
  // 一组对象仍可能有其他可见标注，单条隐藏只清掉该标注的激活。
  const annotationHidden =
    state.value.annotationId !== null &&
    !isAnnotationVisible(state.value.annotationId);
  if (active?.visible === false || annotationHidden)
    state.value = {
      ...state.value,
      objectId: active?.visible === false ? null : state.value.objectId,
      annotationId: null,
    };
}
</script>

<style scoped lang="less">
.health-label-panel {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* suffix 位于对象操作区之前，独占末行以免挤走名称和公共操作按钮。 */
.hlp-annotations {
  order: 1;
  flex-basis: 100%;
  min-width: 0;
  margin: 0;
  padding-left: 16px;
  list-style: none;
}

.hlp-annotation {
  display: flex;
  align-items: center;
  gap: 4px;
}

.hlp-annotation-select {
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.hlp-annotation-select[aria-pressed="true"] {
  color: var(--dm-primary);
}

.hlp-annotation-select:disabled {
  color: var(--dm-text-disabled);
  cursor: not-allowed;
}
</style>
