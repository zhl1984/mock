<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { useThemeStore } from "@/stores/theme";
import type { DynamicFormField } from "@/dynamic-form/types";
import { scenarioIframeApi } from "@/views/scenario-iframe/api";
import PropertyForm from "@/views/scenario-iframe/templates/PropertyForm.vue";
import { validateSchemaValues } from "@/views/scenario-iframe/templates/propertyForm";
import { toDynamicFormSchema } from "@/views/scenario-iframe/layouts/2d/data";
import type {
  ScenarioCollectResponse,
  ScenarioLayoutMessageProps,
} from "@/views/scenario-iframe/type";

/** 每个标签拥有独立编辑值，允许不同标签复用相同属性 ID。 */
interface LabelGroup {
  id: number;
  /** 历史人工结果 ID，与标签 ID 分开，避免编辑时重复新增。 */
  resultId?: number;
  name: string;
  schema: DynamicFormField[];
  values: Record<string, unknown>;
}

defineOptions({ name: "EmbodiedGlobalLabelPanel", inheritAttrs: false });
const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{ ready: [] }>();
const route = useRoute();
// 未传模式默认为标注；标注和返修可编辑，未知值保持只读以避免误改。
const formDisabled = computed(() => {
  const mode = route.query.mode === undefined ? "annotation" : route.query.mode;
  return mode !== "annotation" && mode !== "re";
});
const { t } = useI18n();
const themeStore = useThemeStore();
const theme = computed(() => (themeStore.isDark ? "dark" : "light"));
const groups = shallowRef<LabelGroup[]>([]);
const propertyForms = ref<InstanceType<typeof PropertyForm>[]>([]);
const loading = ref(false);
const loaded = ref(false);
const initialized = ref(false);

/** 完整初始化按标签身份替换属性；null 恢复配置默认值，数组不补默认值。 */
function applyInitialData(payload: unknown) {
  if (!loaded.value) return;
  if (
    payload !== null &&
    (!Array.isArray(payload) ||
      !payload.every((item: unknown) => {
        if (!item || typeof item !== "object") return false;
        return (
          "labelId" in item &&
          typeof item.labelId === "number" &&
          Number.isFinite(item.labelId) &&
          "labelAttributes" in item &&
          item.labelAttributes !== null &&
          typeof item.labelAttributes === "object" &&
          !Array.isArray(item.labelAttributes)
        );
      }))
  )
    return;
  // 先解析完整列表再替换，非法消息不能破坏当前表单。
  const entries = payload as
    | {
        id?: number | null;
        labelId: number;
        labelAttributes: Record<string, unknown>;
      }[]
    | null;
  if (
    entries &&
    new Set(entries.map((item) => item.labelId)).size !== entries.length
  )
    return;
  groups.value = groups.value.map((group) => ({
    ...group,
    resultId:
      entries?.find((item) => item.labelId === group.id)?.id ?? undefined,
    values:
      entries === null
        ? Object.fromEntries(
            group.schema
              .filter((field) => field.value !== undefined)
              .map((field) => [field.id, structuredClone(field.value)]),
          )
        : structuredClone(
            entries.find((item) => item.labelId === group.id)
              ?.labelAttributes ?? {},
          ),
  }));
  initialized.value = true;
}

/** 暂存保留未完成属性；提交校验所有分组，通过后交由宿主保存。 */
function collectGlobalLabels(request: {
  purpose: string;
}): ScenarioCollectResponse {
  // 配置未就绪或加载失败时不能将空集合误当作有效结果。
  if (!loaded.value || loading.value || !initialized.value) {
    return {
      valid: false,
      errors: [{ message: t("actionSegments.globalNotReady") }],
    };
  }
  // 校验读取当前快照，不依赖表单 ref 的渲染顺序或是否已经更新。
  if (request.purpose === "annotation-submit") {
    const errors = groups.value.flatMap((group) =>
      validateSchemaValues(group.schema, group.values).map((error) => ({
        field: `GLOBAL.${group.id}.${error.field}`,
        message: `${group.name}: ${error.message}`,
      })),
    );
    // 让每组表单呈现相同规则的字段错误，便于用户就地修正。
    propertyForms.value.forEach((form) =>
      form.validateValues([], form.$props.values ?? {}, true),
    );
    if (errors.length) return { valid: false, errors };
  }
  return {
    data: {
      GLOBAL: groups.value.map((group) => ({
        ...(group.resultId != null
          ? { id: group.resultId }
          : { frontId: `global:${group.id}` }),
        reviewAction: "ADD",
        classAttributes: { modelObject: null, frontObject: null },
        labelId: group.id,
        name: group.name,
        labelAttributes: structuredClone(group.values),
      })),
    },
  };
}
const unregisterCollectors = [
  props.registerCollector?.("annotation-draft", collectGlobalLabels),
  props.registerCollector?.("annotation-submit", collectGlobalLabels),
];
onBeforeUnmount(() =>
  unregisterCollectors.forEach((unregister) => unregister?.()),
);

/** 标注和返修模式更新所属标签；整体替换集合以触发 shallowRef 渲染。 */
function handleChange(id: number, changes: Record<string, unknown>) {
  // 拦截模式切换前遗留的表单事件，不能只依赖控件禁用状态。
  if (formDisabled.value || !initialized.value) return;
  groups.value = groups.value.map((group) =>
    group.id === id
      ? { ...group, values: { ...group.values, ...changes } }
      : group,
  );
}

/** 切换任务时重新加载；watch 清理同时隔离过期响应与卸载后的写入。 */
watch(
  () => [route.params.taskId, route.params.itemId],
  async ([taskId, itemId], _previous, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    groups.value = [];
    loaded.value = false;
    initialized.value = false;
    loading.value = false;
    // 入口通常已校验参数，保留独立挂载时的空值保护。
    if (typeof taskId !== "string" || !taskId) return;
    loading.value = true;
    try {
      const [config, initial] = await Promise.all([
        scenarioIframeApi.getLabelConfig(taskId, "GLOBAL"),
        scenarioIframeApi.queryAnnotations(taskId, String(itemId), {
          scope: { targetTypes: ["GLOBAL"] },
        }),
      ]);
      if (!active) return;
      groups.value = config.labels
        .filter((label) => label.labelType === "GLOBAL")
        .map((label) => ({
          id: label.labelId,
          name: label.labelName,
          schema: toDynamicFormSchema(label.attributes),
          // 收集包含未编辑的默认值，与表单初始展示保持一致。
          values: Object.fromEntries(
            toDynamicFormSchema(label.attributes)
              .filter((field) => field.value !== undefined)
              .map((field) => [field.id, field.value]),
          ),
        }));
      loaded.value = true;
      applyInitialData(initial.GLOBAL ?? []);
      loading.value = false;
      emit("ready");
    } catch (error) {
      // API 业务校验拒绝时显示响应消息，过期任务不再提示。
      if (active) {
        message.error(
          error instanceof Error
            ? error.message
            : t("scenarioIframeLayout.loadFailed"),
        );
      }
    } finally {
      if (active) loading.value = false;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="global-label-panel">
    <div v-if="loading || !initialized" class="glp-state">
      <a-spin />
    </div>
    <div v-else-if="!groups.length" class="glp-state">
      <a-empty :description="t('scenarioIframeLayout.noData')" />
    </div>
    <section v-for="group in groups" v-else :key="group.id" class="glp-group">
      <h2 class="glp-title font-md">{{ group.name }}</h2>
      <PropertyForm
        ref="propertyForms"
        :schema="group.schema"
        :values="group.values"
        :disabled="formDisabled"
        :theme="theme"
        @change="handleChange(group.id, $event)"
      />
    </section>
  </div>
</template>

<style scoped lang="less">
.global-label-panel {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--sip-padding);
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.glp-state {
  /* 原生容器提供完整可用高度，不依赖 Spin 内部结构撑高或外边距定位。 */
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100%;
}
.glp-group + .glp-group {
  border-top: 1px solid var(--dm-border);
  padding-top: 20px;
  margin-top: 16px;
}
.glp-title {
  margin: 0 0 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
/* 分组共用外层滚动，取消模板面板的独立内边距和滚动条。 */
.glp-group :deep(.scenario-property-form) {
  padding: 0;
  height: auto;
  overflow: visible;
}
.glp-group :deep(.dynamic-form-panel) {
  padding: 0;
  height: auto;
  overflow: visible;
}
</style>
