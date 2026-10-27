<template>
  <section class="road-property-panel flex-column font-base">
    <header class="rpp-header flex-between gap-8">
      <strong class="rpp-title font-md" :title="panel.title">{{
        panel.title
      }}</strong>
      <button
        v-if="panel.showClose"
        type="button"
        class="rpp-close flex-center font-lg"
        :aria-label="$t('scenarioRoad.closeProperties')"
        @click="handleClose"
      >
        <CloseCircleOutlined />
      </button>
    </header>
    <div class="rpp-body pd-x-16 pd-b-16">
      <div class="rpp-meta rpp-card m-t-16">
        <div
          v-for="row in metadata"
          :key="row.key"
          class="rpp-meta-row font-sm"
        >
          <span>{{ $t(row.label) }}</span>
          <strong :title="row.value">{{ row.value }}</strong>
        </div>
      </div>
      <div v-if="panel.canQualityComment" class="rpp-card m-t-12 pd-12">
        <a-button
          class="rpp-quality"
          size="small"
          @click="handleQualityComment"
        >
          {{ $t("scenarioRoad.qualityComment") }}
        </a-button>
      </div>
      <div class="rpp-card rpp-attributes flex-column m-t-12 pd-12">
        <div class="rpp-section-title font-bold m-b-10">
          {{ $t("scenarioRoad.attributes") }}
        </div>
        <div v-if="schema.length" class="rpp-fields">
          <ScenarioPropertyForm
            :schema="schema"
            :values="values"
            :disabled="disabled"
            :theme="theme"
            @change="handleValuesChange"
          />
        </div>
        <div v-else class="rpp-empty">
          {{ $t("scenarioRoad.noAttributes") }}
        </div>
        <div v-if="panel.showTrackId" class="rpp-track">
          <label for="road-property-track-id" class="rpp-track-label">{{
            $t("scenarioRoad.trackId")
          }}</label>
          <div class="rpp-track-controls gap-8">
            <a-input
              id="road-property-track-id"
              v-model:value="trackIdInput"
              :disabled="disabled"
              @blur="handleTrackChange"
              @press-enter="handleTrackChange"
            />
            <a-button
              class="rpp-copy"
              :title="$t('scenarioRoad.copyTrackId')"
              :aria-label="$t('scenarioRoad.copyTrackId')"
              @click="handleCopy"
              ><CopyOutlined
            /></a-button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button as AButton, Input as AInput } from "ant-design-vue";
import { CloseCircleOutlined, CopyOutlined } from "@ant-design/icons-vue";
import ScenarioPropertyForm from "../../templates/PropertyForm.vue";
import type { DynamicFormField, DynamicFormTheme } from "@/dynamic-form/types";
import type { RoadPropertyPanel } from "./types";

const props = defineProps<{
  panel: RoadPropertyPanel;
  schema: DynamicFormField[];
  values: Record<string, unknown> | null;
  disabled: boolean;
  theme: DynamicFormTheme;
}>();
const emit = defineEmits<{
  (event: "change", values: Record<string, unknown>): void;
  (event: "close"): void;
  (event: "track-id-change", value: string): void;
  (event: "copy-track-id"): void;
  (event: "quality-comment"): void;
}>();

// 仅维护输入中的草稿，确认值和撤销回显始终来自宿主。
const trackIdInput = ref("");
let lastSentTrackId = "";
// 仅追踪 ID 变化时重置输入，其他元信息回填不会打断尚未失焦的编辑。
watch(
  () => props.panel.trackId,
  (trackId) => {
    trackIdInput.value = trackId;
    lastSentTrackId = trackId;
  },
  { immediate: true },
);

// 元信息只使用宿主提供的原展示值；缺失仅占位，不编造人员和时间。
const metadata = computed(() => [
  {
    key: "source",
    label: "scenarioRoad.source",
    value: props.panel.source || "-",
  },
  {
    key: "annotator",
    label: "scenarioRoad.annotator",
    value: props.panel.annotator || "-",
  },
  {
    key: "createdAt",
    label: "scenarioRoad.createdAt",
    value: props.panel.createdAt || "-",
  },
]);

/** 字段补丁继续由宿主旧命令执行，面板不持有第二份业务属性。 */
function handleValuesChange(values: Record<string, unknown>) {
  if (!props.disabled) emit("change", values);
}

/** 失焦或回车时提交追踪 ID；空字符串保留原清空语义，不重复创建命令。 */
function handleTrackChange() {
  if (
    props.disabled ||
    !props.panel.showTrackId ||
    trackIdInput.value === lastSentTrackId
  )
    return;
  lastSentTrackId = trackIdInput.value;
  emit("track-id-change", trackIdInput.value);
}

/** 复制前提交已输入值；复制及反馈由宿主沿用原实现，避免 iframe 剪贴板权限差异。 */
function handleCopy() {
  handleTrackChange();
  emit("copy-track-id");
}

/** 关闭交给宿主执行原行为；只读也可关闭，不能仅隐藏 iframe 内部内容。 */
function handleClose() {
  handleTrackChange();
  emit("close");
}

/** 质检入口独立于属性编辑权限，仍打开宿主已有对象评论窗口。 */
function handleQualityComment() {
  if (props.panel.canQualityComment) emit("quality-comment");
}
</script>

<style scoped lang="less">
.road-property-panel {
  height: 100%;
  min-height: 0;
  color: var(--dm-text);
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  overflow: hidden;
}
.rpp-header {
  flex: none;
  padding: 16px 16px 10px;
  border-bottom: 1px solid var(--dm-border);
}
.rpp-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 24px;
}
.rpp-close {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text-2);
  cursor: pointer;
}
.rpp-close:hover {
  color: var(--dm-text);
}
.rpp-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.rpp-card {
  flex-shrink: 0;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
}
.rpp-attributes {
  /* 字段卡片按内容撑开，全部滚动交给浮窗正文，追踪 ID 随内容排列。 */
  flex: none;
  min-height: 180px;
}
.rpp-section-title,
.rpp-track {
  flex: none;
}
.rpp-meta {
  padding: 10px 12px;
}
.rpp-meta-row {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  min-height: 24px;
  color: var(--dm-text-3);
}
.rpp-meta-row strong {
  min-width: 0;
  text-align: right;
  color: var(--dm-text);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rpp-fields {
  min-height: 60px;
  overflow: visible;
}
.rpp-fields :deep(.scenario-property-form) {
  height: auto;
  overflow: visible;
  padding: 0;
}
.rpp-empty,
.rpp-track-label {
  color: var(--dm-text-2);
}
.rpp-track {
  margin-top: 14px;
}
.rpp-track-label {
  display: block;
  margin-bottom: 6px;
  line-height: 24px;
}
.rpp-track-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32px;
}
.rpp-copy {
  width: 32px;
  padding: 0;
}
.rpp-track-controls :deep(.ant-input),
.rpp-copy {
  color: var(--dm-text);
  background: var(--road-input-bg, var(--dm-bg-container));
  border-color: var(--dm-border);
}
.rpp-quality {
  color: var(--dm-text-inverse, #fff);
  background: var(--road-quality-color, #d96b2b);
  border-color: var(--road-quality-color, #d96b2b);
}
</style>
