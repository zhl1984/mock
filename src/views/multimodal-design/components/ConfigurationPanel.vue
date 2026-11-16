<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type {
  AnnotationObject,
  DesignAction,
  DesignConfig,
  DesignState,
  InputMode,
  ModelOption,
} from "@/api/multimodal-design/types";
import utils from "@/utils";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import OutputSchemaEditor from "@/views/multimodal-design/components/OutputSchemaEditor.vue";
import SourceMappingPanel from "@/views/multimodal-design/components/SourceMappingPanel.vue";
import AnnotationCanvas from "@/views/multimodal-design/components/AnnotationCanvas.vue";

const props = defineProps<{ state: DesignState; busy: boolean }>();
const emit = defineEmits<{ action: [action: DesignAction] }>();
const { t, te } = useI18n();
// 独立深拷贝隔离字段、类别及映射数组；保存前始终只是页面草稿。
const draft = ref<DesignConfig>(utils.cloneDeep(props.state.config));
const ownerAccepted = ref(false);
// 仅保存页面预览选择，不向配置或模拟 API 写入样本导航状态。
const trialSampleId = ref("");

/** 仅在已保存配置实际变化时回填，任务或试跑更新不覆盖本地编辑。 */
watch(
  () => props.state.config,
  (config, previous) => {
    // 父级整体刷新可能只改变任务状态，内容相同时必须保留未保存草稿。
    if (!utils.isEqual(config, previous)) draft.value = utils.cloneDeep(config);
  },
  { deep: true },
);
/** 草稿或试跑变化均撤销本地勾选，避免自动确认另一版模拟结果。 */
watch(
  [draft, () => props.state.trial],
  () => {
    ownerAccepted.value = false;
  },
  { deep: true },
);
/**
 * 比较本地草稿与保存快照，控制旧试跑能否被使用。
 * 不自行生成业务指纹或配置版本，父级仍是状态事实来源。
 */
const dirty = computed(() => !utils.isEqual(draft.value, props.state.config));
/** 图片与视频分批单位不同，模板通过派生标志切换。 */
const isVideo = computed(() => draft.value.inputMode !== "image");
/** 切片参数只对片段模式开放，逐帧模式不会假装运行追踪。 */
const isClips = computed(() => draft.value.inputMode === "clips");
/** 模式选项始终使用固定契约值，显示文本由语言包提供。 */
const inputModes = computed(() =>
  (["image", "frames", "clips"] as const).map((value) => ({
    value,
    label: t(`multimodal.config.${value}`),
  })),
);
/** 模拟数据集不伪造计数或实时加载状态。 */
const datasetOptions = computed(() => [
  {
    value: isVideo.value ? "video-demo" : "image-demo",
    label: t(
      isVideo.value
        ? "multimodal.config.videoDataset"
        : "multimodal.config.imageDataset",
    ),
  },
]);
/**
 * 输入方式与模拟数据集联动，首次进入视频采用1秒/10秒策略。
 * 逐帧和片段间切换保留用户参数，不改变原视频分批规则。
 */
const inputMode = computed({
  get: () => draft.value.inputMode,
  set: (value: InputMode) => {
    const firstVideo = draft.value.inputMode === "image" && value !== "image";
    draft.value = {
      ...draft.value,
      inputMode: value,
      datasetId: value === "image" ? "image-demo" : "video-demo",
      frameInterval: firstVideo ? 1 : draft.value.frameInterval,
      clipDuration: firstVideo ? 10 : draft.value.clipDuration,
    };
  },
});
/**
 * 将模型模拟元数据与当前输入、工具、片段要求比较为界面提示。
 * @returns 可直接展示的不匹配原因；空数组只表示模拟配置匹配。
 */
function modelIssues(model: ModelOption): string[] {
  const issues: string[] = [];
  // 输入方式不受支持时，不能通过工具兼容掩盖输入不匹配。
  if (!model.modes.includes(draft.value.inputMode))
    issues.push(t("multimodal.config.missingMode"));
  const missingTools = draft.value.tools.filter(
    (tool) => !model.tools.includes(tool),
  );
  // 空间输出要求逐个工具匹配，避免静默降低已选规范。
  if (missingTools.length)
    issues.push(
      t("multimodal.config.missingTools", {
        tools: missingTools
          .map((tool) => t(`multimodal.config.${tool}`))
          .join("、"),
      }),
    );
  // 片段模式要求片段内身份关联，逐帧和图片无需追踪能力。
  if (isClips.value && !model.tracking)
    issues.push(t("multimodal.config.missingTracking"));
  // 容量只作样例参数提示；抽帧及边界归属的正式校验由父级负责。
  if (
    isClips.value &&
    draft.value.frameInterval > 0 &&
    Math.ceil(draft.value.clipDuration / draft.value.frameInterval) >
      model.maxFrames
  )
    issues.push(t("multimodal.config.missingCapacity"));
  return issues;
}
/** 不匹配选项保留可见并禁选；当前值不被静默替换。 */
const modelOptions = computed(() =>
  props.state.models.map((model) => {
    const issues = modelIssues(model);
    return {
      value: model.id,
      label: issues.length
        ? `${model.name} · ${t("multimodal.config.modelIncompatible", { reason: issues.join("；") })}`
        : model.name,
      disabled: issues.length > 0,
    };
  }),
);
/** 当前模型详情与下拉使用同一份能力信息。 */
const selectedModel = computed(() =>
  props.state.models.find((model) => model.id === draft.value.modelId),
);
/** 缺少模型与能力不足均阻止提交，而不是自动换模型。 */
const modelWarning = computed(() =>
  selectedModel.value
    ? modelIssues(selectedModel.value).join("；")
    : t("multimodal.config.modelMissing"),
);
/** 支持范围明确标记模拟，避免被误读为生产服务承诺。 */
const modelSummary = computed(() =>
  selectedModel.value
    ? t("multimodal.config.modelSupports", {
        modes: selectedModel.value.modes
          .map((mode) => t(`multimodal.config.${mode}`))
          .join("、"),
        tools: selectedModel.value.tools
          .map((tool) => t(`multimodal.config.${tool}`))
          .join("、"),
      })
    : "",
);
/**
 * 来源失效或未精确对齐时禁止提交，具体原因由子面板展示。
 * 不自动取消继承、改作参考或以最近帧代替精确对齐。
 */
const sourceBlocked = computed(() =>
  [draft.value.inheritSourceId, draft.value.referenceSourceId]
    .filter(Boolean)
    .some((id) => {
      const source = props.state.sources.find((item) => item.id === id);
      return !source || source.status !== "published" || !source.aligned;
    }),
);
/** 审核级数的展示只创建输入行，不在子组件决定审核流程。 */
const reviewerRows = computed(() =>
  Array.from(
    { length: Math.max(0, draft.value.reviewLevels || 0) },
    (_value, index) => ({
      index,
      label: t("multimodal.config.reviewer", { level: index + 1 }),
      value: draft.value.reviewers[index] ?? "",
    }),
  ),
);
/** 层级编辑使用新数组，减少层级时仅去掉不再参与的审核人员。 */
const reviewLevels = computed({
  get: () => draft.value.reviewLevels,
  set: (value: number | null) => {
    const levels = value ?? 1;
    draft.value = {
      ...draft.value,
      reviewLevels: levels,
      reviewers: Array.from(
        { length: levels },
        (_value, index) => draft.value.reviewers[index] ?? "",
      ),
    };
  },
});
/**
 * 必填门禁处理空白名称、提示词和成员，避免无效试跑入口。
 * 字段规范及映射等完整业务校验继续由父级执行并返回问题。
 */
const incomplete = computed(
  () =>
    !draft.value.projectName.trim() ||
    !draft.value.prompt.trim() ||
    !draft.value.owner.trim() ||
    !draft.value.annotator.trim() ||
    draft.value.reviewLevels < 1 ||
    reviewerRows.value.some((row) => !row.value.trim()),
);
/** 保存与试跑共用来源、能力门禁，避免不对齐来源绕过页面提示。 */
const configBlocked = computed(
  () =>
    props.busy ||
    sourceBlocked.value ||
    Boolean(modelWarning.value) ||
    incomplete.value,
);
/** 草稿不可使用保存版本的试跑；即使父级保留旧结果也不可继续确认。 */
const trialDisabled = computed(() => dirty.value || configBlocked.value);
/** 试跑问题为零才允许确认，问题内容直接展示父级结果。 */
const confirmDisabled = computed(
  () =>
    trialDisabled.value ||
    !props.state.trial ||
    props.state.trial.confirmed ||
    Boolean(props.state.trial.issues.length) ||
    !ownerAccepted.value,
);
/** 状态由父级试跑和草稿门禁派生，不在组件制造通过结果。 */
const trialMessage = computed(() => {
  // 未保存草稿优先提示失效，不显示旧版本的通过状态。
  if (dirty.value) return t("multimodal.config.trialDirty");
  const trial = props.state.trial;
  // 尚无结果时引导首次试跑，不将空结果视为成功。
  if (!trial) return t("multimodal.config.trialEmpty");
  // 结构问题必须修复，负责人不能跳过校验强行确认。
  if (trial.issues.length)
    return t("multimodal.config.trialIssues", { count: trial.issues.length });
  return t(
    trial.confirmed
      ? "multimodal.config.trialConfirmed"
      : "multimodal.config.trialPassed",
  );
});
/** 颜色只表达模拟状态，语义输出始终标注模拟。 */
const trialStatus = computed(() =>
  dirty.value
    ? "warning"
    : props.state.trial?.issues.length
      ? "error"
      : props.state.trial
        ? "success"
        : "info",
);
/** 历史输出在草稿修改后隐藏，防止被误认为当前草稿结果。 */
const visibleTrial = computed(() => (dirty.value ? null : props.state.trial));
/** 可选代表样本来自父级本次试跑；兼容旧快照缺少 samples 的情况。 */
const trialSamples = computed(() => visibleTrial.value?.samples ?? []);
/** 默认展示首样本；已选样本不再存在时回退首项，不补造结果。 */
const trialSample = computed(
  () =>
    trialSamples.value.find((sample) => sample.id === trialSampleId.value) ??
    trialSamples.value[0] ??
    null,
);
/** 候选标签只显示实际样本名称，图形与语义始终读取同一选中样本。 */
const trialSampleOptions = computed(() =>
  trialSamples.value.map((sample) => ({
    value: sample.id,
    label: sample.name,
  })),
);
/** 空白语义仍是本样本的输出，不能用试跑摘要替代失败或无效内容。 */
const trialSemantic = computed(() =>
  trialSample.value
    ? trialSample.value.semantic
    : (visibleTrial.value?.semantic ?? ""),
);
/** 工具仅为 Canvas 的必填展示参数，预览包裹始终阻止交互。 */
const trialTool = computed(() => props.state.config.tools[0] ?? "rectangle");
/** 对辅助技术提供只读图形说明，内部可编辑画布通过 inert 从焦点顺序移除。 */
const trialPreviewLabel = computed(() =>
  t("multimodal.config.trialPreviewLabel", {
    name: trialSample.value?.name ?? "",
    count: trialSample.value?.objects.length ?? 0,
  }),
);
/** 新配置的试跑不沿用旧配置中的样本选择。 */
watch(
  () => props.state.trial?.fingerprint,
  () => {
    trialSampleId.value = "";
  },
);

/** 单选事件只接受本次返回的样本 ID，不把 Select 数组或数字写进选择状态。 */
function handleTrialSampleChange(value: unknown): void {
  // 不存在的标识和宽泛组件事件都不能把图形、语义切换到不同的结果。
  if (
    typeof value === "string" &&
    trialSamples.value.some((sample) => sample.id === value)
  )
    trialSampleId.value = value;
}
/**
 * 预览按保存规范的零起始索引连接骨骼，避免 Canvas 默认相邻连线误导验收。
 * 只转换当前对象的实际点坐标为 SVG 线段，不补点、不修改试跑对象。
 */
function trialSkeletonLines(object: AnnotationObject) {
  return props.state.config.skeletonEdges
    .split(/[,，]/)
    .flatMap((edge, index) => {
      const match = edge.trim().match(/^(\d+)-(\d+)$/);
      // 不合法或缺失端点的连接留给试跑校验提示，不用零坐标伪造连线。
      if (!match) return [];
      const first = object.points[Number(match[1])];
      const last = object.points[Number(match[2])];
      return first && last
        ? [{ id: index, x1: first[0], y1: first[1], x2: last[0], y2: last[1] }]
        : [];
    });
}
/** 父级返回校验键，先翻译再展示；未知问题保留原始细节供定位。 */
const trialIssuesDisplay = computed(() =>
  (visibleTrial.value?.issues ?? []).map((issue) => {
    const key = `multimodal.config.issues.${issue}`;
    return te(key) ? t(key) : t("multimodal.config.unknownIssue", { issue });
  }),
);
/** 已确认结果无需再次显示可勾选的负责人确认。 */
const showConfirmation = computed(() =>
  Boolean(
    visibleTrial.value &&
      !visibleTrial.value.confirmed &&
      !visibleTrial.value.issues.length,
  ),
);

/**
 * 按级别更新审核人员；初始列表不足时补齐该级别的编辑槽位。
 * 不改变业务授权，也不创建真实成员或审核记录。
 */
function handleReviewerChange(index: number, value: string): void {
  draft.value = {
    ...draft.value,
    reviewers: Array.from(
      { length: draft.value.reviewLevels },
      (_reviewer, row) =>
        row === index ? value : (draft.value.reviewers[row] ?? ""),
    ),
  };
}
/**
 * 将独立配置快照交给父级保存，不乐观覆盖已保存状态。
 * 父级保存失败时 props 保持原值，用户草稿和未保存提示仍保留。
 */
function handleSave(): void {
  // busy 和门禁同时保护键盘触发或重复事件。
  if (configBlocked.value) return;
  emit("action", { type: "save-config", config: utils.cloneDeep(draft.value) });
}
/** 试跑仅作用于已保存配置，模拟 API 完全由父级编排。 */
function handleTrial(): void {
  // 草稿未保存时不可沿用旧试跑，即使按钮事件被重复触发。
  if (trialDisabled.value) return;
  emit("action", { type: "trial" });
}
/** 确认只发送固定 action，负责人身份及版本校验由父级负责。 */
function handleConfirmTrial(): void {
  // 必须明确勾选且校验通过，不能确认旧配置或有问题的试跑。
  if (confirmDisabled.value) return;
  emit("action", { type: "confirm-trial" });
}
</script>

<template>
  <DmAppFormPageShell class="configuration-panel" :aria-busy="busy">
    <header class="app-form-header">
      <div class="flex-between flex-wrap gap-12 m-b-8">
        <h2 class="font-xl m-0">{{ t("multimodal.config.title") }}</h2>
        <div class="items-center flex-wrap gap-8">
          <a-tag color="blue">{{
            t("multimodal.config.version", { version: state.configVersion })
          }}</a-tag>
          <a-tag v-if="dirty" color="orange">{{
            t("multimodal.config.unsaved")
          }}</a-tag>
          <span v-else class="cp-hint font-sm">{{
            t("multimodal.config.saved")
          }}</span>
        </div>
      </div>
      <p class="cp-hint font-sm m-0">{{ t("multimodal.config.subtitle") }}</p>
    </header>
    <a-alert
      class="m-b-24"
      type="info"
      show-icon
      :message="t('multimodal.config.mockNotice')"
    />
    <!-- 单一纵向表单沿用公共布局壳，保存按钮固定在底部操作栏。 -->
    <a-form
      class="app-form-page-form cp-form"
      layout="vertical"
      :disabled="busy"
    >
      <fieldset class="cp-fieldset" :disabled="busy" :inert="busy || undefined">
        <section class="cp-section pd-24 m-b-20">
          <h3 class="font-md m-b-8">
            {{ t("multimodal.config.basicsTitle") }}
          </h3>
          <p class="cp-hint font-sm m-b-20">
            {{ t("multimodal.config.basicsHint") }}
          </p>
          <a-form-item :label="t('multimodal.config.projectName')" required>
            <a-input
              v-model:value="draft.projectName"
              :placeholder="t('multimodal.config.projectPlaceholder')"
            />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.inputMode')" required>
            <a-select v-model:value="inputMode" :options="inputModes" />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.dataset')" required>
            <a-select
              v-model:value="draft.datasetId"
              :options="datasetOptions"
            />
          </a-form-item>
          <a-form-item
            v-if="!isVideo"
            :label="t('multimodal.config.batchSize')"
            :extra="t('multimodal.config.batchHint')"
            required
          >
            <a-input-number
              v-model:value="draft.batchSize"
              :min="1"
              :precision="0"
              class="w-full"
            />
          </a-form-item>
          <!-- 视频按原视频成批，片段长度不会被误当成审核批次。 -->
          <template v-else>
            <p class="cp-hint font-sm m-b-16">
              {{ t("multimodal.config.videoBatch") }}
            </p>
            <a-form-item :label="t('multimodal.config.frameInterval')" required>
              <a-input-number
                v-model:value="draft.frameInterval"
                :min="0.1"
                :step="0.1"
                class="w-full"
              />
            </a-form-item>
            <a-form-item
              v-if="isClips"
              :label="t('multimodal.config.clipDuration')"
              required
            >
              <a-input-number
                v-model:value="draft.clipDuration"
                :min="0.1"
                :step="1"
                class="w-full"
              />
            </a-form-item>
            <p class="cp-hint font-sm m-0">
              {{ t("multimodal.config.videoHint") }}
            </p>
          </template>
        </section>
        <section class="cp-section pd-24 m-b-20">
          <h3 class="font-md m-b-8">{{ t("multimodal.config.modelTitle") }}</h3>
          <p class="cp-hint font-sm m-b-20">
            {{ t("multimodal.config.modelHint") }}
          </p>
          <a-form-item :label="t('multimodal.config.model')" required>
            <a-select
              v-model:value="draft.modelId"
              :options="modelOptions"
              :placeholder="t('multimodal.config.modelPlaceholder')"
            />
          </a-form-item>
          <!-- 不匹配模型保留当前选择并给原因，不静默改换模型。 -->
          <a-alert
            v-if="modelWarning"
            class="m-b-16"
            type="warning"
            show-icon
            :message="modelWarning"
          />
          <div v-if="selectedModel" class="cp-model pd-16 m-b-20">
            <a-tag v-if="!modelWarning" color="green">{{
              t("multimodal.config.modelCompatible")
            }}</a-tag>
            <p class="cp-hint font-sm m-t-8 m-b-8">{{ modelSummary }}</p>
            <p class="cp-hint font-sm m-0">
              {{
                t("multimodal.config.modelCapacity", {
                  count: selectedModel.maxFrames,
                })
              }}
            </p>
          </div>
          <a-form-item
            :label="t('multimodal.config.prompt')"
            :extra="t('multimodal.config.promptHint')"
            required
          >
            <a-textarea
              v-model:value="draft.prompt"
              :auto-size="{ minRows: 4, maxRows: 10 }"
              :placeholder="t('multimodal.config.promptPlaceholder')"
            />
          </a-form-item>
        </section>
        <section class="cp-section pd-24 m-b-20">
          <h3 class="font-md m-b-8">
            {{ t("multimodal.config.outputTitle") }}
          </h3>
          <p class="cp-hint font-sm m-b-20">
            {{ t("multimodal.config.outputHint") }}
          </p>
          <OutputSchemaEditor v-model="draft" />
        </section>
        <section class="cp-section pd-24 m-b-20">
          <h3 class="font-md m-b-8">
            {{ t("multimodal.config.sourcesTitle") }}
          </h3>
          <p class="cp-hint font-sm m-b-20">
            {{ t("multimodal.config.sourcesHint") }}
          </p>
          <SourceMappingPanel v-model="draft" :sources="state.sources" />
        </section>
        <section class="cp-section pd-24 m-b-20">
          <h3 class="font-md m-b-8">{{ t("multimodal.config.teamTitle") }}</h3>
          <p class="cp-hint font-sm m-b-20">
            {{ t("multimodal.config.teamHint") }}
          </p>
          <a-form-item :label="t('multimodal.config.owner')" required>
            <a-input
              v-model:value="draft.owner"
              :placeholder="t('multimodal.config.memberPlaceholder')"
            />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.annotator')" required>
            <a-input
              v-model:value="draft.annotator"
              :placeholder="t('multimodal.config.memberPlaceholder')"
            />
          </a-form-item>
          <a-form-item :label="t('multimodal.config.reviewLevels')" required>
            <a-input-number
              v-model:value="reviewLevels"
              :min="1"
              :max="5"
              :precision="0"
              class="w-full"
            />
          </a-form-item>
          <!-- 审核人员逐级填写，层级不作为模板内业务判断。 -->
          <a-form-item
            v-for="row in reviewerRows"
            :key="row.index"
            :label="row.label"
            required
          >
            <a-input
              :value="row.value"
              :placeholder="t('multimodal.config.memberPlaceholder')"
              @update:value="handleReviewerChange(row.index, $event)"
            />
          </a-form-item>
          <p class="cp-hint font-sm m-0">
            {{ t("multimodal.config.reviewHint") }}
          </p>
        </section>
      </fieldset>
      <section class="cp-section pd-24 m-b-20">
        <div class="flex-between flex-wrap gap-12 m-b-8">
          <h3 class="font-md m-0">{{ t("multimodal.config.trialTitle") }}</h3>
          <a-button :disabled="trialDisabled" @click="handleTrial">{{
            t("multimodal.config.trial")
          }}</a-button>
        </div>
        <p class="cp-hint font-sm m-b-16">
          {{ t("multimodal.config.trialHint") }}
        </p>
        <a-alert :type="trialStatus" :message="trialMessage" show-icon />
        <!-- 旧版本输出不用于验证新草稿；父级返回的原始问题完整展示。 -->
        <div v-if="visibleTrial" class="m-t-16">
          <ul
            v-if="visibleTrial.issues.length"
            class="cp-issues font-sm m-b-16"
          >
            <li v-for="(issue, index) in trialIssuesDisplay" :key="index">
              {{ issue }}
            </li>
          </ul>
          <!-- 图形、素材和语义来自同一试跑样本；切换只影响页面预览。 -->
          <template v-if="trialSample">
            <a-form-item
              :label="
                t('multimodal.config.trialSample', {
                  count: trialSamples.length,
                })
              "
            >
              <a-select
                :value="trialSample.id"
                :options="trialSampleOptions"
                :disabled="busy"
                @update:value="handleTrialSampleChange"
              />
            </a-form-item>
            <figure
              class="cp-trial-preview m-0 m-b-16"
              role="img"
              :aria-label="trialPreviewLabel"
            >
              <figcaption class="cp-hint font-sm m-b-8">
                {{ t("multimodal.config.trialPreviewReadonly") }}
              </figcaption>
              <!-- Canvas 无 readonly prop：inert 阻止键盘/焦点，指针包裹阻止拖绘。 -->
              <div class="cp-canvas-readonly" inert aria-hidden="true">
                <AnnotationCanvas
                  :key="trialSample.id"
                  :image="trialSample.image"
                  :objects="trialSample.objects"
                  selected-id=""
                  :tool="trialTool"
                >
                  <template #skeleton="{ object }">
                    <g>
                      <line
                        v-for="line in trialSkeletonLines(object)"
                        :key="line.id"
                        :x1="line.x1"
                        :y1="line.y1"
                        :x2="line.x2"
                        :y2="line.y2"
                      />
                    </g>
                  </template>
                </AnnotationCanvas>
              </div>
            </figure>
            <p
              v-if="!trialSample.objects.length"
              class="cp-hint font-sm m-b-16"
            >
              {{ t("multimodal.config.trialNoObjects") }}
            </p>
          </template>
          <p v-else class="cp-hint font-sm m-b-16">
            {{ t("multimodal.config.trialNoSamples") }}
          </p>
          <h4 class="font-sm m-b-8">
            {{ t("multimodal.config.trialOutput") }}
          </h4>
          <!-- 空白样本输出不回退摘要，防止把校验失败样本误显示为有效语义。 -->
          <pre class="cp-output font-sm pd-16 m-b-16">{{
            trialSemantic || t("multimodal.config.trialNoSemantic")
          }}</pre>
          <div v-if="showConfirmation" class="flex-column gap-12">
            <a-checkbox
              v-model:checked="ownerAccepted"
              :disabled="trialDisabled"
              >{{
                t("multimodal.config.confirmation", { owner: draft.owner })
              }}</a-checkbox
            >
            <a-button
              class="cp-confirm"
              :disabled="confirmDisabled"
              @click="handleConfirmTrial"
              >{{ t("multimodal.config.confirmTrial") }}</a-button
            >
          </div>
        </div>
      </section>
    </a-form>
    <template #actions>
      <a-button
        type="primary"
        :loading="busy"
        :disabled="configBlocked"
        @click="handleSave"
        >{{ t("multimodal.config.save") }}</a-button
      >
      <span class="cp-footer-hint cp-hint font-sm">{{
        t(
          incomplete
            ? "multimodal.config.incomplete"
            : "multimodal.config.saveHint",
        )
      }}</span>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped lang="less">
/* 复用表单壳的内部滚动和底栏，只为配置分区补充业务样式。 */
.configuration-panel {
  min-height: 0;
}
.cp-hint {
  color: var(--dm-text-3);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.cp-fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.cp-section {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
/* 表单壳已有单字段限宽，分区保持可读的纵向节奏。 */
.cp-form {
  max-width: 100%;
}
.cp-model {
  border-radius: 6px;
  background: var(--dm-bg-layout);
  overflow-wrap: anywhere;
}
.cp-output {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-layout);
  color: var(--dm-text);
  font-family: inherit;
}
/* 包裹层屏蔽指针命中，避免只读试跑预览出现可拖拽的交互暗示。 */
.cp-trial-preview {
  cursor: default;
}
.cp-canvas-readonly {
  pointer-events: none;
}
.cp-issues {
  color: var(--dm-error);
  overflow-wrap: anywhere;
}
.cp-confirm {
  align-self: flex-start;
}
/* 共享表单壳历史标签色为浅色常量，此处局部使用主题变量兼容深色。 */
.configuration-panel :deep(.app-form-page-form .ant-form-item-label > label) {
  color: var(--dm-text);
}
/* 内容编辑器的多列表单需要分区全宽，普通字段仍保留公共的400px限制。 */
.configuration-panel
  :deep(.output-schema-editor .ant-form-item-control-input-content),
.configuration-panel
  :deep(.source-mapping-panel .ant-form-item-control-input-content) {
  width: 100%;
  max-width: 100%;
}
/* 固定操作条在窄屏保留保存按钮，说明在内容区已有完整呈现。 */
@media (max-width: 640px) {
  .cp-footer-hint {
    display: none;
  }
  .cp-section {
    padding: 16px;
  }
}
</style>
