<template>
  <section
    class="road-pc-panel flex flex-column font-base"
    :class="panelClasses"
  >
    <header v-if="mockEnabled" class="rpc-preview pd-12">
      <div class="flex items-center gap-12">
        <strong>{{ $t("scenarioRoad.preview") }}</strong>
        <a-tag v-if="readOnly">{{ $t("scenarioRoad.readOnly") }}</a-tag>
        <a-tag v-else :color="state?.dirty ? 'orange' : 'green'">
          {{ $t(state?.dirty ? "scenarioRoad.dirty" : "scenarioRoad.clean") }}
        </a-tag>
      </div>
      <p class="rpc-hint">{{ $t("scenarioRoad.previewHint") }}</p>
      <div class="rpc-controls flex items-center gap-12">
        <label class="flex items-center gap-12">
          {{ $t("scenarioRoad.frame") }}
          <a-select
            class="rpc-frame"
            :value="state?.context.frameId"
            :options="frameOptions"
            :disabled="busy"
            :aria-label="$t('scenarioRoad.frame')"
            @change="handleFrameChange"
          />
        </label>
        <a-button :disabled="disabled" :loading="busy" @click="handleSave">
          {{ $t("scenarioRoad.save") }}
        </a-button>
        <a-button
          type="primary"
          :disabled="disabled"
          :loading="busy"
          @click="handleSubmit"
        >
          {{ $t("scenarioRoad.submit") }}
        </a-button>
        <a-popconfirm
          :title="$t('scenarioRoad.reloadConfirm')"
          :ok-text="$t('scenarioRoad.confirmReload')"
          :cancel-text="$t('scenarioTemplates.cancel')"
          :disabled="busy || !state"
          @confirm="reload"
        >
          <a-button :disabled="busy || !state">{{
            $t("scenarioRoad.reload")
          }}</a-button>
        </a-popconfirm>
        <a-checkbox v-model:checked="failNextSave" :disabled="disabled">
          {{ $t("scenarioRoad.failNext") }}
        </a-checkbox>
      </div>
    </header>
    <a-empty
      v-if="!state"
      class="pd-20"
      :description="$t('scenarioRoad.waiting')"
    />
    <div v-else class="rpc-body">
      <section v-if="showLabels" class="rpc-labels">
        <ResultSourcePanel
          v-if="resultFilters"
          :filters="resultFilters"
          :disabled="resultFiltersDisabled"
          @change="changeResultFilters"
        />
        <details
          v-if="state.classifications?.length"
          class="rpc-classifications"
          open
        >
          <summary class="rpc-heading pd-12 font-base">
            {{ $t("scenarioRoad.classifications") }}
          </summary>
          <template v-if="state.hasClassifications">
            <ScenarioPropertyForm
              v-for="group in classificationForms"
              :key="group.key"
              :schema="group.schema"
              :values="group.values"
              :disabled="classificationDisabled"
              :theme="theme"
              @change="group.change"
            />
          </template>
          <a-empty v-else :description="$t('scenarioRoad.noAttributes')" />
        </details>
        <h3 class="rpc-heading pd-12 font-base">
          {{ $t("scenarioRoad.labels") }}
        </h3>
        <ScenarioLabelForm
          :key="frameKey"
          :items="labels"
          :active="state.labelId"
          object-actions
          delete-enabled
          :disabled="disabled"
          v-on="labelEvents"
        >
          <template #default="{ label }">
            <ScenarioObjectForm
              v-bind="getObjectProps(label.id)"
              visibility-enabled
              :disabled="disabled"
              v-on="objectEvents"
            />
          </template>
        </ScenarioLabelForm>
      </section>
      <section v-if="showProperties" class="rpc-properties">
        <RoadPropertyPanel
          v-if="fullPropertyPanel && state.propertyPanel"
          :key="propertyKey"
          :panel="state.propertyPanel"
          :schema="activeSchema"
          :values="activeObject?.form ?? null"
          :disabled="disabled"
          :theme="theme"
          @change="propertyChange"
          v-on="propertyPanelEvents"
        />
        <h3 v-if="!embedded" class="rpc-heading pd-12 font-base">
          {{ $t("scenarioRoad.properties") }}
        </h3>
        <ScenarioPropertyForm
          v-if="!fullPropertyPanel"
          :key="propertyKey"
          :schema="activeSchema"
          :values="activeObject?.form ?? null"
          :disabled="disabled"
          :theme="theme"
          @change="propertyChange"
        />
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useThemeStore } from "@/stores/theme";
import ScenarioLabelForm from "../../templates/LabelForm.vue";
import ScenarioObjectForm from "../../templates/ObjectForm.vue";
import ScenarioPropertyForm from "../../templates/PropertyForm.vue";
import RoadPropertyPanel from "./PropertyPanel.vue";
import ResultSourcePanel from "./ResultSourcePanel.vue";
import type {
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLayoutMessageProps,
} from "../../type";
import type { RoadAction, RoadIntent } from "./types";
import { useRoadPanel } from "./useRoadPanel";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  (event: "label-ready"): void;
  (event: "road-intent", intent: RoadIntent): void;
}>();
const {
  state,
  resultFilters,
  resultFiltersDisabled,
  changeResultFilters,
  mock,
  mockEnabled,
  readOnly,
  disabled,
  busy,
  failNextSave,
  dispatch,
  switchFrame,
  reload,
  save,
} = useRoadPanel(
  props,
  (intent) => emit("road-intent", intent),
  () => emit("label-ready"),
);
const themeStore = useThemeStore();
const route = useRoute();
// 宿主将右栏和属性浮窗独立放置；无分区参数时仍保留开发预览。
const embedded = computed(() =>
  ["labels", "properties"].includes(String(route.query.panel)),
);
// 嵌入右栏比管理端页面窄；仅挂载期间取消 body 最小宽度，切走后恢复。
watch(
  embedded,
  (value, _previous, onCleanup) => {
    if (!value) return;
    document.body.classList.add("road-pc-embedded");
    onCleanup(() => document.body.classList.remove("road-pc-embedded"));
  },
  { immediate: true },
);
const showLabels = computed(() => route.query.panel !== "properties");
const showProperties = computed(() => route.query.panel !== "labels");
// 仅嵌入属性窗口且宿主提供完整元信息时切换外壳，保留旧调试入口。
const fullPropertyPanel = computed(
  () => route.query.panel === "properties" && !!state.value?.propertyPanel,
);
const panelClasses = computed(() => ({
  "rpc-panel--embedded": embedded.value,
  "rpc-panel--dark": embedded.value && themeStore.isDark,
  "rpc-panel--property": fullPropertyPanel.value,
}));
// 展示数据由宿主确认的快照推导，组件内不建立第二份对象集合。
const theme = computed(() => (themeStore.isDark ? "dark" : "light"));
const frameOptions = computed(
  () =>
    mock.value?.frames.map((frame) => ({
      value: frame.id,
      label: frame.name,
    })) ?? [],
);
const frameKey = computed(() =>
  JSON.stringify([
    state.value?.context.taskId,
    state.value?.context.itemId,
    state.value?.context.frameId,
  ]),
);
const propertyKey = computed(() =>
  JSON.stringify([frameKey.value, state.value?.objectId]),
);
const activeObject = computed(() =>
  state.value?.objects.find((object) => object.id === state.value?.objectId),
);
const activeSchema = computed(
  () =>
    state.value?.labels.find(
      (label) => label.id === activeObject.value?.labelKey,
    )?.schema ?? [],
);
const labels = computed(
  () =>
    state.value?.labels.map((label) => {
      const objects = state.value!.objects.filter(
        (object) => object.labelKey === label.id,
      );
      return {
        ...label,
        objectCount: objects.length,
        visible: objects.some((object) => object.visible !== false),
      };
    }) ?? [],
);

/** 获取标签下的对象展示数据，不把 schema 或几何传给对象模板。 */
function getObjectProps(labelId: number) {
  return {
    items:
      state.value?.objects.filter((object) => object.labelKey === labelId) ??
      [],
    active: state.value?.objectId ?? null,
    annotationId: state.value?.annotationId ?? null,
  };
}

// 每次渲染捕获上下文；已卸载的旧表单即使晚发事件也不会更新新对象。
const sendAction = computed(() => {
  const context = state.value?.context;
  return (action: RoadAction) => {
    if (context) dispatch(action, context);
  };
});
// 全局属性沿用帧字段值；绑定本次渲染的上下文，切帧后的迟到回调由 dispatch 拒绝。
const classificationDisabled = computed(
  () => disabled.value || state.value?.classificationDisabled !== false,
);
const classificationForms = computed(() => {
  const send = sendAction.value;
  return (state.value?.classifications ?? []).map((group) => ({
    key: `${frameKey.value}:${group.id}`,
    schema: group.attrs,
    values: Object.fromEntries(
      group.attrs.map((field) => [field.id, field.value]),
    ),
    /** 公共表单发出字段补丁，仅转发当前组中确实存在的字段。 */
    change(values: Record<string, unknown>) {
      for (const [fieldId, value] of Object.entries(values)) {
        if (group.attrs.some((field) => field.id === fieldId))
          send({
            type: "update-classification",
            classificationId: group.id,
            fieldId,
            value,
          });
      }
    },
  }));
});
const labelEvents = computed(() => {
  const send = sendAction.value;
  return {
    "active-change": (labelId: number) =>
      send({ type: "select-label", labelId }),
    "visibility-change": (value: { labelId: number; visible: boolean }) =>
      send({ type: "label-visibility", ...value }),
    "objects-delete": (label: ScenarioLabelPanelLabel) =>
      send({ type: "delete-label-objects", labelId: label.id }),
  };
});
const objectEvents = computed(() => {
  const send = sendAction.value;
  const objects = state.value?.objects ?? [];
  return {
    "active-change": (objectId: string | number | null) =>
      send({ type: "select-object", objectId }),
    "visibility-change": (value: {
      objectId: string | number;
      visible: boolean;
    }) => send({ type: "object-visibility", ...value }),
    "annotation-active": (value: {
      objectId: string | number;
      annotationId: string | number;
    }) => send({ type: "select-annotation", ...value }),
    "annotation-delete": (value: {
      objectId: string | number;
      annotationId: string | number;
    }) => send({ type: "delete-annotation", ...value }),
    delete: (object: ScenarioLabelPanelObject) =>
      send({ type: "delete-object", objectId: object.id }),
    // 公共模板删除也发 list-change；这里只处理改名，避免重复执行删除。
    "list-change": (items: ScenarioLabelPanelObject[]) => {
      const renamed = items.find((item) =>
        objects.some((old) => old.id === item.id && old.label !== item.label),
      );
      if (renamed)
        send({
          type: "rename-object",
          objectId: renamed.id,
          name: renamed.label,
        });
    },
  };
});
const propertyChange = computed(() => {
  const objectId = activeObject.value?.id;
  const send = sendAction.value;
  return (values: Record<string, unknown>) => {
    if (objectId !== undefined)
      send({ type: "update-values", objectId, values });
  };
});
// 捕获当前对象及版本，旧组件迟到的关闭、追踪和质检事件不能作用于新对象。
const propertyPanelEvents = computed(() => {
  const objectId = activeObject.value?.id;
  const send = sendAction.value;
  return {
    close: () => {
      if (objectId !== undefined) send({ type: "close-properties", objectId });
    },
    "copy-track-id": () => {
      if (objectId !== undefined) send({ type: "copy-track-id", objectId });
    },
    "track-id-change": (trackId: string) => {
      if (objectId !== undefined)
        send({ type: "update-track-id", objectId, trackId });
    },
    "quality-comment": () => {
      if (objectId !== undefined)
        send({ type: "open-quality-comment", objectId });
    },
  };
});

/** Ant Select 值收窄后交由模拟宿主切帧。 */
function handleFrameChange(value: unknown) {
  if (typeof value === "string") switchFrame(value);
}
/** 保存草稿允许暂存未通过提交校验的字段。 */
function handleSave() {
  void save();
}
/** 提交共用保存入口，但先检查所有帧的公共表单规则。 */
function handleSubmit() {
  void save(true);
}
</script>

<style scoped lang="less">
:global(body.road-pc-embedded) {
  min-width: 0;
}
.road-pc-panel {
  width: 100%;
  height: 100%;
  overflow: auto;
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.rpc-preview {
  border-bottom: 1px solid var(--dm-border);
}
.rpc-hint {
  color: var(--dm-text-2);
  margin: 8px 0 12px;
}
.rpc-controls {
  flex-wrap: wrap;
}
.rpc-frame {
  width: 140px;
}
.rpc-body {
  display: grid;
  grid-template-columns: minmax(260px, 320px) minmax(0, 1fr);
  min-height: 0;
  flex: 1;
}
.rpc-labels,
.rpc-properties {
  min-width: 0;
  overflow: auto;
}
.rpc-labels {
  border-right: 1px solid var(--dm-border);
}
.rpc-heading {
  margin: 0;
  border-bottom: 1px solid var(--dm-border);
  color: var(--dm-text);
}
.rpc-labels :deep(.scenario-label-form) {
  height: auto;
  border: 0;
}
.rpc-panel--embedded .rpc-body {
  display: block;
  flex: 1;
  overflow: auto;
}
.rpc-panel--embedded .rpc-labels {
  border: 0;
}
.rpc-classifications {
  border-bottom: 1px solid var(--dm-border);
}
.rpc-classifications summary {
  cursor: pointer;
}
.rpc-classifications :deep(.scenario-property-form) {
  height: auto;
  overflow: visible;
  padding: 12px;
}
.rpc-panel--embedded {
  overflow: hidden;
}
.rpc-panel--embedded .rpc-labels {
  overflow: visible;
}
.rpc-panel--embedded .road-result-source {
  border: 0;
  border-bottom: 1px solid var(--dm-border);
  border-radius: 0;
}
.rpc-panel--embedded .rpc-heading {
  font-weight: 600;
}
.rpc-panel--embedded :deep(.scenario-property-form) {
  height: auto;
  padding: 0;
}
/* 工作台配色只作用于 road 嵌入区，公共模板仍通过主题变量渲染。 */
.rpc-panel--dark {
  --road-input-bg: #111c2d;
  --dm-bg-container: #111827;
  --dm-border: #26344b;
  --dm-text: #d7e0ee;
  --dm-text-2: #a6b3c7;
  --dm-text-3: #7f8ea6;
  --dm-primary-bg: #1c3456;
  --dm-primary: #5b9cf5;
}
.rpc-panel--property,
.rpc-panel--property .rpc-body,
.rpc-panel--property .rpc-properties {
  height: 100%;
  overflow: hidden;
}
.rpc-panel--embedded :deep(.ant-collapse-header) {
  padding: 8px;
  align-items: center;
}
.rpc-panel--embedded :deep(.slf-name) {
  overflow-wrap: normal;
}
.rpc-panel--embedded :deep(.sof-list) {
  gap: 4px;
  padding: 4px;
}
.rpc-panel--embedded :deep(.sof-item) {
  min-height: 34px;
  line-height: 24px;
  padding: 4px 6px;
  border-radius: 4px;
}
@media (max-width: 640px) {
  .road-pc-panel:not(.rpc-panel--embedded) .rpc-body {
    display: flex;
    flex-direction: column;
    flex: none;
  }
  .rpc-labels {
    border-right: 0;
    border-bottom: 1px solid var(--dm-border);
  }
}
</style>
