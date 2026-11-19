<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  getLabelTemplateOptionsApi,
  type LabelTemplateOption,
} from "@/api/label-template";

const { t } = useI18n();

// 编辑模式：标签模版创建后不可修改，模块整体禁用回显。
const props = defineProps<{
  disabled?: boolean;
  annotationTypeId?: number;
}>();

// 选中模板 id 经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
const templateId = defineModel<string | undefined>("labelTemplateId");

// 模板候选与加载状态：选定项目类型后加载一次全量列表，再按类型过滤。
const templateOptions = ref<LabelTemplateOption[]>([]);
const isLoading = ref(false);
const loadFailed = ref(false);
const hasLoaded = ref(false);
let disposed = false;

// 下拉选项只展示与当前项目类型对应的模板，label 供前端搜索过滤。
const options = computed(() =>
  templateOptions.value
    .filter((item) => item.dataTypeId === String(props.annotationTypeId))
    .map((item) => ({ value: item.id, label: item.name })),
);
const templateDisabled = computed(
  () => props.disabled === true || props.annotationTypeId === undefined,
);
const templatePlaceholder = computed(() =>
  props.annotationTypeId === undefined
    ? t("projectManagement.create.placeholders.datasetNeedProjectType")
    : t("projectManagement.create.placeholders.labelTemplate"),
);

/** 选择标签模版；非字符串值（如清空）收敛为 undefined，交由必填校验兜底。 */
function handleTemplateChange(value: unknown): void {
  templateId.value = typeof value === "string" ? value : undefined;
}

/** 一次加载全量标签模版候选；失败时在模块内展示提示，支持手动重试。 */
async function loadTemplates(): Promise<void> {
  if (isLoading.value) return;
  loadFailed.value = false;
  isLoading.value = true;
  try {
    const result = await getLabelTemplateOptionsApi();
    // 接口成功但数据异常时兜底为空集合，避免下拉读取异常结构。
    if (!disposed) {
      templateOptions.value = Array.isArray(result) ? result : [];
      hasLoaded.value = true;
    }
  } catch {
    // 组件已卸载时不再回写提示状态，避免过期错误。
    if (!disposed) loadFailed.value = true;
  } finally {
    if (!disposed) isLoading.value = false;
  }
}

// 创建模式下类型变更立即移除旧模板；编辑模式由详情回填，不改动只读值。
watch(
  () => props.annotationTypeId,
  (typeId, previousTypeId) => {
    if (previousTypeId !== typeId && !props.disabled)
      templateId.value = undefined;
    if (typeId !== undefined && !hasLoaded.value) void loadTemplates();
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <!-- 容器不再嵌套 a-form：表单项由页面级 a-form 提供校验上下文（layout 与行内错误提示）。 -->
  <div class="label-template-section">
    <!-- 模板候选加载失败时不阻断表单其他字段，提供重试入口。 -->
    <a-alert
      v-if="loadFailed"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.labelTemplateLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadTemplates">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <div class="lts-row">
      <a-form-item
        :label="t('projectManagement.create.fields.labelTemplate')"
        name="labelTemplateId"
        required
      >
        <a-select
          :value="templateId"
          size="middle"
          :options="options"
          :loading="isLoading"
          :disabled="templateDisabled"
          show-search
          option-filter-prop="label"
          :placeholder="templatePlaceholder"
          @update:value="handleTemplateChange"
        />
      </a-form-item>
    </div>
  </div>
</template>

<style scoped>
/* 标签模版表单：单个下拉占两列栅格的第一列（半宽），与上方模块列宽一致。 */
.lts-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

/* 窄屏时下拉退化为单列全宽。 */
@media (width <= 640px) {
  .lts-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
