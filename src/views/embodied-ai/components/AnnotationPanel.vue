<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  DeleteOutlined,
  SaveOutlined,
  StopOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons-vue";
import type { ClipAnnotation, TargetAnnotation } from "../domain/model";
import type { AnnotationConfig } from "../annotationConfig";
import TargetEditor from "./TargetEditor.vue";
const props = defineProps<{
  clip?: ClipAnnotation;
  index: number;
  total: number;
  frameCount: number;
  config: AnnotationConfig;
  targetId: string;
  mediaReady: boolean;
}>();
const emit = defineEmits<{
  change: [patch: Partial<ClipAnnotation>];
  range: [id: string, start: number, end: number];
  previous: [];
  next: [];
  save: [];
  delete: [];
  begin: [];
  end: [];
  invalid: [value: boolean];
  keyframe: [];
  none: [];
  addTarget: [];
  selectTarget: [id: string];
  deleteTarget: [id: string, boxOnly?: boolean];
}>();
const { t } = useI18n();
const start = ref<number | null>(null),
  end = ref<number | null>(null);
// 仅用于渲染无片段时的禁用目标字段，从不写入领域或持久化状态。
const emptyTarget: TargetAnnotation = {
  id: "empty-view",
  classValue: "",
  name: "",
  bbox: null,
};
const activeTarget = computed(
  () =>
    props.clip?.targets.find((target) => target.id === props.targetId) ??
    props.clip?.targets[0],
);
const visibleTargets = computed(() => [activeTarget.value ?? emptyTarget]);
const targetStatus = computed(() =>
  t(
    props.clip?.targetMode === "none"
      ? "embodiedWorkspace.noTarget"
      : activeTarget.value?.bbox
        ? "embodiedWorkspace.targetReady"
        : "embodiedWorkspace.missingBox",
  ),
);
const invalidRange = ref(false);
const invalidAction = computed(
  () =>
    !!props.clip &&
    !props.config.actionNames.some(
      (option) => option.value === props.clip!.actionValue,
    ),
);
/** 选择或实际边界变动才同步输入，不在每次文本输入时覆盖未提交字段。 */
watch(
  () => [props.clip?.id, props.clip?.startFrame, props.clip?.endFrameExclusive],
  () => {
    start.value = props.clip?.startFrame ?? null;
    end.value = props.clip ? props.clip.endFrameExclusive - 1 : null;
    invalidRange.value = false;
    emit("invalid", false);
  },
  { immediate: true },
);
/** 界面终点为最后包含帧；非法输入保留并阻止离开，不伪装已经保存。 */
function handleRange(): void {
  if (!props.clip) return;
  invalidRange.value =
    start.value === null ||
    end.value === null ||
    !Number.isSafeInteger(start.value) ||
    !Number.isSafeInteger(end.value) ||
    start.value < 0 ||
    end.value < start.value ||
    end.value >= props.frameCount;
  emit("invalid", invalidRange.value);
  if (!invalidRange.value && props.clip)
    emit("range", props.clip.id, start.value!, end.value! + 1);
}
/** 动作字段的确认版本由父级统一撤销。 */
function handleAction(value: string): void {
  emit("change", { actionValue: value });
}
/** 推理作为草稿编辑，不在输入时确认片段。 */
function handleReasoning(value: string): void {
  emit("change", { reasoning: value });
}
/** 只替换指定目标，类别相同的其他目标保持独立。 */
function handleTarget(target: TargetAnnotation): void {
  if (props.clip)
    emit("change", {
      targets: props.clip.targets.map((item) =>
        item.id === target.id ? target : item,
      ),
    });
}
/** 模板仅写草稿，用户仍需补充真实描述。 */
function handleTemplate(): void {
  handleReasoning(t("embodiedWorkspace.reasoningTemplate"));
}
</script>
<template>
  <aside
    class="embodied-annotation-panel"
    :aria-label="t('embodiedWorkspace.annotation')"
  >
    <header class="eap-header">
      <strong class="font-md">{{ t("embodiedWorkspace.annotation") }}</strong>
      <div class="eap-navigation">
        <a-button
          size="small"
          :disabled="index <= 0"
          @click="emit('previous')"
          >{{ t("embodiedWorkspace.previousAction") }}</a-button
        ><a-button
          size="small"
          :disabled="index < 0 || index >= total - 1"
          @click="emit('next')"
          >{{ t("embodiedWorkspace.nextAction") }}</a-button
        ><span class="eap-counter">{{ index + 1 }}/{{ total }}</span>
      </div>
    </header>
    <div class="eap-scroll" @focusin="emit('begin')" @focusout="emit('end')">
      <a-form layout="vertical" :disabled="!clip">
        <section class="eap-section">
          <div class="eap-section-title">
            <strong class="font-base">{{
              t("embodiedWorkspace.actionLabel")
            }}</strong>
            <a-tooltip :title="t('embodiedWorkspace.setKeyframe')">
              <a-button
                type="text"
                size="small"
                class="eap-keyframe-tool"
                :disabled="!clip || !mediaReady"
                :aria-label="t('embodiedWorkspace.setKeyframe')"
                @click="emit('keyframe')"
                ><ClockCircleOutlined /><span v-if="clip?.keyframe"
                  >{{ clip.keyframe.index }}f</span
                ></a-button
              >
            </a-tooltip>
          </div>
          <div class="eap-times">
            <a-form-item
              :label="t('embodiedWorkspace.actionName')"
              required
              :validate-status="invalidAction ? 'error' : ''"
              :help="
                invalidAction ? t('embodiedWorkspace.invalidEnum') : undefined
              "
              ><a-select
                :value="clip?.actionValue"
                :options="config.actionNames"
                :aria-label="t('embodiedWorkspace.actionName')"
                @update:value="handleAction"
            /></a-form-item>
            <div class="eap-frame-inputs">
              <a-form-item
                :label="t('embodiedWorkspace.startFrame')"
                required
                :validate-status="invalidRange ? 'error' : ''"
                ><a-input-number
                  v-model:value="start"
                  :disabled="!clip || !mediaReady"
                  :aria-label="t('embodiedWorkspace.startFrame')"
                  @blur="handleRange"
                  @press-enter="handleRange" /></a-form-item
              ><a-form-item
                :label="t('embodiedWorkspace.endFrame')"
                required
                :validate-status="invalidRange ? 'error' : ''"
                ><a-input-number
                  v-model:value="end"
                  :disabled="!clip || !mediaReady"
                  :aria-label="t('embodiedWorkspace.endFrame')"
                  @blur="handleRange"
                  @press-enter="handleRange"
              /></a-form-item>
            </div>
          </div>
          <a-alert
            v-if="invalidRange"
            type="error"
            :message="t('embodiedWorkspace.invalidFrameRange')"
          />
        </section>
        <section class="eap-section">
          <div class="eap-section-title">
            <strong class="font-base">{{
              t("embodiedWorkspace.target")
            }}</strong>
            <div class="eap-target-heading-tools">
              <a-tooltip :title="t('embodiedWorkspace.noTarget')"
                ><a-button
                  type="text"
                  size="small"
                  :disabled="!clip"
                  :aria-label="t('embodiedWorkspace.noTarget')"
                  :aria-pressed="clip?.targetMode === 'none'"
                  @click="emit('none')"
                  ><StopOutlined /></a-button></a-tooltip
              ><span
                class="eap-target-status"
                :class="{ 'eap-target-status--empty': !activeTarget?.bbox }"
                >{{ targetStatus }}</span
              >
            </div>
          </div>
          <div v-if="clip && clip.targets.length > 1" class="eap-target-tabs">
            <a-button
              v-for="target in clip.targets"
              :key="target.id"
              size="small"
              :type="activeTarget?.id === target.id ? 'primary' : 'default'"
              @click="emit('selectTarget', target.id)"
              >{{
                target.name || t("embodiedWorkspace.unnamedTarget")
              }}</a-button
            >
          </div>
          <TargetEditor
            v-for="target in visibleTargets"
            :key="target.id"
            :target="target"
            :disabled="!activeTarget"
            :add-disabled="!clip"
            :options="config.targetClasses"
            :selected="targetId === target.id"
            @select="emit('selectTarget', target.id)"
            @change="handleTarget"
            @add="emit('addTarget')"
            @remove="emit('deleteTarget', target.id)"
            @delete-box="emit('deleteTarget', target.id, true)"
          />
        </section>
        <section class="eap-section">
          <div class="eap-section-title">
            <strong class="font-base">{{
              t("embodiedWorkspace.reasoning")
            }}</strong
            ><a-button
              type="link"
              size="small"
              :disabled="!clip"
              @click="handleTemplate"
              >{{ t("embodiedWorkspace.template") }}</a-button
            >
          </div>
          <a-form-item
            :validate-status="!clip || clip.reasoning.trim() ? '' : 'error'"
            ><a-textarea
              :value="clip?.reasoning"
              :rows="3"
              class="eap-reasoning"
              :aria-label="t('embodiedWorkspace.reasoning')"
              :placeholder="t('embodiedWorkspace.reasoningPlaceholder')"
              @update:value="handleReasoning"
          /></a-form-item>
        </section>
      </a-form>
    </div>
    <footer class="eap-footer">
      <a-popconfirm
        :title="t('embodiedWorkspace.deleteConfirm')"
        @confirm="emit('delete')"
        ><a-button danger type="text" :disabled="!clip"
          ><DeleteOutlined />{{ t("embodiedWorkspace.delete") }}</a-button
        ></a-popconfirm
      ><a-button
        class="eap-save"
        type="primary"
        :disabled="!clip || !mediaReady || invalidRange"
        @click="emit('save')"
        ><SaveOutlined />{{ t("embodiedWorkspace.saveClip") }}</a-button
      >
    </footer>
  </aside>
</template>
<style scoped>
.embodied-annotation-panel {
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
  border-radius: 8px;
  overflow: hidden;
}
.eap-header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  height: 48px;
  min-height: 48px;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid var(--dm-border-2);
}
.eap-header span {
  color: var(--dm-text-3);
}
.eap-navigation {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  align-items: center;
}
.eap-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 0 16px;
}
.eap-section {
  padding: 16px 0;
  border-bottom: 1px solid var(--dm-border-2);
}
.eap-section > strong,
.eap-section-title {
  display: flex;
  justify-content: space-between;
  margin-bottom: 12px;
}
.eap-times {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.eap-target-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.eap-section :deep(.ant-form-item) {
  margin-bottom: 0;
}
.eap-section :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.eap-section strong {
  font-weight: 600;
}

.eap-target-tabs {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  margin-bottom: 8px;
}
.eap-target-tabs .ant-btn {
  flex: none;
}
.eap-target-heading-tools {
  display: flex;
  gap: 6px;
  align-items: center;
}
.eap-target-status--empty {
  color: var(--dm-text-3) !important;
}
.eap-keyframe-tool {
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.eap-target-status {
  color: var(--dm-success);
}
.eap-section-title {
  align-items: center;
}
.eap-counter {
  background: var(--dm-bg-layout);
  border-radius: 11px;
  padding: 3px 8px;
  white-space: nowrap;
}
.eap-reasoning {
  height: 72px;
  min-height: 72px;
  resize: none;
}
.eap-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  height: 60px;
  min-height: 60px;
  padding: 8px 14px;
  box-shadow: 0 -4px 12px rgba(35, 55, 80, 0.05);
}
.eap-save:not(:disabled) {
  background: #1677ff;
  border-color: #1677ff;
  color: #fff;
}
.eap-save:not(:disabled):hover {
  background: #4096ff;
  border-color: #4096ff;
}
.eap-save:not(:disabled):active {
  background: #0958d9;
  border-color: #0958d9;
}
.eap-section > strong {
  justify-content: flex-start;
  gap: 4px;
}
.eap-section:last-child {
  border-bottom: 0;
}
</style>
<style scoped>
.eap-frame-inputs {
  display: contents;
}
.eap-frame-inputs :deep(.ant-input-number) {
  width: 100%;
}
.eap-times :deep(.ant-form-item) {
  min-width: 0;
}
.eap-times :deep(.ant-select),
.eap-times :deep(.ant-input-number) {
  width: 100%;
}
.eap-keyframe {
  margin-left: 8px;
  color: var(--dm-text-3);
}
</style>
