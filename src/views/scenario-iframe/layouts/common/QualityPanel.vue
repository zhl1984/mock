<template>
  <section class="scenario-quality-panel">
    <main class="sqp-panel">
      <header class="sqp-header">
        <h1 class="sqp-title font-md font-bold">
          {{ $t("scenarioIframeLayout.qualityComment") }}
        </h1>
        <a-button
          type="text"
          class="sqp-icon-button"
          :title="$t('scenarioIframeLayout.close')"
          :aria-label="$t('scenarioIframeLayout.close')"
          @click="handleClose"
        >
          <CloseOutlined />
        </a-button>
      </header>

      <div class="sqp-content">
        <ScenarioQcForm
          v-model:form="form"
          :target="target"
          :view-only="viewOnly"
          :validation-requested="validationRequested"
        />
      </div>
    </main>

    <aside class="sqp-rail">
      <a-button
        type="text"
        class="sqp-rail-button"
        :title="$t('scenarioIframeLayout.annotationObjects')"
        :aria-label="$t('scenarioIframeLayout.annotationObjects')"
        @click="handleLabelOpen"
      >
        <ScenarioRailIcon type="objects" />
      </a-button>
      <a-button
        type="text"
        class="sqp-rail-button sqp-rail-button--active"
        :title="$t('scenarioIframeLayout.qualityComment')"
        :aria-label="$t('scenarioIframeLayout.qualityComment')"
      >
        <ScenarioRailIcon type="quality" />
      </a-button>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { CloseOutlined } from "@ant-design/icons-vue";

import { QUALITY_COMMENT_MAX_LENGTH } from "@/quality-comment/validation";

import { SCENARIO_TEMPLATE_COMPONENTS } from "../../templates";
import ScenarioRailIcon from "./ScenarioRailIcon.vue";
import {
  validateQualityForm,
  type QualityFormData,
} from "../../templates/qualityComment";
import type { ScenarioLayoutMessageProps } from "../../type";
import { readQualityTarget } from "./qualityContext";

const props = defineProps<Partial<ScenarioLayoutMessageProps>>();

const emit = defineEmits<{
  (event: "close"): void;
  /** 切回标注对象面板，不销毁当前质检表单草稿。 */
  (event: "label-open"): void;
}>();

const ScenarioQcForm = SCENARIO_TEMPLATE_COMPONENTS.qc;
const route = useRoute();
const { t } = useI18n();

/** 查看模式只读展示，不注册 quality-submit 收集。 */
const viewOnly = computed(() => route.query.mode === "view");
/** 未指定目标时以当前样本 ID 生成样本级目标；非法对象目标保持为空。 */
const itemId = computed(() =>
  typeof route.params.itemId === "string" ? route.params.itemId : "",
);
const target = computed(() =>
  readQualityTarget(route.query.qualityTarget, itemId.value),
);

const form = ref<QualityFormData>({ content: "", severity: "MUST_FIX" });
const validationRequested = ref(false);

// 仅目标或模式变化时重置草稿；主题、语言切换不能清空用户输入。
watch(
  [viewOnly, () => route.query.qualityTarget, itemId],
  () => {
    form.value = { content: "", severity: "MUST_FIX" };
    validationRequested.value = false;
  },
  { immediate: true },
);

// 仅查看模式跳过收集；其余场景均通过外壳收集质检内容。
watch(
  [viewOnly, () => props.registerCollector],
  ([readonly, registerCollector], _previous, onCleanup) => {
    if (readonly || !registerCollector) return;
    const unregister = registerCollector("quality-submit", () => {
      validationRequested.value = true;
      // 缺少目标时不得降级成样本评论。
      if (!target.value) {
        return {
          status: false,
          message: t("scenarioQuality.targetUnavailable"),
          data: undefined,
        };
      }
      const errorKey = validateQualityForm(form.value);
      if (errorKey) {
        return {
          status: false,
          message: t(errorKey, { max: QUALITY_COMMENT_MAX_LENGTH }),
          data: undefined,
        };
      }
      return {
        status: true,
        message: "",
        data: {
          content: form.value.content.trim(),
          severity: form.value.severity,
          target: target.value,
        },
      };
    });
    onCleanup(unregister);
  },
  { immediate: true },
);

/** 请求宿主关闭当前质检 iframe。 */
function handleClose() {
  emit("close");
}

/** 切回标注对象面板；该入口不是全屏操作。 */
function handleLabelOpen() {
  emit("label-open");
}
</script>

<style scoped lang="less">
.scenario-quality-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 48px;
  width: 100%;
  height: 100%;
  min-width: 358px;
  overflow: hidden;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
  border-radius: 12px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 6%);
}

.sqp-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}

.sqp-header {
  display: flex;
  flex: 0 0 72px;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-2);
}

.sqp-title {
  margin: 0;
  color: var(--dm-text);
}

.sqp-icon-button,
.sqp-rail-button {
  color: var(--dm-text-2);
}

.sqp-icon-button {
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: 0.2rem;
  line-height: 1;
}

.sqp-content {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.sqp-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-top: 20px;
  background: var(--dm-bg-layout);
}

.sqp-rail-button {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  padding: 0;
  font-size: 0.22rem;
}

.sqp-rail-button svg {
  display: block;
  width: 22px;
  height: 22px;
}

.sqp-rail-button--active {
  color: var(--dm-primary);
}
</style>
