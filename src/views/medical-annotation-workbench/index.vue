<script setup lang="ts">
import "@/styles/components/designer-modal.less";
import { CloseCircleOutlined } from "@ant-design/icons-vue";
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { ConfigProvider, Modal, message } from "ant-design-vue";
import AnnotationWorkbenchHeader from "@/views/image-annotation-workbench/components/AnnotationWorkbenchHeader.vue";
import { findNextPendingSample } from "@/components/annotation/sampleWorkflow";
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
  readMedicalAnnotation,
  MEDICAL_SLICE_COUNT,
} from "@/api/medical-annotation-mock";
import { useMedicalSlices } from "./useMedicalSlices";
import { useMedicalAnnotations } from "./useMedicalAnnotations";
import MedicalSliceScrollbar from "./components/MedicalSliceScrollbar.vue";
import AnnotationResultPanel from "@/views/image-annotation-workbench/components/AnnotationResultPanel.vue";
import MedicalMeasurementTools from "./components/MedicalMeasurementTools.vue";
import MedicalMeasurementLayer from "./components/MedicalMeasurementLayer.vue";
import MedicalMeasurementList from "./components/MedicalMeasurementList.vue";
import type {
  MedicalMeasurement,
  MedicalMeasurementTool,
  MedicalNoduleAttributes,
} from "./types";
import MedicalNoduleFields from "./components/MedicalNoduleFields.vue";
import MedicalWindowImage from "./components/MedicalWindowImage.vue";
import MedicalWindowPanel from "./components/MedicalWindowPanel.vue";
import MedicalWindowDrag from "./components/MedicalWindowDrag.vue";
import {
  medicalWindowPresets,
  type MedicalWindowPreset,
  type MedicalWindowValues,
} from "./windowing";

import { useWorkbenchLayout } from "@/views/image-annotation-workbench/useWorkbenchLayout";
import {
  validateAnnotationIdentity,
  validateAnnotationObjectNames,
} from "@/views/image-annotation-workbench/validation";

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
const windowButton = ref<HTMLButtonElement>();
const windowPanelOpen = ref(false);
const windowPreviewEnabled = ref(true);
const windowValues = ref<MedicalWindowValues>(medicalWindowPresets[0]);
const windowPreset = computed(() =>
  medicalWindowPresets.find(
    ({ width, level }) =>
      width === windowValues.value.width && level === windowValues.value.level,
  ),
);
const windowPreview = ref<MedicalWindowPreset>();
const windowUnavailable = ref(false);
const effectiveWindow = computed(
  () => windowPreview.value ?? windowValues.value,
);
const resultPanel = ref<InstanceType<typeof AnnotationResultPanel>>();
const resultPanelOpen = ref(true);
const workspace = ref<HTMLElement>();
const canvasColumn = ref<HTMLElement>();
const { style: layoutStyle, startResize } = useWorkbenchLayout(
  () => workspace.value,
  () => canvasColumn.value,
  () => resultPanelOpen.value,
);
const validationIssues = computed(() => [
  ...validateAnnotationObjectNames(annotations.value),
  ...validateAnnotationIdentity(annotations.value),
]);
const activeTool = ref<"move" | "rectangle" | "measurement" | "window">("move");
const continuousAnnotation = ref(false);
const measurementTool = ref<MedicalMeasurementTool>("length");
const measuring = computed(() => activeTool.value === "measurement");
const windowing = computed(() => activeTool.value === "window");
const measurementMenu = ref<InstanceType<typeof MedicalMeasurementTools>>();
const canvasTool = computed<ImageAnnotationTool | null>(() =>
  activeTool.value === "move" || activeTool.value === "rectangle"
    ? activeTool.value
    : null,
);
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
const reviewFocus = ref<{ slice: number; result?: ImageAnnotationResult }>();
watch(
  [reviewFocus, currentSlice, loading, failed],
  ([focus, slice, isLoading, loadFailed]) => {
    if (!focus) return;
    if (focus.slice === slice && isLoading) return;
    reviewFocus.value = undefined;
    if (focus.slice !== slice || loadFailed) return;
    if (focus.result) canvas.value?.centerOnResult(focus.result);
    else canvas.value?.centerOnPoint({ x: 50, y: 50 });
  },
  { flush: "post" },
);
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
const selectedObject = computed(() =>
  annotations.value.find(
    (item) => item.id === selectedId.value && !item.isGlobalTag,
  ),
);
const selectedNodule = computed(() =>
  annotations.value.find(
    (item) =>
      item.id === selectedId.value &&
      !item.isGlobalTag &&
      item.label === t("medicalWorkbench.nodule"),
  ),
);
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
  (result) => {
    reviewFocus.value = { slice: currentSlice.value, result };
  },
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
const isSubmitted = computed(() => state.submissionStatus.value === "submitted");
const reviewDecision = state.reviewDecision;
const annotationReadonly = computed(() => qualityMode.value || isSubmitted.value);
const currentAnnotations = computed(() =>
  annotations.value.filter(
    (item) => !item.isGlobalTag && item.slice === currentSlice.value,
  ),
);
const currentMeasurements = computed(() =>
  measurements.value.filter((item) => item.slice === currentSlice.value),
);
const objectMeasurements = computed(() =>
  selectedObject.value
    ? measurements.value.filter(
        (item) => item.annotationId === selectedObject.value?.id,
      )
    : [],
);
const measurementDisabled = computed(
  () => busy.value || qualityMode.value || !selectedObject.value,
);

/** 测量工具与原标注工具互斥，重复打开菜单保留最近使用的图标。 */
function chooseMeasurement(tool: MedicalMeasurementTool): void {
  if (measurementDisabled.value) return;
  measurementTool.value = tool;
  activeTool.value = "measurement";
  selectedMeasurementId.value = undefined;
}
/** 打开测量菜单同时激活最近工具并收起矩形配置；关闭只影响浮层。 */
function handleMeasurementOpenChange(open: boolean): void {
  if (!open || measurementDisabled.value) return;
  closeWindowPanel();
  canvas.value?.closeToolPanel();
  if (!measuring.value) {
    chooseMeasurement(measurementTool.value);
    if (selectedObject.value)
      void resultPanel.value?.focusResult(selectedObject.value, {
        openDetail: true,
      });
  }
}
/** 恢复选择工具，现有医疗左键平移和右键缩放继续生效。 */
function chooseSelection(): void {
  closeWindowPanel();
  measurementMenu.value?.close();
  activeTool.value = "move";
}
/** 测量留在辅助集合，通过对象ID显示在属性列表中。 */
function createMeasurement(measurement: MedicalMeasurement): void {
  const owner = selectedObject.value;
  if (
    !owner ||
    !measuring.value ||
    measurementDisabled.value ||
    loading.value ||
    failed.value
  )
    return;
  const item = {
    id: crypto.randomUUID(),
    annotationId: owner.id,
    visible: true,
    slice: currentSlice.value,
    measurement,
  };
  state.changeMeasurements([...measurements.value, item]);
  selectedMeasurementId.value = item.id;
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
/** 选中附属测量时保留其对象属性上下文，旧测量没有所属对象。 */
function selectMeasurement(id: string): void {
  const item = measurements.value.find((entry) => entry.id === id);
  if (!item) return;
  selectedMeasurementId.value = id;
  selectedId.value = item.annotationId;
}

/** 列表定位到测量实际绘制的层，显示控制点以便继续调整。 */
function locateMeasurement(id: string): void {
  const item = objectMeasurements.value.find((entry) => entry.id === id);
  if (!item || busy.value) return;
  chooseSelection();
  moveToSlice(item.slice);
  selectMeasurement(id);
}

/** 显隐只影响画布，属性行继续保留。 */
function toggleMeasurementVisibility(id: string): void {
  if (busy.value || qualityMode.value) return;
  state.changeMeasurements(
    measurements.value.map((item) =>
      item.id === id ? { ...item, visible: !item.visible } : item,
    ),
  );
}

/** 列表删除和快捷键共用历史。 */
function removeMeasurement(id: string): void {
  if (busy.value || qualityMode.value) return;
  state.changeMeasurements(measurements.value.filter((item) => item.id !== id));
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
  if (annotationReadonly.value || busy.value || failed.value || loading.value) return;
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
  const created = annotations.value.find((item) => item.id === id);
  if (!created) return;
  selectedId.value = id;
  if (!continuousAnnotation.value) chooseSelection();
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
/** 肺结节字段复用对象历史及样本保存。 */
function updateNodule(patch: MedicalNoduleAttributes): void {
  if (busy.value || qualityMode.value || !selectedNodule.value) return;
  state.update(selectedNodule.value.id, patch);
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
  if (annotationReadonly.value || busy.value) return;
  try {
    await state.save();
    message.success(t("medicalWorkbench.saved"));
  } catch {
    message.error(t("medicalWorkbench.saveFailed"));
  }
}
/** 提交仅写入原型当前样本状态，真实后台任务不受影响。 */
async function submit(): Promise<void> {
  if (annotationReadonly.value || busy.value) return;
  if (validationIssues.value.length) {
    resultPanel.value?.openValidation();
    message.error(t("imageAnnotationValidation.submitFailed"));
    return;
  }
  try {
    await state.save("submitted");
    message.success(t("medicalWorkbench.submitted"));
    await advancePendingSample();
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
  if (await review.pass()) await advancePendingSample();
}

async function rejectReview(): Promise<void> {
  if (await review.reject()) await advancePendingSample();
}

async function advancePendingSample(): Promise<void> {
  navigationBusy.value = true;
  let nextIndex: number | undefined;
  try {
    nextIndex = await findNextPendingSample(
      sampleIndex.value, samples.value.length, qualityMode.value,
      async (index) => {
        const data = await readMedicalAnnotation({ projectId, taskId, itemId: samples.value[index]!.id });
        return { submitted: data.status === "submitted", reviewDecision: data.reviewDecision };
      },
    );
    if (nextIndex === undefined) message.info("后续暂无待处理样本");
  } catch {
    message.error(t("medicalWorkbench.failed"));
  } finally {
    navigationBusy.value = false;
  }
  if (nextIndex !== undefined) await switchSample(nextIndex);
}

async function editSample(): Promise<void> {
  if (busy.value) return;
  try {
    if (qualityMode.value && reviewDecision.value) await state.save(undefined, null);
    else if (!qualityMode.value && isSubmitted.value) await state.save("saved");
  } catch {
    message.error(t("medicalWorkbench.saveFailed"));
  }
}
/** 校验定位所属CT层并打开属性，不修改标注。 */
function selectValidation(id: string): void {
  select(id);
  const item = annotations.value.find((entry) => entry.id === id);
  if (item) void resultPanel.value?.focusResult(item, { openDetail: true });
}
/** 首次激活由画布打开配置；重复点击只切换面板，不取消矩形选中。 */
function rectangle(): void {
  const alreadyActive = activeTool.value === "rectangle";
  closeWindowPanel();
  measurementMenu.value?.close();
  activeTool.value = "rectangle";
  if (alreadyActive) canvas.value?.toggleToolPanel();
}

/** 关闭预设浮层并恢复已应用的数值，保留当前工具。 */
function closeWindowPanel(): void {
  windowPanelOpen.value = false;
  windowPreview.value = undefined;
}

/** 首次点击接管画布，后续点击只切换预设浮层。 */
function toggleWindowPanel(): void {
  if (windowPanelOpen.value) closeWindowPanel();
  else {
    measurementMenu.value?.close();
    canvas.value?.closeToolPanel();
    activeTool.value = "window";
    windowPanelOpen.value = true;
  }
}

/** 按钮和 N 快捷键共用显示偏好，当前层选中对象的测量同步过滤。 */
function handleOnlySelectedChange(value: boolean): void {
  displaySettings.value = { ...displaySettings.value, onlySelected: value };
}

/** 标注总开关只影响画布展示，保留对象和测量自身的显隐。 */
function handleShowAnnotationsChange(value: boolean): void {
  displaySettings.value = { ...displaySettings.value, showAnnotations: value };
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
    if (annotationReadonly.value) return;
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
  if (!measurementDisabled.value && event.key === "3")
    measurementMenu.value?.toggle();
  if (event.key.toLowerCase() === "n")
    handleOnlySelectedChange(!displaySettings.value.onlySelected);
  if (event.key.toLowerCase() === "m") showLabels.value = !showLabels.value;
  if (event.key === "Escape") {
    if (windowPanelOpen.value) {
      closeWindowPanel();
      windowButton.value?.focus();
      return;
    }
    selectedId.value = undefined;
    selectedMeasurementId.value = undefined;
  }
  if (
    !qualityMode.value &&
    (event.key === "Delete" || event.key === "Backspace") &&
    selectedMeasurementId.value
  ) {
    event.preventDefault();
    removeMeasurement(selectedMeasurementId.value);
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
      state.change(
        annotations.value.filter((item) => item.isGlobalTag),
        [],
      );
      selectedId.value = undefined;
    },
  });
}
// 切审核模式收起绘制草稿，防止只读状态继续生成测量。
watch(qualityMode, (enabled) => {
  if (enabled) chooseSelection();
});
// 清空选择、删除或切样本后退出绘制，防止未归属的草稿提交。
watch(
  () => selectedObject.value?.id,
  (id) => {
    if (!id && measuring.value) chooseSelection();
  },
);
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
        :is-submitted="isSubmitted"
        :review-decision="reviewDecision"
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
        @edit="editSample"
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
            :class="{ 'iaw-tool--active': activeTool === 'move' }"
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
              'iaw-tool--active': activeTool === 'rectangle',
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
            :busy="measurementDisabled"
            :canvas-element="canvas?.element"
            @select="chooseMeasurement"
            @open-change="handleMeasurementOpenChange"
          />
          <button
            ref="windowButton"
            type="button"
            :aria-label="t('medicalWorkbench.windowing.title')"
            :title="t('medicalWorkbench.windowing.title')"
            aria-haspopup="dialog"
            :aria-expanded="windowPanelOpen"
            :aria-pressed="windowing"
            :class="{ 'iaw-tool--active': windowing }"
            :disabled="busy"
            @click="toggleWindowPanel"
          >
            <svg class="maw-window-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="8.5"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              />
              <path d="M18 6A8.5 8.5 0 0 1 6 18Z" fill="currentColor" />
            </svg>
          </button>
          <AnnotationWorkbenchSettings
            medical
            :light="isLightTheme"
            :quality-mode="qualityMode"
            :timeline-visible="false"
            :continuous-annotation="continuousAnnotation"
            @continuous-annotation-change="continuousAnnotation = $event"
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
            show-view-controls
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
            :external-pointer-interaction="windowing"
            :readonly="busy || qualityMode"
            :display-settings="displaySettings"
            :light="isLightTheme"
            :tools-element="tools"
            @show-labels-change="showLabels = $event"
            @only-selected-change="handleOnlySelectedChange"
            @show-annotations-change="handleShowAnnotationsChange"
            @create="create"
            @select="select"
            @transform="transform"
            @slice-step="stepSlice"
            @retry="retry"
          >
            <template #stage-overlay>
              <MedicalWindowDrag
                v-if="
                  windowing &&
                  !busy &&
                  !loading &&
                  !failed &&
                  !windowUnavailable
                "
                :key="`${currentSample?.id ?? ''}:${currentSlice}`"
                :values="windowValues"
                @start="closeWindowPanel"
                @change="windowValues = $event"
              />
            </template>
            <template #sample-image="{ appearance }">
              <MedicalWindowImage
                :slice="currentSlice"
                :image-url="imageUrl"
                :image-name="currentSample?.name ?? ''"
                :appearance="appearance"
                :preset="effectiveWindow"
                @unavailable="windowUnavailable = $event"
              />
            </template>
            <template
              #image-overlay="{ zoom, annotationsVisible, isolatedResultId }"
            >
              <MedicalMeasurementLayer
                v-if="annotationsVisible"
                :measurements="currentMeasurements"
                :isolated-annotation-id="isolatedResultId"
                :selected-id="selectedMeasurementId"
                :annotation-id="selectedObject?.id"
                :active-tool="
                  measuring && selectedObject ? measurementTool : undefined
                "
                :selectable="activeTool === 'move'"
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
          <MedicalWindowPanel
            v-if="windowPanelOpen"
            v-model:preview-enabled="windowPreviewEnabled"
            :preset="windowPreset"
            :light="isLightTheme"
            :tools-element="tools"
            :canvas-element="canvas?.element"
            :anchor-element="windowButton"
            @close="closeWindowPanel"
            @select="windowValues = $event"
            @preview="windowPreview = $event"
          />
          <div
            v-if="
              imageUrl &&
              !failed &&
              !loading &&
              !initializing &&
              !initializationFailed
            "
            class="maw-window-values font-sm"
          >
            <template v-if="windowUnavailable">
              {{ t("medicalWorkbench.windowing.unavailable") }}
            </template>
            <template v-else>
              W: {{ effectiveWindow.width }} &nbsp; L:
              {{ effectiveWindow.level }}
            </template>
          </div>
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
          :is-quality-mode="review.reviewEditable.value"
          :readonly="annotationReadonly"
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
            <MedicalMeasurementList
              v-if="!result.isGlobalTag"
              :measurements="objectMeasurements"
              :selected-id="selectedMeasurementId"
              :busy="busy"
              :readonly="qualityMode"
              @select="locateMeasurement"
              @visibility="toggleMeasurementVisibility"
              @remove="removeMeasurement"
            />
            <MedicalNoduleFields
              v-if="selectedNodule?.id === result.id"
              :key="result.id"
              :attributes="selectedNodule"
              :disabled="busy || qualityMode"
              @change="updateNodule"
            />
            <label v-else class="adp-field">
              <span>{{ t("medicalWorkbench.notes") }}</span>
              <a-textarea
                :value="result.customText1 ?? ''"
                :rows="3"
                :disabled="busy || qualityMode"
                :placeholder="t('medicalWorkbench.notesPlaceholder')"
                @update:value="updateNotes"
              />
            </label>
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
        @ok="rejectReview"
        ><template #closeIcon><CloseCircleOutlined /></template>
        <p>{{ t("medicalWorkbench.review.rejectPrompt") }}</p></a-modal
      >
    </main>
  </ConfigProvider>
</template>

<style
  lang="less"
  src="../image-annotation-workbench/workbench-tool-rail.less"
></style>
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
  // 保留切层滑轨两侧的鼠标命中和键盘焦点空间。
  --ac-view-right: 25px;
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
  isolation: isolate;
  background: #000;
}
.maw-slice-count,
.maw-window-values {
  position: absolute;
  bottom: 14px;
  padding: 3px 5px;
  color: #b7c4d7;
  border-radius: 3px;
  background: #0009;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.maw-slice-count {
  right: 27px;
}
.maw-window-values {
  left: 14px;
}
.maw-window-icon {
  width: 21px;
  height: 21px;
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
