<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BulbOutlined,
  CloudUploadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  RedoOutlined,
  SaveOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";

import AnnotationCanvas from "./components/AnnotationCanvas.vue";
import AnnotationResultPanel from "./components/AnnotationResultPanel.vue";
import {
  IMAGE_ANNOTATION_SAMPLES,
  createInitialImageAnnotationComments,
  createInitialImageAnnotationResults,
} from "./mock-data";
import type { ImageAnnotationResult, ImageAnnotationTool } from "./types";

const route = useRoute();
const router = useRouter();
const isQualityMode = computed(() => route.name === "image-annotation-quality");
const activeTool = ref<ImageAnnotationTool | null>(
  isQualityMode.value ? "move" : "rectangle",
);
const currentSampleIndex = ref(0);
const results = ref(createInitialImageAnnotationResults());
const comments = createInitialImageAnnotationComments();
const history = ref<ImageAnnotationResult[][]>([]);
const redoHistory = ref<ImageAnnotationResult[][]>([]);
const selectedResultId = ref<string>();
const qualityCommentOpen = ref(false);
const qualityCommentTargetId = ref<string>();
const qualityOpinion = ref("");
const qualityCommentType = ref<"must-fix" | "suggestion">("must-fix");
const rejectModalOpen = ref(false);
const rejectReason = ref("");
const rejectType = ref<"must-fix" | "suggestion">("must-fix");
const isSaved = ref(false);
const isResultPanelOpen = ref(true);
const isLightTheme = ref(true);
const modeLabel = computed(() =>
  isQualityMode.value ? "质检模式" : "标注模式",
);

watch(isQualityMode, (quality) => {
  activeTool.value = quality ? "move" : "rectangle";
});

const currentSample = computed(
  () => IMAGE_ANNOTATION_SAMPLES[currentSampleIndex.value],
);
const canGoPrevious = computed(() => currentSampleIndex.value > 0);
const canGoNext = computed(
  () => currentSampleIndex.value < IMAGE_ANNOTATION_SAMPLES.length - 1,
);
const currentSampleProgressText = computed(
  () => `${currentSampleIndex.value + 1} / ${IMAGE_ANNOTATION_SAMPLES.length}`,
);

/** 记录一次可撤销变更；新编辑发生后，原恢复队列不再有效。 */
function commitResults(nextResults: ImageAnnotationResult[]): void {
  history.value = [...history.value, results.value];
  redoHistory.value = [];
  results.value = nextResults;
  isSaved.value = false;
}

/** 为新增对象分配同标签内递增序号，便于结果面板清晰识别。 */
function handleCreateResult(
  result: Omit<ImageAnnotationResult, "id" | "order">,
): void {
  const sameLabelCount = results.value.filter(
    (item) => item.label === result.label,
  ).length;
  commitResults([
    ...results.value,
    { ...result, id: `result-${Date.now()}`, order: sameLabelCount + 1 },
  ]);
}

/** 翻转指定结果可见状态，并保留其余属性和值不变。 */
function handleVisibilityChange(resultId: string): void {
  commitResults(
    results.value.map((result) =>
      result.id === resultId ? { ...result, visible: !result.visible } : result,
    ),
  );
}

/** 批量切换同一标签分组的对象可见状态，并保留一次撤销记录。 */
function handleGroupVisibilityChange(label: string): void {
  const groupResults = results.value.filter((result) => result.label === label);
  const shouldShow = groupResults.some((result) => !result.visible);
  commitResults(
    results.value.map((result) =>
      result.label === label ? { ...result, visible: shouldShow } : result,
    ),
  );
}

/** 写入标签详情面板的字段变化，并保留一次可撤销快照。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  if (!selectedResultId.value) return;
  commitResults(
    results.value.map((result) =>
      result.id === selectedResultId.value ? { ...result, ...patch } : result,
    ),
  );
}

/** 使用最近快照撤回一次编辑，空历史时不执行任何变化。 */
function handleUndo(): void {
  const previous = history.value.at(-1);
  if (!previous) return;
  redoHistory.value = [...redoHistory.value, results.value];
  history.value = history.value.slice(0, -1);
  results.value = previous;
  isSaved.value = false;
}

/** 恢复最近撤回的编辑，保持撤回与恢复之间的双向历史。 */
function handleRedo(): void {
  const next = redoHistory.value.at(-1);
  if (!next) return;
  history.value = [...history.value, results.value];
  redoHistory.value = redoHistory.value.slice(0, -1);
  results.value = next;
  isSaved.value = false;
}

/** 标记本地原型数据为已保存，正式接入时替换为 API 保存请求。 */
function handleSave(): void {
  isSaved.value = true;
  message.success("标注结果已保存");
}

/** 提交当前样本的原型结果，不在首期改变任务或后端状态。 */
function handleSubmit(): void {
  isSaved.value = true;
  message.success("样本标注已提交");
}

/** 质检模式下标记当前样本为驳回结果。 */
function handleReject(): void {
  rejectModalOpen.value = true;
}

/** 关闭驳回原因弹窗并清理临时输入。 */
function handleRejectClose(): void {
  rejectModalOpen.value = false;
  rejectReason.value = "";
  rejectType.value = "must-fix";
}

/** 确认驳回当前样本并给出操作反馈。 */
function handleRejectConfirm(): void {
  message.warning("样本已驳回");
  handleRejectClose();
}

/** 质检模式下标记当前样本为通过结果。 */
function handlePass(): void {
  message.success("样本已通过");
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
function handleSampleMove(step: number): void {
  const nextIndex = currentSampleIndex.value + step;
  if (nextIndex < 0 || nextIndex >= IMAGE_ANNOTATION_SAMPLES.length) return;
  currentSampleIndex.value = nextIndex;
  selectedResultId.value = undefined;
}

/** 仅切换当前工具，画布根据工具类型决定拖拽或单击的创建策略。 */
function handleToolChange(tool: ImageAnnotationTool): void {
  activeTool.value = activeTool.value === tool ? null : tool;
}

/** 质检模式将移动工具设为默认操作，标注模式仍允许再次点击取消。 */
function handleMoveToolClick(): void {
  if (isQualityMode.value) {
    activeTool.value = "move";
    return;
  }
  handleToolChange("move");
}

/** 点击质检画布中的标注对象后打开质检评论表单。 */
function handleQualityComment(resultId: string): void {
  qualityCommentTargetId.value = resultId;
  qualityCommentOpen.value = true;
}

/** 关闭质检评论弹窗并清理当前临时表单状态。 */
function handleQualityCommentClose(): void {
  qualityCommentOpen.value = false;
  qualityCommentTargetId.value = undefined;
  qualityOpinion.value = "";
  qualityCommentType.value = "must-fix";
}

/** 保存当前质检评论，首期保留前端交互并提示结果。 */
function handleQualityCommentSave(): void {
  message.success("质检评论已保存");
  handleQualityCommentClose();
}

/** 在标注模式与质检模式两条独立工作台路由之间切换。 */
function handleModeChange(): void {
  void router.push({
    name: isQualityMode.value
      ? "image-annotation-workbench"
      : "image-annotation-quality",
  });
}

/** 将工具拖拽数据写入浏览器原生拖放上下文，供画布接收。 */
function handleToolDragStart(
  event: DragEvent,
  tool: ImageAnnotationTool,
): void {
  event.dataTransfer?.setData("application/x-image-tool", tool);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
}
</script>

<template>
  <main
    class="image-annotation-workbench"
    :class="{ 'image-annotation-workbench--light': isLightTheme }"
  >
    <header class="iaw-header">
      <div class="iaw-actions">
        <div class="iaw-status">
          <span
            :class="{ 'iaw-status-dot--saved': isSaved }"
            class="iaw-status-dot"
          />{{ isSaved ? "已保存" : "未保存" }}
        </div>
        <span class="iaw-divider" />
        <button
          type="button"
          draggable="true"
          :disabled="!history.length"
          title="撤回"
          @click="handleUndo"
        >
          <UndoOutlined />撤回
        </button>
        <button
          type="button"
          :disabled="!redoHistory.length"
          title="恢复"
          @click="handleRedo"
        >
          <RedoOutlined />恢复
        </button>
        <template v-if="!isQualityMode">
          <button type="button" @click="handleSave">
            <SaveOutlined />保存
          </button>
          <button class="iaw-submit" type="button" @click="handleSubmit">
            <CloudUploadOutlined />提交
          </button>
        </template>
        <template v-else>
          <button type="button" class="iaw-reject" @click="handleReject">
            <CloseCircleOutlined />驳回
          </button>
          <button type="button" class="iaw-pass" @click="handlePass">
            <CheckCircleOutlined />通过
          </button>
        </template>
      </div>
      <div class="iaw-samples">
        <button
          type="button"
          :disabled="!canGoPrevious"
          @click="handleSampleMove(-1)"
        >
          <ArrowLeftOutlined />上一样本
        </button>
        <span class="iaw-sample-name">{{ currentSample.name }}</span>
        <span class="iaw-sample-progress">{{ currentSampleProgressText }}</span>
        <button
          type="button"
          :disabled="!canGoNext"
          @click="handleSampleMove(1)"
        >
          下一样本<ArrowRightOutlined />
        </button>
      </div>
      <div class="iaw-header-tools">
        <button
          type="button"
          class="iaw-theme-switch"
          :aria-label="isLightTheme ? '切换到夜间主题' : '切换到日间主题'"
          :title="isLightTheme ? '夜间主题' : '日间主题'"
          @click="isLightTheme = !isLightTheme"
        >
          <BulbOutlined />
        </button>
        <button
          type="button"
          class="iaw-mode-switch"
          :aria-label="`切换到${isQualityMode ? '标注模式' : '质检模式'}`"
          @click="handleModeChange"
        >
          <span class="iaw-mode-switch__dot" />{{ modeLabel }}
        </button>
      </div>
    </header>
    <section class="iaw-workspace">
      <aside class="iaw-tools" aria-label="标注工具栏">
        <button
          type="button"
          draggable="true"
          title="移动工具"
          aria-label="移动工具"
          :class="{ 'iaw-tool--active': activeTool === 'move' }"
          @click="handleMoveToolClick"
          @dragstart="handleToolDragStart($event, 'move')"
        >
          <span class="iaw-tool-icon iaw-move-icon" aria-hidden="true" />
        </button>
        <template v-if="!isQualityMode">
          <button
            type="button"
            draggable="true"
            title="矩形工具"
            aria-label="矩形工具"
            :class="{ 'iaw-tool--active': activeTool === 'rectangle' }"
            @click="handleToolChange('rectangle')"
            @dragstart="handleToolDragStart($event, 'rectangle')"
          >
            <span class="iaw-rectangle-icon" aria-hidden="true">
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--tl"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--tr"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--bl"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--br"
              />
            </span>
          </button>
          <button
            type="button"
            draggable="true"
            title="矩形工具（AI辅助）"
            aria-label="矩形工具（AI辅助）"
            :class="{ 'iaw-tool--active': activeTool === 'ai-rectangle' }"
            @click="handleToolChange('ai-rectangle')"
            @dragstart="handleToolDragStart($event, 'ai-rectangle')"
          >
            <span
              class="iaw-rectangle-icon iaw-rectangle-icon--ai"
              aria-hidden="true"
            >
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--tl"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--tr"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--bl"
              />
              <i
                class="iaw-rectangle-icon__node iaw-rectangle-icon__node--br"
              />
              <b>AI</b>
            </span>
          </button>
          <button
            type="button"
            draggable="true"
            title="立体框工具"
            aria-label="立体框工具"
            :class="{ 'iaw-tool--active': activeTool === 'cuboid' }"
            @click="handleToolChange('cuboid')"
            @dragstart="handleToolDragStart($event, 'cuboid')"
          >
            <span class="iaw-tool-icon iaw-cuboid-icon" aria-hidden="true" />
          </button>
          <button
            type="button"
            draggable="true"
            title="多边形工具"
            aria-label="多边形工具"
            :class="{ 'iaw-tool--active': activeTool === 'polygon' }"
            @click="handleToolChange('polygon')"
            @dragstart="handleToolDragStart($event, 'polygon')"
          >
            <span class="iaw-polygon-icon" aria-hidden="true" />
          </button>
          <button
            type="button"
            draggable="true"
            title="线段工具"
            aria-label="线段工具"
            :class="{ 'iaw-tool--active': activeTool === 'line' }"
            @click="handleToolChange('line')"
            @dragstart="handleToolDragStart($event, 'line')"
          >
            <span class="iaw-tool-icon iaw-line-icon" aria-hidden="true" />
          </button>
          <button
            type="button"
            draggable="true"
            title="骨骼点工具"
            aria-label="骨骼点工具"
            :class="{ 'iaw-tool--active': activeTool === 'skeleton-point' }"
            @click="handleToolChange('skeleton-point')"
            @dragstart="handleToolDragStart($event, 'skeleton-point')"
          >
            <span class="iaw-tool-icon iaw-skeleton-icon" aria-hidden="true">
              <i class="iaw-skeleton-icon__node iaw-skeleton-icon__node--one" />
              <i class="iaw-skeleton-icon__node iaw-skeleton-icon__node--two" />
              <i
                class="iaw-skeleton-icon__node iaw-skeleton-icon__node--three"
              />
              <i
                class="iaw-skeleton-icon__node iaw-skeleton-icon__node--four"
              />
            </span>
          </button>
          <button
            type="button"
            draggable="true"
            title="点工具"
            aria-label="点工具"
            :class="{ 'iaw-tool--active': activeTool === 'point' }"
            @click="handleToolChange('point')"
            @dragstart="handleToolDragStart($event, 'point')"
          >
            <span class="iaw-tool-icon iaw-point-icon" aria-hidden="true" />
          </button>
        </template>
      </aside>
      <AnnotationCanvas
        :tool="activeTool"
        :results="results"
        :selected-result-id="selectedResultId"
        :result-panel-open="isResultPanelOpen"
        @create="handleCreateResult"
        @select="selectedResultId = $event"
        @tool-drop="activeTool = $event"
        @group-visibility-change="handleGroupVisibilityChange"
        @update-result="handleResultUpdate"
      />
      <AnnotationResultPanel
        :results="results"
        :comments="comments"
        :is-quality-mode="isQualityMode"
        :selected-result-id="selectedResultId"
        @select="selectedResultId = $event"
        @panel-open-change="isResultPanelOpen = $event"
        @quality-comment="handleQualityComment"
        @visibility-change="handleVisibilityChange"
      />
    </section>
    <a-modal
      :open="qualityCommentOpen"
      title="质检评论"
      :footer="null"
      :wrap-class-name="`iaw-quality-comment-modal${isLightTheme ? ' iaw-quality-comment-modal--light' : ''}`"
      centered
      @cancel="handleQualityCommentClose"
    >
      <a-form layout="vertical" class="iaw-quality-comment-form">
        <a-form-item label="质检意见">
          <a-textarea
            v-model:value="qualityOpinion"
            :rows="4"
            placeholder="请输入质检意见"
          />
        </a-form-item>
        <a-form-item label="意见类型">
          <a-radio-group v-model:value="qualityCommentType">
            <a-radio value="must-fix">必须修改</a-radio>
            <a-radio value="suggestion">建议修改</a-radio>
          </a-radio-group>
        </a-form-item>
        <div class="iaw-quality-comment-footer">
          <button type="button" @click="handleQualityCommentSave">保存</button>
        </div>
      </a-form>
    </a-modal>
    <a-modal
      :open="rejectModalOpen"
      title="驳回原因"
      :footer="null"
      :wrap-class-name="`iaw-quality-comment-modal${isLightTheme ? ' iaw-quality-comment-modal--light' : ''}`"
      centered
      @cancel="handleRejectClose"
    >
      <a-form layout="vertical" class="iaw-quality-comment-form">
        <a-form-item label="驳回原因">
          <a-textarea
            v-model:value="rejectReason"
            :rows="4"
            placeholder="请输入驳回原因"
          />
        </a-form-item>
        <a-form-item label="意见类型">
          <a-radio-group v-model:value="rejectType">
            <a-radio value="must-fix">必须修改</a-radio>
            <a-radio value="suggestion">建议修改</a-radio>
          </a-radio-group>
        </a-form-item>
        <div class="iaw-quality-comment-footer">
          <button type="button" @click="handleRejectConfirm">确认</button>
        </div>
      </a-form>
    </a-modal>
  </main>
</template>

<style scoped lang="less">
.image-annotation-workbench {
  width: 100vw;
  min-width: 1000px;
  height: 100vh;
  overflow: hidden;
  background: #08111f;
  color: #d8e5f4;
  // 全屏页面不经过主布局，需明确基准字号以防组件图标继承 html 的 rem 基线。
  font-size: 14px;
  font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.iaw-header {
  display: grid;
  height: 52px;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 16px;
  border-bottom: 1px solid #20314a;
  background: #0d1829;
}
.iaw-actions,
.iaw-samples,
.iaw-status {
  display: flex;
  align-items: center;
}
.iaw-actions {
  gap: 5px;
}
.iaw-actions button,
.iaw-samples button {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: #a7b8ce;
  cursor: pointer;
  font-size: 12px;
}
.iaw-actions button:hover:not(:disabled),
.iaw-samples button:hover:not(:disabled) {
  border-color: #314662;
  background: #16253a;
  color: #e7f4ff;
}
.iaw-actions button:disabled,
.iaw-samples button:disabled {
  color: #4d6078;
  cursor: not-allowed;
}
.iaw-submit {
  border-color: #00a98d !important;
  background: #007f6e !important;
  color: #e8fffb !important;
}
.iaw-reject {
  border-color: #b74a4a !important;
  background: #762f35 !important;
  color: #fff0f0 !important;
}
.iaw-pass {
  border-color: #00a98d !important;
  background: #007f6e !important;
  color: #e8fffb !important;
}
.iaw-mode-switch {
  display: inline-flex;
  align-items: center;
  justify-self: end;
  gap: 7px;
  padding: 6px 10px;
  border: 1px solid #30445f;
  border-radius: 4px;
  background: #121f32;
  color: #d7e5f4;
  cursor: pointer;
  font-size: 12px;
}
.iaw-mode-switch:hover {
  border-color: #00c7a8;
  color: #45e7ca;
}
.iaw-mode-switch__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #00c9aa;
}
.iaw-header-tools {
  display: inline-flex;
  justify-self: end;
  align-items: center;
  gap: 8px;
}
.iaw-theme-switch {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 1px solid #30445f;
  border-radius: 4px;
  background: #121f32;
  color: #b9c9da;
  cursor: pointer;
  font-size: 16px;
}
.iaw-theme-switch:hover {
  border-color: #00c7a8;
  color: #45e7ca;
}
.iaw-quality-comment-form {
  padding-top: 8px;
}
.iaw-quality-comment-form :deep(.ant-form-item-label > label) {
  color: #b9c9da;
}
.iaw-quality-comment-form :deep(.ant-input),
.iaw-quality-comment-form :deep(.ant-input-textarea textarea) {
  border-color: #344861;
  background: #0d1726;
  color: #dbe7f6;
}
.iaw-quality-comment-form :deep(.ant-radio-wrapper) {
  color: #b9c9da;
}
.iaw-quality-comment-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}
.iaw-quality-comment-footer button {
  min-width: 72px;
  height: 32px;
  padding: 0 16px;
  border: 1px solid #00a98d;
  border-radius: 4px;
  background: #007f6e;
  color: #e8fffb;
  cursor: pointer;
}
.iaw-quality-comment-footer button:hover {
  background: #009b84;
}
:global(.iaw-quality-comment-modal .ant-modal-content) {
  overflow: hidden;
  border: 1px solid #263c58;
  border-radius: 8px;
  background: #111c2c;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
}
:global(.iaw-quality-comment-modal .ant-modal-header) {
  border-bottom: 1px solid #263c58;
  background: #111c2c;
}
:global(.iaw-quality-comment-modal .ant-modal-title) {
  color: #e7effb;
  font-size: 18px;
}
:global(.iaw-quality-comment-modal .ant-modal-close) {
  color: #8297b0;
}
:global(.iaw-quality-comment-modal .ant-modal-close:hover) {
  color: #dbe9f8;
}
:global(.iaw-quality-comment-modal .ant-modal-body) {
  background: #111c2c;
  color: #dbe7f6;
}
:global(.iaw-quality-comment-modal .ant-input) {
  border-color: #344861;
  background: #0d1726;
  color: #dbe7f6;
}
:global(.iaw-quality-comment-modal .ant-input::placeholder) {
  color: #60748e;
}
:global(.iaw-quality-comment-modal .ant-radio-wrapper) {
  color: #b9c9da;
}
:global(.iaw-quality-comment-modal .ant-radio-checked .ant-radio-inner) {
  border-color: #00c9aa;
  background: #00c9aa;
}
:global(.iaw-quality-comment-modal .ant-radio-inner::after) {
  background: #08202a;
}
:global(.iaw-quality-comment-modal--light .ant-modal-content),
:global(.iaw-quality-comment-modal--light .ant-modal-header),
:global(.iaw-quality-comment-modal--light .ant-modal-body) {
  border-color: var(--dm-border);
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
:global(.iaw-quality-comment-modal--light .ant-modal-title) {
  color: var(--dm-text);
}
:global(.iaw-quality-comment-modal--light .ant-modal-close) {
  color: var(--dm-text-3);
}
:global(.iaw-quality-comment-modal--light .ant-input) {
  border-color: var(--dm-border);
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
:global(.iaw-quality-comment-modal--light .ant-form-item-label > label),
:global(.iaw-quality-comment-modal--light .ant-radio-wrapper) {
  color: var(--dm-text-2);
}
:global(.iaw-quality-comment-modal--light .ant-radio-checked .ant-radio-inner) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
:global(.iaw-quality-comment-modal--light .iaw-quality-comment-footer button) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
:global(
  .iaw-quality-comment-modal--light .iaw-quality-comment-footer button:hover
) {
  border-color: var(--dm-primary-hover);
  background: var(--dm-primary-hover);
}
.iaw-divider {
  width: 1px;
  height: 20px;
  margin: 0 5px;
  background: #273a55;
}
.iaw-samples {
  justify-self: center;
  gap: 8px;
}
.iaw-sample-name,
.iaw-sample-progress {
  display: inline-flex;
  height: 30px;
  align-items: center;
  border: 1px solid #30445f;
  border-radius: 3px;
  background: #121f32;
  font-size: 12px;
}
.iaw-sample-name {
  min-width: 88px;
  justify-content: center;
  padding: 0 12px;
  color: #d6e3ef;
  font-weight: 600;
}
.iaw-sample-progress {
  min-width: 58px;
  justify-content: center;
  padding: 0 10px;
  color: #7086a1;
}
.iaw-status {
  gap: 7px;
  color: #9db2ca;
  font-size: 12px;
}
.iaw-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e6a325;
  box-shadow: 0 0 7px rgba(230, 163, 37, 0.7);
}
.iaw-status-dot--saved {
  background: #00c9a8;
  box-shadow: 0 0 7px rgba(0, 201, 168, 0.7);
}
.iaw-workspace {
  position: relative;
  display: flex;
  height: calc(100vh - 52px);
}
.iaw-tools {
  display: flex;
  width: 64px;
  flex: 0 0 64px;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  border-right: 1px solid #20314a;
  background: #101c2d;
}
.iaw-tools button {
  display: flex;
  width: 48px;
  min-height: 54px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #91a5bd;
  cursor: pointer;
}
.iaw-tool-icon {
  position: relative;
  display: block;
  width: 28px;
  height: 28px;
  color: currentColor;
}
.iaw-move-icon {
  width: 20px;
  height: 24px;
  margin: 2px 0;
  background: currentColor;
  clip-path: polygon(
    0 0,
    100% 62%,
    63% 66%,
    84% 100%,
    70% 100%,
    48% 69%,
    25% 96%
  );
}
.iaw-line-icon::before,
.iaw-line-icon::after {
  position: absolute;
  width: 7px;
  height: 7px;
  border: 2px solid currentColor;
  border-radius: 50%;
  background: #101c2d;
  content: "";
}
.iaw-line-icon::before {
  top: 4px;
  left: 2px;
}
.iaw-line-icon::after {
  right: 2px;
  bottom: 4px;
}
.iaw-line-icon {
  background: linear-gradient(
    35deg,
    transparent 45%,
    currentColor 46%,
    currentColor 53%,
    transparent 54%
  );
}
.iaw-point-icon {
  width: 22px;
  height: 22px;
  margin: 3px;
  border: 2px solid currentColor;
  border-radius: 50%;
}
.iaw-point-icon::after {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 7px;
  height: 7px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: currentColor;
  content: "";
}
.iaw-skeleton-icon {
  background:
    linear-gradient(
      30deg,
      transparent 46%,
      currentColor 47%,
      currentColor 53%,
      transparent 54%
    ),
    linear-gradient(
      145deg,
      transparent 46%,
      currentColor 47%,
      currentColor 53%,
      transparent 54%
    ),
    linear-gradient(
      90deg,
      transparent 46%,
      currentColor 47%,
      currentColor 53%,
      transparent 54%
    );
}
.iaw-skeleton-icon__node {
  position: absolute;
  width: 7px;
  height: 7px;
  border: 2px solid currentColor;
  border-radius: 50%;
  background: #101c2d;
}
.iaw-skeleton-icon__node--one {
  top: 2px;
  left: 3px;
}
.iaw-skeleton-icon__node--two {
  top: 2px;
  right: 3px;
}
.iaw-skeleton-icon__node--three {
  bottom: 2px;
  left: 3px;
}
.iaw-skeleton-icon__node--four {
  right: 3px;
  bottom: 2px;
}
.iaw-cuboid-icon {
  width: 22px;
  height: 19px;
  margin: 5px 3px 4px;
  border: 2px solid currentColor;
  transform: skewY(-20deg);
}
.iaw-cuboid-icon::before {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 22px;
  height: 19px;
  border: 2px solid currentColor;
  content: "";
}
.iaw-cuboid-icon::after {
  position: absolute;
  top: -2px;
  left: -2px;
  width: 26px;
  height: 23px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  content: "";
}
.iaw-rectangle-icon {
  position: relative;
  display: block;
  width: 24px;
  height: 20px;
  margin: 4px 2px;
  border: 2px solid currentColor;
  color: #d7e4f2;
}
.iaw-rectangle-icon__node {
  position: absolute;
  width: 5px;
  height: 5px;
  border: 1px solid currentColor;
  border-radius: 1px;
  background: #101c2d;
}
.iaw-rectangle-icon__node--tl {
  top: -5px;
  left: -5px;
}
.iaw-rectangle-icon__node--tr {
  top: -5px;
  right: -5px;
}
.iaw-rectangle-icon__node--bl {
  bottom: -5px;
  left: -5px;
}
.iaw-rectangle-icon__node--br {
  right: -5px;
  bottom: -5px;
}
.iaw-rectangle-icon--ai b {
  position: absolute;
  right: -11px;
  bottom: -11px;
  padding: 0 1px;
  background: #101c2d;
  color: #00d5b3;
  font-size: 10px;
  font-style: normal;
  font-weight: 700;
  line-height: 12px;
}
.iaw-polygon-icon {
  position: relative;
  display: block;
  width: 26px;
  height: 26px;
  margin: 1px;
  background: currentColor;
  clip-path: polygon(50% 2%, 95% 34%, 78% 91%, 22% 91%, 5% 34%);
}
.iaw-polygon-icon::before {
  position: absolute;
  inset: 3px;
  background: #101c2d;
  clip-path: polygon(50% 2%, 95% 34%, 78% 91%, 22% 91%, 5% 34%);
  content: "";
}
.iaw-tools .iaw-tool--active {
  border-color: #00c7a8;
  background: #073d3a;
  color: #1de2c0;
  box-shadow: inset 0 0 18px rgba(0, 207, 173, 0.08);
}
.iaw-tools .iaw-tool--active .iaw-polygon-icon::before {
  background: #073d3a;
}
.iaw-tools .iaw-tool--active .iaw-rectangle-icon__node,
.iaw-tools .iaw-tool--active .iaw-rectangle-icon--ai b,
.iaw-tools .iaw-tool--active .iaw-skeleton-icon__node,
.iaw-tools .iaw-tool--active .iaw-line-icon::before,
.iaw-tools .iaw-tool--active .iaw-line-icon::after {
  background: #073d3a;
}
.image-annotation-workbench--light {
  background: var(--dm-bg-layout);
  color: var(--dm-text);
}
.image-annotation-workbench--light .iaw-header {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
}
.image-annotation-workbench--light .iaw-actions button,
.image-annotation-workbench--light .iaw-samples button {
  color: var(--dm-text-2);
}
.image-annotation-workbench--light .iaw-actions button:hover:not(:disabled),
.image-annotation-workbench--light .iaw-samples button:hover:not(:disabled) {
  border-color: var(--dm-primary-border);
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light .iaw-submit,
.image-annotation-workbench--light .iaw-pass {
  border-color: var(--dm-primary) !important;
  background: var(--dm-primary) !important;
  color: var(--dm-text-bg) !important;
}
.image-annotation-workbench--light .iaw-submit:hover,
.image-annotation-workbench--light .iaw-pass:hover {
  border-color: var(--dm-primary-hover) !important;
  background: var(--dm-primary-hover) !important;
}
.image-annotation-workbench--light .iaw-divider {
  background: var(--dm-border-2);
}
.image-annotation-workbench--light .iaw-sample-name,
.image-annotation-workbench--light .iaw-sample-progress,
.image-annotation-workbench--light .iaw-mode-switch,
.image-annotation-workbench--light .iaw-theme-switch {
  border-color: var(--dm-border) !important;
  background: var(--dm-bg-container) !important;
  color: var(--dm-text-2) !important;
}
.image-annotation-workbench--light .iaw-mode-switch:hover,
.image-annotation-workbench--light .iaw-theme-switch:hover {
  border-color: var(--dm-primary) !important;
  color: var(--dm-primary) !important;
}
.image-annotation-workbench--light .iaw-mode-switch__dot,
.image-annotation-workbench--light .iaw-status-dot--saved {
  background: var(--dm-primary);
  box-shadow: 0 0 7px rgb(22 119 255 / 36%);
}
.image-annotation-workbench--light .iaw-status,
.image-annotation-workbench--light .iaw-sample-progress {
  color: var(--dm-text-3);
}
.image-annotation-workbench--light .iaw-tools {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
}
.image-annotation-workbench--light .iaw-tools .iaw-tool--active {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
}
.image-annotation-workbench--light .iaw-tools .iaw-tool--active,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-polygon-icon::before,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-rectangle-icon__node,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-rectangle-icon--ai
  b,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-skeleton-icon__node,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-line-icon::before,
.image-annotation-workbench--light
  .iaw-tools
  .iaw-tool--active
  .iaw-line-icon::after {
  background: var(--dm-primary-bg);
}
.image-annotation-workbench--light :deep(.annotation-canvas) {
  background: var(--dm-bg-layout);
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.ac-toolbar) {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
}
.image-annotation-workbench--light :deep(.ac-stage) {
  background: var(--dm-bg-layout);
}
.image-annotation-workbench--light :deep(.ac-label-select .ant-select-selector),
.image-annotation-workbench--light :deep(.ac-zoom-controls button) {
  border-color: var(--dm-border) !important;
  background: var(--dm-bg-container) !important;
  color: var(--dm-text-2) !important;
}
.image-annotation-workbench--light :deep(.ac-hint) {
  border-color: var(--dm-border);
  background: rgb(255 255 255 / 92%);
  color: var(--dm-text-3);
}
.image-annotation-workbench--light :deep(.ac-result--rectangle) {
  border-color: var(--dm-primary);
  background: rgb(22 119 255 / 8%);
}
.image-annotation-workbench--light :deep(.ac-result span) {
  background: var(--dm-primary);
  color: var(--dm-text-bg);
}
.image-annotation-workbench--light :deep(.ac-result--selected) {
  box-shadow: 0 0 0 2px rgb(22 119 255 / 22%);
}
.image-annotation-workbench--light
  :deep(.ac-result--selected.ac-result--rectangle) {
  border-color: var(--dm-primary-active);
}
.image-annotation-workbench--light :deep(.annotation-result-panel) {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.arp-content),
.image-annotation-workbench--light :deep(.arp-global-group) {
  background: var(--dm-bg-container);
}
.image-annotation-workbench--light :deep(.arp-tabs) {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-layout);
}
.image-annotation-workbench--light :deep(.arp-tabs .arp-tab--active) {
  background: var(--dm-bg-container);
  color: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.arp-header),
.image-annotation-workbench--light :deep(.arp-list),
.image-annotation-workbench--light :deep(.arp-comments-list),
.image-annotation-workbench--light :deep(.arp-global-group) {
  border-color: var(--dm-border-2);
}
.image-annotation-workbench--light :deep(.arp-header strong),
.image-annotation-workbench--light :deep(.arp-group h3),
.image-annotation-workbench--light :deep(.arp-comment-label) {
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.arp-search),
.image-annotation-workbench--light :deep(.arp-filter-button),
.image-annotation-workbench--light :deep(.arp-result) {
  border-color: var(--dm-border);
  background: var(--dm-bg-container);
  color: var(--dm-text-2);
}
.image-annotation-workbench--light :deep(.arp-search input) {
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.arp-group-dot) {
  background: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.arp-result--selected) {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light :deep(.arp-result-index) {
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light :deep(.arp-result-source--manual) {
  color: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.arp-global-header) {
  background: transparent;
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.annotation-detail-panel) {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.adp-header) {
  border-color: var(--dm-border-2);
}
.image-annotation-workbench--light :deep(.adp-footer) {
  border-color: var(--dm-border-2);
  background: var(--dm-bg-container);
}
.image-annotation-workbench--light :deep(.adp-field),
.image-annotation-workbench--light :deep(.adp-fieldset),
.image-annotation-workbench--light :deep(.adp-option) {
  color: var(--dm-text-2);
}
.image-annotation-workbench--light :deep(.adp-field .ant-input),
.image-annotation-workbench--light :deep(.adp-field .ant-select-selector) {
  border-color: var(--dm-border) !important;
  background: var(--dm-bg-container) !important;
  color: var(--dm-text) !important;
}
.image-annotation-workbench--light :deep(.adp-quality-comment-button) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.adp-quality-comment-button:hover) {
  border-color: var(--dm-primary-hover);
  background: var(--dm-primary-hover);
}
</style>
