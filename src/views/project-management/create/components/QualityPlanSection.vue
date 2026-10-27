<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useQualityPlanStore } from "@/stores/quality-plan";

const { t } = useI18n();
const qualityPlanStore = useQualityPlanStore();

// 选中方案 id 由页面持有（v-model:schemeId）：模块 5 据此加载方案详情渲染审核层级。
// 编辑模式：质检方案创建后不可修改，模块禁用回显（方案 id 仍下发模块 5 渲染层级）。
defineProps<{
  schemeId?: number;
  disabled?: boolean;
}>();

// 选择变化上抛页面统一分发，本模块不再自存一份，避免两处状态漂移。
const emit = defineEmits<{
  (event: "update:schemeId", value: number | undefined): void;
}>();

// 候选加载失败标记：仅控制本模块内的错误提示与重试入口。
const loadFailed = ref(false);
let disposed = false;

// 下拉选项：复用全局质量方案 store 缓存，label 供前端搜索过滤。
const options = computed(() =>
  qualityPlanStore.qualityPlans.map((item) => ({
    value: item.id,
    label: item.name,
  })),
);

// 候选加载中状态，直接映射全局 store 的加载阶段。
const isLoading = computed(() => qualityPlanStore.status === "loading");

/** 选择质检方案；非数字值（如清空）收敛为 undefined，交由页面与必填校验兜底。 */
function handlePlanChange(value: unknown): void {
  emit("update:schemeId", typeof value === "number" ? value : undefined);
}

/** 等待质量方案 store 初始化；失败时在本模块展示提示，支持手动重试。 */
async function loadPlans(): Promise<void> {
  loadFailed.value = false;
  try {
    await qualityPlanStore.initialize();
  } catch {
    // 组件已卸载时不再回写提示状态，避免过期错误。
    if (!disposed) loadFailed.value = true;
  }
}

// Store 获取时已自动懒加载，这里再等待一次以捕获失败状态供提示与重试。
onMounted(() => {
  void loadPlans();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <!-- 容器不再嵌套 a-form：表单项由页面级 a-form 提供校验上下文（layout 与行内错误提示）。 -->
  <div class="quality-plan-section">
    <!-- 质检方案候选加载失败时不阻断表单其他字段，提供重试入口。 -->
    <a-alert
      v-if="loadFailed"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.qualityPlanLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadPlans">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <div class="qps-row">
      <a-form-item
        :label="t('projectManagement.create.fields.qualityPlan')"
        name="qualitySchemeId"
        required
      >
        <a-select
          :value="schemeId"
          size="middle"
          :options="options"
          :loading="isLoading"
          :disabled="disabled"
          show-search
          option-filter-prop="label"
          :placeholder="t('projectManagement.create.placeholders.qualityPlan')"
          @update:value="handlePlanChange"
        />
      </a-form-item>
    </div>
  </div>
</template>

<style scoped>
/* 质检方案表单：单个下拉占两列栅格的第一列（半宽），与上方模块列宽一致。 */
.qps-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

/* 窄屏时下拉退化为单列全宽。 */
@media (width <= 640px) {
  .qps-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
