import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { AiCanvasTask } from "./components/AnnotationAiCanvasInput.vue";
import {
  getImageAnnotationAiModels,
  getImageAnnotationPromptModels,
  type ImageAnnotationAiModel,
  getImageAnnotationProjectLabels,
  type ProjectAnnotationLabel,
} from "@/api/image-annotation-ai";
import type {
  AiAnnotationMode,
  AiRegion,
  AiLabelMapping,
  AiVisualPrompt,
  ImageAnnotationAssistanceRequest,
} from "@/api/image-annotation-assistance";
import { IMAGE_ANNOTATION_LABELS } from "./labelColors";

export interface AiAnnotationPanelProps {
  light: boolean;
  disabled: boolean;
  running: boolean;
  contextKey: string;
  toolsElement?: HTMLElement;
  canvasElement?: HTMLElement;
  imageWidth?: number;
  imageHeight?: number;
}
/** 三种AI方式各自保留配置，共用异步目录、画布输入与样本切换生命周期。 */
export function useAiAnnotationPanel(
  props: Readonly<AiAnnotationPanelProps>,
  onOpenChange: (value: boolean) => void,
  onRun: (request: ImageAnnotationAssistanceRequest) => void,
) {
  const { t } = useI18n();
  const open = ref(false);
  const tab = ref<AiAnnotationMode>("model");
  const models = ref<ImageAnnotationAiModel[]>([]);
  const promptModels = ref<ImageAnnotationAiModel[]>([]);
  const projectLabels = ref<ProjectAnnotationLabel[]>([]);
  const selectedLabelIds = ref<string[]>([]);
  const promptModelId = ref<string>();
  const autoModelId = ref<string>();
  const threshold = ref(0.5);
  const promptConfidence = ref(0.5);
  const promptMappings = ref<AiLabelMapping[]>([]);
  const supportsPromptMapping = computed(() => promptModelId.value === "sam-3");
  const promptSourceLabels = computed(
    () =>
      promptModels.value.find((model) => model.id === "sam-3")?.labels ?? [],
  );
  let promptMappingsInitialized = false;
  const label = ref(IMAGE_ANNOTATION_LABELS[0]);
  const convertToPolygon = ref(false);
  const startWithBox = ref(true);
  const mappings = ref<AiLabelMapping[]>([]);
  const modelRegion = ref<AiRegion>();
  const promptRegion = ref<AiRegion>();
  const autoRegion = ref<AiRegion>();
  const regionResetKey = ref(0);
  const modelInvalid = ref(false);
  const promptInvalid = ref(false);
  const autoInvalid = ref(false);
  const canvasTask = ref<AiCanvasTask>();
  const loadingModels = ref(false);
  const busy = computed(
    () => props.disabled || props.running || loadingModels.value,
  );
  const width = computed(() => props.imageWidth ?? 2560);
  const height = computed(() => props.imageHeight ?? 1440);
  const thresholdText = computed(() => threshold.value.toFixed(2));
  const promptConfidenceText = computed(() =>
    promptConfidence.value.toFixed(2),
  );
  const options = computed(() =>
    models.value.map((model) => ({ label: model.name, value: model.id })),
  );
  const promptOptions = computed(() =>
    promptModels.value.map((model) => ({ label: model.name, value: model.id })),
  );
  const sourceLabels = computed(
    () =>
      models.value.find((model) => model.id === autoModelId.value)?.labels ??
      [],
  );
  const region = computed(() =>
    tab.value === "prompt"
      ? promptRegion.value
      : tab.value === "auto"
        ? autoRegion.value
        : modelRegion.value,
  );
  const cannotRun = computed(
    () =>
      busy.value ||
      (tab.value === "model"
        ? !selectedLabelIds.value.length || modelInvalid.value
        : tab.value === "prompt"
          ? !promptModelId.value ||
            !label.value ||
            promptInvalid.value ||
            (supportsPromptMapping.value && !promptMappings.value.length)
          : !autoModelId.value || autoInvalid.value || !mappings.value.length),
  );
  let requestVersion = 0;

  /** 每次打开刷新目录；过期请求不能重新打开已关闭或已切样本的配置。 */
  async function handleOpenChange(value: boolean): Promise<void> {
    open.value = value && !props.disabled;
    canvasTask.value = undefined;
    onOpenChange(open.value);
    const version = ++requestVersion;
    if (!open.value) {
      loadingModels.value = false;
      return;
    }
    loadingModels.value = true;
    try {
      const [available, prompts, labels] = await Promise.all([
        getImageAnnotationAiModels(),
        getImageAnnotationPromptModels(),
        getImageAnnotationProjectLabels(),
      ]);
      if (version !== requestVersion) return;
      models.value = available;
      promptModels.value = prompts;
      if (!promptMappingsInitialized) {
        resetPromptMappings();
        promptMappingsInitialized = true;
      }
      projectLabels.value = labels;
      selectedLabelIds.value = selectedLabelIds.value.filter((id) =>
        labels.some((label) => label.id === id),
      );
      if (!available.some((model) => model.id === autoModelId.value))
        autoModelId.value = available[0]?.id;
      if (!prompts.some((model) => model.id === promptModelId.value))
        promptModelId.value = prompts[0]?.id;
    } catch {
      if (version === requestVersion) {
        models.value = [];
        promptModels.value = [];
        projectLabels.value = [];
        selectedLabelIds.value = [];
        autoModelId.value = undefined;
        promptModelId.value = undefined;
        message.error(t("imageAnnotationAi.modelsFailed"));
      }
    } finally {
      if (version === requestVersion) loadingModels.value = false;
    }
  }
  /** 重置当前页签，不删除已有标注或改变其他页签。 */
  function handleReset(): void {
    regionResetKey.value++;
    canvasTask.value = undefined;
    if (tab.value === "model") {
      selectedLabelIds.value = [];
      modelRegion.value = undefined;
      modelInvalid.value = false;
    }
    if (tab.value === "prompt") {
      promptModelId.value = promptModels.value[0]?.id;
      label.value = IMAGE_ANNOTATION_LABELS[0];
      promptRegion.value = undefined;
      promptInvalid.value = false;
      convertToPolygon.value = false;
      startWithBox.value = true;
      promptConfidence.value = 0.5;
      resetPromptMappings();
    }
    if (tab.value === "auto") {
      autoModelId.value = models.value[0]?.id;
      threshold.value = 0.5;
      autoRegion.value = undefined;
      autoInvalid.value = false;
      resetMappings();
    }
  }
  /** 默认映射当前模型提供的来源，切换模型时重建。 */
  function resetMappings(): void {
    mappings.value = sourceLabels.value
      .filter((value) => IMAGE_ANNOTATION_LABELS.includes(value))
      .map((value) => ({ sourceLabel: value, targetLabel: value }));
  }
  /** 3.0映射独立保留，切换低版本时不读取或丢弃这份草稿。 */
  function resetPromptMappings(): void {
    promptMappings.value = promptSourceLabels.value
      .filter((value) => IMAGE_ANNOTATION_LABELS.includes(value))
      .map((value) => ({ sourceLabel: value, targetLabel: value }));
  }
  /** 推理提交到工作台统一管理身份、撤销和存储。 */
  function handleRun(): void {
    if (cannotRun.value) return;
    if (tab.value === "model")
      onRun({
        mode: "model",
        modelId: "project",
        confidence: 0,
        projectLabelIds: [...selectedLabelIds.value],
        region: modelRegion.value ? { ...modelRegion.value } : undefined,
      });
    if (tab.value === "auto" && autoModelId.value)
      onRun({
        mode: "auto",
        modelId: autoModelId.value,
        confidence: threshold.value,
        mappings: mappings.value.map((item) => ({ ...item })),
        region: autoRegion.value ? { ...autoRegion.value } : undefined,
      });
    if (tab.value === "prompt")
      canvasTask.value = canvasTask.value
        ? undefined
        : startWithBox.value
          ? "box"
          : "point";
  }
  /** 框选标注区域与视觉提示互斥，再次点击可取消。 */
  function handlePickRegion(): void {
    if (busy.value) return;
    canvasTask.value = canvasTask.value === "region" ? undefined : "region";
  }
  /** 区域配置按页签隔离。 */
  function handleRegion(value: AiRegion): void {
    if (tab.value === "model") modelRegion.value = value;
    if (tab.value === "prompt") promptRegion.value = value;
    if (tab.value === "auto") autoRegion.value = value;
    canvasTask.value = undefined;
  }
  /** 项目标签多选与其他页签的单标签选择独立保留。 */
  function toggleProjectLabel(id: string): void {
    if (busy.value) return;
    selectedLabelIds.value = selectedLabelIds.value.includes(id)
      ? selectedLabelIds.value.filter((value) => value !== id)
      : [...selectedLabelIds.value, id];
  }
  /** 提示须完整位于标注区域，错误不写入结果，允许重新选取。 */
  function handlePrompt(prompt: AiVisualPrompt): void {
    const roi = promptRegion.value ?? { x: 0, y: 0, width: 100, height: 100 };
    const box =
      prompt.kind === "box"
        ? prompt.box
        : { ...prompt.point, width: 0, height: 0 };
    if (
      box.x < roi.x ||
      box.y < roi.y ||
      box.x + box.width > roi.x + roi.width + 1e-9 ||
      box.y + box.height > roi.y + roi.height + 1e-9
    ) {
      message.warning(t("imageAnnotationAi.promptOutside"));
      return;
    }
    if (cannotRun.value || !promptModelId.value) return;
    canvasTask.value = undefined;
    onRun({
      mode: "prompt",
      modelId: promptModelId.value,
      confidence: promptConfidence.value,
      label: label.value,
      mappings: supportsPromptMapping.value
        ? promptMappings.value.map((item) => ({ ...item }))
        : undefined,
      prompt,
      region: promptRegion.value ? { ...promptRegion.value } : undefined,
      convertToPolygon: convertToPolygon.value,
      imageWidth: width.value,
      imageHeight: height.value,
    });
  }
  /** Esc 优先取消输入；再次按下关闭面板。 */
  function handleKeydown(event: KeyboardEvent): void {
    if (open.value && event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      if (canvasTask.value) canvasTask.value = undefined;
      else void handleOpenChange(false);
    }
  }
  watch(autoModelId, resetMappings);
  // 切换模型终止旧视觉提示，避免新配置接收到旧指针的提交。
  watch(promptModelId, () => {
    canvasTask.value = undefined;
  });
  watch(tab, () => {
    canvasTask.value = undefined;
  });
  watch(startWithBox, () => {
    canvasTask.value = undefined;
  });
  watch(
    () => props.contextKey,
    () => {
      modelRegion.value = undefined;
      modelInvalid.value = false;
      promptRegion.value = undefined;
      autoRegion.value = undefined;
      promptInvalid.value = false;
      autoInvalid.value = false;
      void handleOpenChange(false);
    },
  );
  watch(
    () => props.disabled,
    (disabled) => {
      if (disabled) void handleOpenChange(false);
    },
  );
  watch(
    () => props.running,
    (running) => {
      if (running) canvasTask.value = undefined;
    },
  );
  onMounted(() => document.addEventListener("keydown", handleKeydown, true));
  onBeforeUnmount(() => {
    document.removeEventListener("keydown", handleKeydown, true);
    requestVersion++;
  });

  return {
    open,
    tab,
    projectLabels,
    selectedLabelIds,
    toggleProjectLabel,
    promptModelId,
    autoModelId,
    threshold,
    promptConfidence,
    promptConfidenceText,
    promptMappings,
    supportsPromptMapping,
    promptSourceLabels,
    convertToPolygon,
    mappings,
    modelRegion,
    promptRegion,
    autoRegion,
    regionResetKey,
    modelInvalid,
    promptInvalid,
    autoInvalid,
    canvasTask,
    loadingModels,
    busy,
    width,
    height,
    thresholdText,
    options,
    promptOptions,
    sourceLabels,
    region,
    cannotRun,
    handleOpenChange,
    handleReset,
    handleRun,
    handlePickRegion,
    handleRegion,
    handlePrompt,
  };
}
