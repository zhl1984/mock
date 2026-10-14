<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Form } from "ant-design-vue";
import { useI18n } from "vue-i18n";

import type {
  LabelTemplateType,
  LabelTemplateTypeGroup,
} from "@/api/label-template";

defineOptions({ name: "TemplateTypeSelect" });

const props = withDefaults(
  defineProps<{
    groups: LabelTemplateTypeGroup[];
    value?: string;
    disabled?: boolean;
  }>(),
  { value: "", disabled: false },
);

const emit = defineEmits<{
  "update:value": [value: string];
}>();
const { t } = useI18n();
const formItem = Form.useInjectFormItemContext();
const activeGroupId = ref(props.groups[0]?.id ?? "");

/** 当前分类不在候选列表时回退首个分类，避免异步更新后出现空面板。 */
const activeGroup = computed<LabelTemplateTypeGroup | undefined>(
  () =>
    props.groups.find((group) => group.id === activeGroupId.value) ??
    props.groups[0],
);
/** 仅展示当前分类的具体类型，选项均由接口提供。 */
const activeTypes = computed<LabelTemplateType[]>(
  () => activeGroup.value?.types ?? [],
);

/** 切换分类时清理失效的具体类型，避免提交跨分类的旧值。 */
function handleGroupChange(groupId: string | number) {
  if (props.disabled) return;
  activeGroupId.value = String(groupId);
  if (!activeTypes.value.some((type) => type.id === props.value)) {
    emit("update:value", "");
    void nextTick(() => formItem.onFieldChange());
  }
}

/** 选择具体类型并向表单同步类型 ID。 */
function handleTypeSelect(type: LabelTemplateType) {
  if (props.disabled || type.disabled) return;
  emit("update:value", type.id);
  // 等待父表单接收类型 ID 后再触发字段校验，使选择及时清理旧错误。
  void nextTick(() => formItem.onFieldChange());
}

// 候选集合更新时清理失效选项；Vue 随卸载自动停止监听。
watch(
  () => props.groups,
  (groups) => {
    if (!groups.some((group) => group.id === activeGroupId.value)) {
      activeGroupId.value = groups[0]?.id ?? "";
    }
    if (
      !groups.some((group) =>
        group.types.some((type) => type.id === props.value && !type.disabled),
      )
    ) {
      emit("update:value", "");
    }
  },
  { deep: true },
);
</script>

<template>
  <a-empty v-if="!groups.length" :description="t('labelTemplate.type.empty')" />
  <div v-else class="template-type-select">
    <!-- 临时 Tabs 封装：后续类型接口稳定后可替换为公共数据类型选择组件。 -->
    <a-tabs
      :active-key="activeGroup?.id"
      size="small"
      @change="handleGroupChange"
    >
      <a-tab-pane
        v-for="group in groups"
        :key="group.id"
        :tab="group.name"
        :disabled="disabled"
      />
    </a-tabs>
    <div class="tts-grid">
      <button
        v-for="type in activeTypes"
        :key="type.id"
        class="tts-card"
        :class="{ 'tts-card--selected': type.id === value }"
        :aria-pressed="type.id === value"
        :disabled="disabled || type.disabled"
        type="button"
        @click="handleTypeSelect(type)"
      >
        <span class="tts-name">{{ type.name }}</span>
        <span v-if="type.description" class="tts-description font-xs">
          {{ type.description }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="less">
.tts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.tts-card {
  min-height: 76px;
  padding: 12px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  text-align: left;
  cursor: pointer;
}

.tts-card:hover:not(:disabled),
.tts-card--selected {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}

.tts-card:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.tts-name,
.tts-description {
  display: block;
}

.tts-name {
  font-weight: 500;
}

.tts-description {
  margin-top: 6px;
  color: var(--dm-text-3);
}

@media (max-width: 600px) {
  .tts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
