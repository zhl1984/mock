<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined } from "@ant-design/icons-vue";
import { useThemeStore } from "@/stores/theme";
import type { ScenarioIframeLabel } from "@/views/scenario-iframe/api";
import PropertyForm from "@/views/scenario-iframe/templates/PropertyForm.vue";
import { objectSchema } from "./validation";
import type { ObjectRecord } from "./types";
import { relationOptions, selectedRelation } from "./relations";

// 卡片只上报用户意图，不直接修改父对象或读取场景消息。
// items 必须是全样本集合，关联候选不能受当前片段显示范围影响。
const props = defineProps<{
  item: ObjectRecord;
  items: ObjectRecord[];
  labels: ScenarioIframeLabel[];
  disabled: boolean;
  nameError?: string;
  labelError?: string;
  relationError?: string;
  metaError?: string;
  validateVersion: number;
  removing: boolean;
}>();
const emit = defineEmits<{
  name: [value: string];
  nameBlur: [];
  label: [value: number];
  relation: [value: string | null];
  attributes: [changes: Record<string, unknown>];
  remove: [];
  frameLocate: [value: { frameId: number }];
}>();
const { t } = useI18n();
const themeStore = useThemeStore();
const form = ref<InstanceType<typeof PropertyForm>>();
const options = computed(() =>
  props.labels.map((label) => ({
    value: label.labelId,
    label: label.labelName,
  })),
);
const labelValue = computed(() => props.item.labelId ?? undefined);
const relations = computed(() => relationOptions(props.items, props.item));
const relation = computed(() => selectedRelation(props.items, props.item));
const frameText = computed(() =>
  props.item.meta.frameId === undefined
    ? t("annotationObjects.unknownFrame")
    : t("annotationObjects.frameValue", { frame: props.item.meta.frameId }),
);
const canLocateFrame = computed(
  () =>
    Number.isSafeInteger(props.item.meta.frameId) &&
    (props.item.meta.frameId ?? 0) > 0,
);
/** 定位属于浏览行为，独立于标注编辑权限；未知帧不发送请求。 */
function handleFrameLocate() {
  if (canLocateFrame.value && props.item.meta.frameId !== undefined)
    emit("frameLocate", { frameId: props.item.meta.frameId });
}
const theme = computed(() => (themeStore.isDark ? "dark" : "light"));
const schema = computed(() =>
  objectSchema(
    props.labels.find((label) => label.labelId === props.item.labelId),
  ),
);
// 字段提示随父级校验结果更新，统一落在对应控件下方。
const nameStatus = computed(() => (props.nameError ? "error" : undefined));
const labelStatus = computed(() => (props.labelError ? "error" : undefined));
const relationStatus = computed(() =>
  props.relationError ? "error" : undefined,
);
const metaStatus = computed(() => (props.metaError ? "error" : undefined));
// 父级收集时触发可见卡片校验；跨片段不可见数据由纯规则统一校验。
// 动态表单显式调用 showErrors，不能仅返回校验结果却没有字段提示。
watch(
  () => props.validateVersion,
  () => form.value?.validateValues([], props.item.values, true),
);
/**
 * 简单控件事件在脚本中收窄类型，模板不承担 TS 转换。
 * 输入保留原始草稿，合法性由父层按全样本校验。
 */
function handleName(value: string) {
  emit("name", value);
}
/** 失焦时由父层做全样本名称唯一性校验。 */
function handleNameBlur() {
  emit("nameBlur");
}
/**
 * 标签只能选择已加载配置，不把清空值伪装成标签身份。
 * 清空属性和关联由父模型完成，卡片不能改写收到的 props。
 */
function handleLabel(value: unknown) {
  if (typeof value === "number") emit("label", value);
}
/**
 * 允许清空关联；空值表达拆分当前对象而不是删除轨迹。
 * Select 的未知值在脚本内处理，避免模板里的联合类型断言。
 */
function handleRelation(value: unknown) {
  if (value == null || typeof value === "string")
    emit("relation", value ?? null);
}
/**
 * 仅上报属性补丁，保留对象父级的元信息及完整表单。
 * 不在控件 change 中广播整条轨迹，复制后的属性属于当前对象。
 */
function handleAttributes(changes: Record<string, unknown>) {
  emit("attributes", changes);
}
/**
 * 删除交由父级统一管理二次确认与通信。
 * 此处不隐藏卡片，最终移除必须由场景快照确认。
 */
function handleRemove() {
  emit("remove");
}
</script>

<template>
  <article class="annotation-object-card pd-12">
    <a-form layout="vertical" size="middle" :disabled="disabled">
      <a-form-item :validate-status="nameStatus" :help="nameError">
        <template #label>
          <span class="aoc-name-label"
            ><span class="aoc-required">*</span
            >{{ t("annotationObjects.name") }}</span
          >
          <a-button
            class="icon-btn"
            type="text"
            danger
            :disabled="disabled || removing"
            :aria-label="t('annotationObjects.remove')"
            @click="handleRemove"
            ><DeleteOutlined
          /></a-button>
        </template>
        <a-input
          :value="item.name"
          :disabled="disabled"
          @update:value="handleName"
          @blur="handleNameBlur"
        />
      </a-form-item>
      <a-form-item
        :label="t('annotationObjects.label')"
        required
        :validate-status="labelStatus"
        :help="labelError"
      >
        <a-select
          :value="labelValue"
          :options="options"
          :disabled="disabled"
          @change="handleLabel"
        />
      </a-form-item>
      <a-form-item
        :label="t('annotationObjects.frame')"
        :help="metaError"
        :validate-status="metaStatus"
      >
        <button
          type="button"
          class="aoc-frame"
          :disabled="!canLocateFrame"
          @click="handleFrameLocate"
        >
          {{ frameText }}
        </button>
      </a-form-item>
      <a-form-item
        :label="t('annotationObjects.relation')"
        :validate-status="relationStatus"
        :help="relationError"
      >
        <a-select
          :value="relation"
          :options="relations"
          :disabled="disabled"
          :placeholder="t('annotationObjects.selectRelation')"
          allow-clear
          @change="handleRelation"
        />
      </a-form-item>
    </a-form>
    <PropertyForm
      v-if="schema.length"
      ref="form"
      class="aoc-attributes"
      :schema="schema"
      :values="item.values"
      :disabled="disabled"
      :theme="theme"
      @change="handleAttributes"
    />
  </article>
</template>

<style scoped lang="less">
.annotation-object-card {
  width: 100%;
  min-width: 0;
  flex-shrink: 0;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.aoc-name-label {
  flex: 1;
  min-width: 0;
}
.aoc-required {
  color: var(--dm-error);
  margin-right: 4px;
}
.aoc-frame {
  color: var(--dm-primary);
  border: 0;
  padding: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
}
.aoc-frame:disabled {
  color: var(--dm-text-3);
  cursor: default;
}
.annotation-object-card :deep(.ant-form-item-label > label) {
  width: 100%;
}
.annotation-object-card .aoc-attributes {
  height: auto;
  padding: 0;
}
</style>
