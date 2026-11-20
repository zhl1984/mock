<script setup lang="ts">
import "@/styles/components/designer-modal.less";
import { CloseCircleOutlined } from "@ant-design/icons-vue";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { ConfigProvider, Modal, message } from "ant-design-vue";
import AnnotationWorkbenchHeader from "@/views/image-annotation-workbench/components/AnnotationWorkbenchHeader.vue";
import AnnotationCanvas from "@/views/image-annotation-workbench/components/AnnotationCanvas.vue";
import type {
  ImageAnnotationGeometry,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "@/views/image-annotation-workbench/types";
import type { AnnotationTaskSample } from "@/views/annotation-task/types";
import { formatWorkbenchElapsedTime } from "@/views/image-annotation-workbench/time";
import { MEDICAL_PROJECT_CODE } from "@/api/project-design-seed";
import {
  getMedicalSamples,
  MEDICAL_SLICE_COUNT,
} from "@/api/medical-annotation-mock";
import { useMedicalSlices } from "./useMedicalSlices";
import { useMedicalAnnotations } from "./useMedicalAnnotations";
import MedicalSliceScrollbar from "./components/MedicalSliceScrollbar.vue";
import AnnotationResultPanel from "@/views/image-annotation-workbench/components/AnnotationResultPanel.vue";
import MedicalMeasurementTools from "./components/MedicalMeasurementTools.vue";
import MedicalMeasurementLayer from "./components/MedicalMeasurementLayer.vue";
import type { MedicalMeasurement, MedicalMeasurementTool } from "./types";

import { useWorkbenchLayout } from "@/views/image-annotation-workbench/useWorkbenchLayout";
import { validateAnnotationObjectNames } from "@/views/image-annotation-workbench/validation";

import AnnotationWorkbenchSettings from "@/views/image-annotation-workbench/components/AnnotationWorkbenchSettings.vue";
import { createAnnotationDisplaySettings } from "@/views/image-annotation-workbench/displaySettings";
import { useMedicalReview } from "./useMedicalReview";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const workbenchTheme = {
  token: { fontFamily: "Avenir, Helvetica, Arial, sans-serif" },
};
const isLightTheme = ref(false);
const helpOpen = ref(false);
const tools = ref<HTMLElement>();
const canvas = ref<InstanceType<typeof AnnotationCanvas>>();
const resultPanel = ref<InstanceType<typeof AnnotationResultPanel>>();
const resultPanelOpen = ref(true);
const workspace = ref<HTMLElement>();
const canvasColumn = ref<HTMLElement>();
const { style: layoutStyle, startResize } = useWorkbenchLayout(
  () => workspace.value,
  () => canvasColumn.value,
  () => resultPanelOpen.value,
);
const validationIssues = computed(() =>
  validateAnnotationObjectNames(annotations.value),
);
const activeTool = ref<ImageAnnotationTool>("move");
const measurementTool = ref<MedicalMeasurementTool>("length");
const measuring = ref(false);
const measurementMenu = ref<InstanceType<typeof MedicalMeasurementTools>>();
const canvasTool = computed(() => (measuring.value ? null : activeTool.value));
const showLabels = ref(true);
const displaySettings = ref(createAnnotationDisplaySettings());
const settingsOpen = ref(false);
const samples = ref<AnnotationTaskSample[]>([]);
const sampleIndex = ref(0);
const inputSample = ref<string | number>(1);
const initializing = ref(true);
const initializationFailed = ref(false);
const navigationBusy = ref(false);
const elapsedSeconds = ref(0);
const elapsedTime = computed(() =>
  formatWorkbenchElapsedTime(elapsedSeconds.value),
);
const projectId = String(route.query.projectId ?? MEDICAL_PROJECT_CODE);
const taskId = String(route.query.taskId ?? "medical-task-1");
const labels = [t("medicalWorkbench.nodule"), t("medicalWorkbench.lesion")];
const { currentSlice, loaded, imageUrl, loading, failed, moveToSlice, retry } =
  useMedicalSlices();
const state = useMedicalAnnotations();
const {
  annotations,
  measurements,
  selectedId,
  selectedMeasurementId,
  history,
  future,
  isSaved,
} = state;
const busy = computed(
  () => initializing.value || navigationBusy.value || state.busy.value,
);
const currentSample = computed(() => samples.value[sampleIndex.value]);
const review = useMedicalReview(
  state,
  () => busy.value,
  () => currentSample.value?.id,
  resultPanel,
  select,
);
const {
  qualityMode,
  qualityDraft,
  activeReviewId,
  reviewer,
  sampleCommentOpen,
  sampleContent,
  sampleType,
  rejectOpen,
} = review;
const currentAnnotations = computed(() =>
  annotations.value.filter(
    (item) => !item.isGlobalTag && item.slice === currentSlice.value,
  ),
);
const currentMeasurements = computed(() =>
  measurements.value.filter((item) => item.slice === currentSlice.value),
);

/** 测量工具与原标注工具互斥，重复打开菜单保留最近使用的图标。 */
function chooseMeasurement(tool: MedicalMeasurementTool): void {
  measurementTool.value = tool;
  measuring.value = true;
  selectedId.value = undefined;
  selectedMeasurementId.value = undefined;
}
/** 打开测量菜单同时激活最近工具并收起矩形配置；关闭只影响浮层。 */
function handleMeasurementOpenChange(open: boolean): void {
  if (!open) return;
  canvas.value?.closeToolPanel();
  if (!measuring.value) chooseMeasurement(measurementTool.value);
}
/** 恢复选择工具，现有医疗左键平移和右键缩放继续生效。 */
function chooseSelection(): void {
  measurementMenu.value?.close();
  measuring.value = false;
  activeTool.value = "move";
}
/** 测量只进入独立辅助集合，不生成对象标签、序号或属性卡片。 */
function createMeasurement(measurement: MedicalMeasurement): void {
  if (busy.value || qualityMode.value || loading.value || failed.value) return;
  const item = {
    id: crypto.randomUUID(),
    visible: true,
    slice: currentSlice.value,
    measurement,
  };
  state.changeMeasurements([...measurements.value, item]);
  selectedMeasurementId.value = item.id;
  selectedId.value = undefined;
}
/** 整体拖动和控制点编辑仅替换独立测量，不修改右侧对象列表。 */
function updateMeasurement(id: string, measurement: MedicalMeasurement): void {
  if (qualityMode.value) return;
  state.changeMeasurements(
    measurements.value.map((item) =>
      item.id === id ? { ...item, measurement } : item,
    ),
  );
}
/** 画布选中测量不触发对象面板；与矩形的选择互斥。 */
function selectMeasurement(id: string): void {
  selectedMeasurementId.value = id;
  selectedId.value = undefined;
}
let timer: ReturnType<typeof setInterval> | undefined;
let previousTitle = "";
let alive = true;

/** 路由样本必须属于当前任务，错误链接显式报错，不套用其他项目。 */
async function initialize(): Promise<void> {
  initializing.value = true;
  initializationFailed.value = false;
  try {
    const list = await getMedicalSamples(projectId, taskId);
    const requested = route.query.itemId;
    const index = requested
      ? list.findIndex((item) => item.id === requested)
      : 0;
    if (index < 0 || !list[index]) throw new Error("Unknown medical sample");
    await state.load({ projectId, taskId, itemId: list[index]!.id });
    if (!alive) return;
    samples.value = list;
    sampleIndex.value = index;
    inputSample.value = index + 1;
  } catch {
    if (alive) initializationFailed.value = true;
  } finally {
    if (alive) initializing.value = false;
  }
}

/** 切样本前等待当前编辑保存，失败时保留样本及草稿。 */
async function switchSample(index: number): Promise<void> {
  inputSample.value = sampleIndex.value + 1;
  if (
    busy.value ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= samples.value.length ||
    index === sampleIndex.value
  )
    return;
  navigationBusy.value = true;
  try {
    if (!isSaved.value) await state.save();
    const item = samples.value[index]!;
    await state.load({ projectId, taskId, itemId: item.id });
    sampleIndex.value = index;
    inputSample.value = index + 1;
    moveToSlice(8);
    await router.replace({
      name: "medical-annotation-workbench",
      query: { projectId, taskId, itemId: item.id },
    });
  } catch {
    message.error(t("medicalWorkbench.failed"));
  } finally {
    navigationBusy.value = false;
  }
}
/** 顶部样本序号与层号独立，避免滚轮改变样本。 */
function moveSample(direction: number): void {
  void switchSample(sampleIndex.value + direction);
}
/** 输入无效样本序号时恢复当前值，不越界请求。 */
function commitSample(): void {
  void switchSample(Number(inputSample.value) - 1);
}
/** 层切换由同一入口处理，加载或保存期间不接收绘制。 */
function stepSlice(direction: number): void {
  if (!busy.value) moveToSlice(currentSlice.value + direction);
}

/** 当前层新增人工矩形，ID与序号均在样本内部唯一。 */
function create(result: Omit<ImageAnnotationResult, "id" | "order">): void {
  if (busy.value || failed.value || loading.value) return;
  const order =
    Math.max(
      0,
      ...annotations.value
        .filter((item) => !item.isGlobalTag)
        .map((item) => item.order),
    ) + 1;
  const id = crypto.randomUUID();
  state.change([
    ...annotations.value,
    {
      ...result,
      id,
      order,
      slice: currentSlice.value,
      labelName: `${result.label} ${order}`,
    },
  ]);
  selectedId.value = id;
  // 新建对象沿用2D的属性入口，原层号仍保留在医疗状态中。
  void nextTick(() => {
    const item = annotations.value.find((result) => result.id === id);
    if (item) void resultPanel.value?.focusResult(item, { openDetail: true });
  });
}
/** 对象列表可定位其他层，画布只投影该层矩形。 */
function select(id: string): void {
  selectedMeasurementId.value = undefined;
  if (!id) {
    selectedId.value = undefined;
    return;
  }
  const item = annotations.value.find((result) => result.id === id);
  if (!item || busy.value) return;
  if (!item.isGlobalTag) moveToSlice(item.slice);
  selectedId.value = id;
}
/** 删除属于对象级历史操作，离层对象同样可撤销。 */
function remove(id: string): void {
  if (qualityMode.value) return;
  // 全局标签是固定属性入口，不允许Delete快捷键删除。
  if (annotations.value.find((item) => item.id === id)?.isGlobalTag) return;
  state.change(annotations.value.filter((item) => item.id !== id));
  if (selectedId.value === id) selectedId.value = undefined;
}
/** 共用属性卡片只更新标签、名称和备注，沿用医疗历史记录。 */
function updateResult(patch: Partial<ImageAnnotationResult>): void {
  if (!selectedId.value || qualityMode.value) return;
  // 只接收共用属性卡片允许修改的字段，不接受层号或几何变更。
  const { label, labelName, customText1 } = patch;
  state.update(selectedId.value, {
    ...(label === undefined ? {} : { label }),
    ...(labelName === undefined ? {} : { labelName }),
    ...(customText1 === undefined ? {} : { customText1 }),
  });
}
/** 属性备注从受控输入同步；全局和普通对象都进入同一历史。 */
function updateNotes(value: string): void {
  updateResult({ customText1: value });
}
/** 医疗标签分组的显隐覆盖所有CT层，不改变全局属性。 */
function groupVisibility(label: string): void {
  const visible = !annotations.value.some(
    (item) => !item.isGlobalTag && item.label === label && item.visible,
  );
  state.change(
    annotations.value.map((item) =>
      !item.isGlobalTag && item.label === label ? { ...item, visible } : item,
    ),
  );
}
/** 对象隐藏只影响投影，不丢失几何或当前层关联。 */
function visibility(id: string): void {
  const item = annotations.value.find((result) => result.id === id);
  if (item) state.update(id, { visible: !item.visible });
}
/** 画布百分比几何保持原层与名称。 */
function transform(id: string, geometry: ImageAnnotationGeometry): void {
  if (qualityMode.value) return;
  state.update(id, geometry);
}
/** 保存成功才更新顶部状态，失败保留可重试编辑。 */
async function save(): Promise<void> {
  try {
    await state.save();
    message.success(t("medicalWorkbench.saved"));
  } catch {
    message.error(t("medicalWorkbench.saveFailed"));
  }
}
/** 提交仅写入原型当前样本状态，真实后台任务不受影响。 */
async function submit(): Promise<void> {
  if (validationIssues.value.length) {
    resultPanel.value?.openValidation();
    message.error(t("imageAnnotationValidation.submitFailed"));
    return;
  }
  try {
    await state.save("submitted");
    message.success(t("medicalWorkbench.submitted"));
  } catch {
    message.error(t("medicalWorkbench.saveFailed"));
  }
}
/** 审核通过与提交共用必填校验，保留待修复批注及选择。 */
async function passReview(): Promise<void> {
  if (validationIssues.value.length) {
    resultPanel.value?.openValidation();
    message.error(t("imageAnnotationValidation.submitFailed"));
    return;
  }
  await review.pass();
}
/** 校验定位所属CT层并打开属性，不修改标注。 */
function selectValidation(id: string): void {
  select(id);
  const item = annotations.value.find((entry) => entry.id === id);
  if (item) void resultPanel.value?.focusResult(item, { openDetail: true });
}
/** 首次激活由画布打开配置；重复点击只切换面板，不取消矩形选中。 */
function rectangle(): void {
  const alreadyActive = !measuring.value && activeTool.value === "rectangle";
  measurementMenu.value?.close();
  measuring.value = false;
  activeTool.value = "rectangle";
  if (alreadyActive) canvas.value?.toggleToolPanel();
}

/** 表单、弹窗及组合输入由宿主处理，工作台快捷键不得打断编辑。 */
function keydown(event: KeyboardEvent): void {
  const target = event.target;
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    busy.value ||
    helpOpen.value ||
    settingsOpen.value ||
    (target instanceof Element &&
      target.closest(
        'input,textarea,select,[contenteditable="true"],[role="dialog"],[role="slider"]',
      ))
  )
    return;
  const command = event.ctrlKey || event.metaKey;
  if (command && event.key.toLowerCase() === "s") {
    event.preventDefault();
    void save();
    return;
  }
  if (command && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) state.redo();
    else state.undo();
    return;
  }
  if (command || event.altKey || event.shiftKey) return;
  if (event.key === "1") {
    chooseSelection();
    selectedId.value = undefined;
  }
  if (event.key === "2" && !qualityMode.value) rectangle();
  if (!qualityMode.value && event.key === "3") measurementMenu.value?.toggle();
  if (event.key.toLowerCase() === "n")
    displaySettings.value = {
      ...displaySettings.value,
      onlySelected: !displaySettings.value.onlySelected,
    };
  if (event.key.toLowerCase() === "m") showLabels.value = !showLabels.value;
  if (event.key === "Escape") {
    selectedId.value = undefined;
    selectedMeasurementId.value = undefined;
  }
  if (
    !qualityMode.value &&
    (event.key === "Delete" || event.key === "Backspace") &&
    selectedMeasurementId.value
  ) {
    event.preventDefault();
    state.changeMeasurements(
      measurements.value.filter(
        (item) => item.id !== selectedMeasurementId.value,
      ),
    );
    selectedMeasurementId.value = undefined;
    return;
  }
  if (
    (event.key === "Delete" || event.key === "Backspace") &&
    selectedId.value
  ) {
    event.preventDefault();
    remove(selectedId.value);
  }
  if (event.key === "PageDown" || event.key === "PageUp") {
    event.preventDefault();
    moveSample(event.key === "PageDown" ? 1 : -1);
  }
}
const modalClass = computed(
  () =>
    "designer-modal designer-modal--2d" +
    (isLightTheme.value ? " designer-modal--light" : ""),
);
/** 清除标注和独立测量，审核记录保留，确认前不改变样本。 */
function clearData(): void {
  Modal.confirm({
    title: t("medicalWorkbench.review.clearTitle"),
    content: t("medicalWorkbench.review.clearPrompt"),
    okText: t("medicalWorkbench.review.confirm"),
    cancelText: t("medicalWorkbench.review.cancel"),
    wrapClassName: modalClass.value,
    onOk() {
      state.change(annotations.value.filter((item) => item.isGlobalTag));
      state.changeMeasurements([]);
    },
  });
}
// 切审核模式收起绘制草稿，防止只读状态继续生成测量。
watch(qualityMode, (enabled) => {
  if (enabled) chooseSelection();
});
/** 浏览器关闭前保护尚未保存的标注，不把草稿冒充已落盘。 */
function beforeUnload(event: BeforeUnloadEvent): void {
  if (!isSaved.value) {
    event.preventDefault();
    event.returnValue = "";
  }
}
onMounted(() => {
  previousTitle = document.title;
  document.title = t("medicalWorkbench.title");
  const started = Date.now();
  timer = setInterval(() => {
    elapsedSeconds.value = Math.floor((Date.now() - started) / 1000);
  }, 1000);
  document.addEventListener("keydown", keydown);
  window.addEventListener("beforeunload", beforeUnload);
  void initialize();
});
onBeforeUnmount(() => {
  alive = false;
  if (timer) clearInterval(timer);
  document.title = previousTitle;
  document.removeEventListener("keydown", keydown);
  window.removeEventListener("beforeunload", beforeUnload);
});
</script>

<template>
  <ConfigProvider :theme="workbenchTheme">
    <main
      class="medical-annotation-workbench annotation-workbench font-base"
      :class="{
        'maw--light': isLightTheme,
        'annotation-workbench--light': isLightTheme,
      }"
      :aria-busy="busy"
      :style="layoutStyle"
    >
      <AnnotationWorkbenchHeader
        v-model:input-sample="inputSample"
        :is-saved="isSaved"
        :is-quality-mode="qualityMode"
        :elapsed-time-text="elapsedTime"
        :can-go-previous="sampleIndex > 0"
        :can-go-next="sampleIndex < samples.length - 1"
        :storage-busy="busy || initializationFailed"
        :can-undo="Boolean(history.length)"
        :can-redo="Boolean(future.length)"
        :total-samples="samples.length"
        :sample-name="currentSample?.name ?? ''"
        :is-light-theme="isLightTheme"
        medical
        @sample-move="moveSample"
        @sample-commit="commitSample"
        @undo="state.undo"
        @redo="state.redo"
        @save="save"
        @submit="submit"
        @reject="rejectOpen = true"
        @pass="passReview"
        @theme-change="isLightTheme = !isLightTheme"
        @help-open-change="helpOpen = $event"
      />
      <section ref="workspace" class="maw-workspace">
        <aside
          ref="tools"
          class="iaw-tools"
          :aria-label="t('medicalWorkbench.toolbar')"
        >
          <button
            :aria-label="t('medicalWorkbench.selection')"
            :title="`${t('medicalWorkbench.selection')}（1）`"
            :class="{ 'iaw-tool--active': !measuring && activeTool === 'move' }"
            :disabled="busy"
            @click="chooseSelection"
          >
            <span
              class="iaw-tool-icon iaw-tool-icon--move"
              aria-hidden="true"
            />
          </button>
          <button
            :aria-label="t('medicalWorkbench.rectangle')"
            :title="`${t('medicalWorkbench.rectangle')}（2）`"
            :class="{
              'iaw-tool--active': !measuring && activeTool === 'rectangle',
            }"
            :disabled="busy || qualityMode"
            @click="rectangle"
          >
            <span
              class="iaw-tool-icon iaw-tool-icon--rectangle"
              aria-hidden="true"
            />
          </button>
          <MedicalMeasurementTools
            ref="measurementMenu"
            :tool="measurementTool"
            :active="measuring"
            :light="isLightTheme"
            :busy="busy || qualityMode"
            :canvas-element="canvas?.element"
            @select="chooseMeasurement"
            @open-change="handleMeasurementOpenChange"
          />
          <AnnotationWorkbenchSettings
            medical
            :light="isLightTheme"
            :quality-mode="qualityMode"
            :timeline-visible="false"
            :clear-disabled="qualityMode"
            :busy="busy"
            :display-settings="displaySettings"
            :show-labels="showLabels"
            @quality-mode-change="review.setMode"
            @display-settings-change="displaySettings = $event"
            @show-labels-change="showLabels = $event"
            @open-change="settingsOpen = $event"
            @clear-data="clearData"
          />
        </aside>
        <div
          ref="canvasColumn"
          class="maw-canvas-column"
          :class="{ 'maw-canvas-column--panel-open': resultPanelOpen }"
        >
          <AnnotationCanvas
            v-if="!initializationFailed"
            ref="canvas"
            :tool="canvasTool"
            :results="currentAnnotations"
            :selected-result-id="selectedId"
            :show-labels="showLabels"
            :image-url="imageUrl"
            :image-name="currentSample?.name"
            :image-width="512"
            :image-height="512"
            :frame="currentSlice"
            :loading="loading || initializing"
            :load-failed="failed"
            :labels="labels"
            wheel-navigation
            medical-navigation
            :readonly="busy || qualityMode"
            :display-settings="displaySettings"
            :light="isLightTheme"
            :tools-element="tools"
            @create="create"
            @select="select"
            @transform="transform"
            @slice-step="stepSlice"
            @retry="retry"
          >
            <template #image-overlay="{ zoom }">
              <MedicalMeasurementLayer
                :measurements="currentMeasurements"
                :selected-id="selectedMeasurementId"
                :active-tool="measuring ? measurementTool : undefined"
                :selectable="!measuring && activeTool === 'move'"
                :disabled="busy || qualityMode || loading || failed || helpOpen"
                :slice="currentSlice"
                :image-url="imageUrl"
                :zoom="zoom"
                :show-labels="showLabels"
                :light="isLightTheme"
                @create="createMeasurement"
                @update="updateMeasurement"
                @select="selectMeasurement"
              />
            </template>
          </AnnotationCanvas>
          <div v-else class="maw-error">
            <p>{{ t("medicalWorkbench.failed") }}</p>
            <button @click="initialize">
              {{ t("medicalWorkbench.retry") }}
            </button>
          </div>
          <MedicalSliceScrollbar
            :current="currentSlice"
            :total="MEDICAL_SLICE_COUNT"
            :loaded="loaded"
            @change="moveToSlice"
          />
          <div class="maw-slice-count font-sm" aria-live="polite">
            I: {{ currentSlice }} ({{ currentSlice }}/{{ MEDICAL_SLICE_COUNT }})
          </div>
        </div>
        <AnnotationResultPanel
          ref="resultPanel"
          dockable
          resizable
          show-validation
          :validation-issues="validationIssues"
          :results="annotations"
          :selected-result-id="selectedId"
          :storage-busy="busy"
          :light="isLightTheme"
          :canvas-element="canvas?.element"
          :label-options="labels"
          :comments="state.comments.value"
          :is-quality-mode="qualityMode"
          :readonly="qualityMode"
          :active-review-id="activeReviewId"
          :current-reviewer="reviewer"
          :quality-comment="qualityDraft"
          @validation-select="selectValidation"
          @resize-start="startResize"
          @quality-comment-update="review.updateDraft"
          @quality-comment-save="review.saveObjectComment"
          @sample-comment="review.openSampleComment"
          @comment-select="review.selectComment"
          @delete-comment="review.deleteComment"
          @select="select"
          @delete-result="remove"
          @update-result="updateResult"
          @visibility-change="visibility"
          @group-visibility-change="groupVisibility"
          @panel-open-change="resultPanelOpen = $event"
        >
          <template #attributes="{ result }">
            <span>{{ t("medicalWorkbench.notes") }}</span>
            <a-textarea
              :value="result.customText1 ?? ''"
              :rows="3"
              :disabled="busy || qualityMode"
              :placeholder="t('medicalWorkbench.notesPlaceholder')"
              @update:value="updateNotes"
            />
          </template>
        </AnnotationResultPanel>
      </section>
      <a-modal
        v-model:open="sampleCommentOpen"
        :title="t('imageAnnotationWorkbench.sampleComment')"
        centered
        :wrap-class-name="modalClass"
        :mask-closable="!busy"
        :closable="!busy"
      >
        <template #closeIcon><CloseCircleOutlined /></template>
        <a-form layout="vertical"
          ><a-form-item :label="t('medicalWorkbench.review.content')"
            ><a-textarea
              v-model:value="sampleContent"
              :rows="1"
              :maxlength="1000" /></a-form-item
          ><a-form-item :label="t('medicalWorkbench.review.type')"
            ><a-radio-group v-model:value="sampleType"
              ><a-radio value="must-fix">{{
                t("medicalWorkbench.review.required")
              }}</a-radio
              ><a-radio value="suggestion">{{
                t("medicalWorkbench.review.suggested")
              }}</a-radio></a-radio-group
            ></a-form-item
          ></a-form
        >
        <template #footer
          ><a-button :disabled="busy" @click="sampleCommentOpen = false">{{
            t("medicalWorkbench.review.cancel")
          }}</a-button
          ><a-button
            type="primary"
            :disabled="busy || !sampleContent.trim()"
            @click="review.saveSampleComment"
            >{{ t("medicalWorkbench.review.save") }}</a-button
          ></template
        >
      </a-modal>
      <a-modal
        v-model:open="rejectOpen"
        :title="t('medicalWorkbench.review.rejectTitle')"
        :ok-text="t('medicalWorkbench.review.confirm')"
        :cancel-text="t('medicalWorkbench.review.cancel')"
        centered
        :wrap-class-name="modalClass"
        @ok="review.reject"
        ><template #closeIcon><CloseCircleOutlined /></template>
        <p>{{ t("medicalWorkbench.review.rejectPrompt") }}</p></a-modal
      >
    </main>
  </ConfigProvider>
</template>

<style scoped lang="less">
@import "@/views/image-annotation-workbench/workbench-shared.less";
.medical-annotation-workbench {
  container: image-workbench / inline-size;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  padding: var(--iaw-card-gap);
  gap: var(--iaw-card-gap);
  overflow: hidden;
  background: var(--iaw-page-bg);
  color: var(--iaw-text);
  font-family: Avenir, Helvetica, Arial, sans-serif;
}
.maw-workspace {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  gap: var(--iaw-card-gap);
}
.maw-canvas-column {
  // 面板使用2D悬浮布局；滚动条随画布边界一起避开对象栏。
  --maw-panel-space: calc(var(--iaw-function-rail-width) + var(--iaw-card-gap));
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  margin-right: var(--maw-panel-space);
}
.maw-canvas-column--panel-open {
  --maw-panel-space: calc(var(--iaw-result-panel-width) + var(--iaw-card-gap));
}
.maw-canvas-column :deep(.annotation-canvas) {
  width: 100%;
  margin-right: 0;
}
.maw-canvas-column :deep(.ac-stage) {
  background: #000;
}
.maw-slice-count {
  position: absolute;
  right: 27px;
  bottom: 14px;
  padding: 3px 5px;
  color: #b7c4d7;
  border-radius: 3px;
  background: #0009;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.maw-error {
  display: grid;
  flex: 1;
  align-content: center;
  justify-items: center;
  border: 1px solid var(--iaw-card-border);
  border-radius: 8px;
}
.maw-error button {
  padding: 8px 16px;
  border: 1px solid #1677ff;
  border-radius: 4px;
  background: #1677ff;
  color: #fff;
  cursor: pointer;
}
.medical-annotation-workbench.annotation-workbench--light {
  background: var(--iaw-light-background);
  color: var(--iaw-light-text-primary);
}
</style>
