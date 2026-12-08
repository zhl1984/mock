<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  CaretDownOutlined,
  CaretRightOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { hasDerivedGeometry } from "../centerLine";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";
import AnnotationObjectToolIcon from "./AnnotationObjectToolIcon.vue";
import AnnotationPanelHeader from "./AnnotationPanelHeader.vue";
import type {
  CheckboxChangeEvent,
  CheckboxValueType,
} from "ant-design-vue/es/checkbox/interface";
import type { RadioChangeEvent } from "ant-design-vue/es/radio/interface";
import type { SelectValue } from "ant-design-vue/es/select";

import type {
  AnnotationChoiceField,
  AnnotationChoiceValue,
  ImageAnnotationResult,
  SkeletonPointState,
} from "../types";
import AnnotationSkeletonPointInfo from "./AnnotationSkeletonPointInfo.vue";
import {
  annotationObjectName,
  isAnnotationObjectNameMissing,
} from "../validation";
import {
  createDefaultAnnotationAttributes,
  createDefaultEnvironmentAttributes,
  createDefaultRoadAttributes,
  environmentAttributeKeys,
  environmentAttributeOptions,
  helmetOptions,
  maskOptions,
  occlusionOptions,
  openDoorOptions,
  roadAttributeKeys,
  roadAttributeOptions,
} from "../annotationAttributes";
import type {
  ImageAnnotationEnvironmentKey,
  ImageAnnotationRoadKey,
  ImageAnnotationHelmet,
  ImageAnnotationMask,
  ImageAnnotationOcclusion,
  ImageAnnotationOpenDoor,
} from "../annotationAttributes";

const props = defineProps<{
  result: ImageAnnotationResult;
  baselines?: readonly ImageAnnotationResult[];
  labelOptions: string[];
  choiceFields?: readonly AnnotationChoiceField[];
  light?: boolean;
  isGlobalTag?: boolean;
  isQualityMode?: boolean;
  readonly?: boolean;
  showQualityCommentAction?: boolean;
  hideObjectCommentEditor?: boolean;
  qualityComment?: {
    reason: string;
    type: "must-fix" | "suggestion";
  };
  storageBusy?: boolean;
  requiredObjectName?: boolean;
  showAttributeSync?: boolean;
  showTrackId?: boolean;
  attributeSyncDisabled?: boolean;
}>();

const emit = defineEmits<{
  dragStart: [event: PointerEvent];
  close: [];
  attributeSync: [];
  qualityComment: [];
  qualityCommentUpdate: [patch: Partial<QualityCommentDraft>];
  qualityCommentSave: [];
  update: [patch: Partial<ImageAnnotationResult>];
  baselineVisibilityChange: [id: string];
}>();
const { t } = useI18n();
const { getColor } = useAnnotationLabelColors();
// Submission locks attributes independently from review comment controls.
const attributesReadonly = computed(
  () => props.readonly || props.isQualityMode || props.storageBusy,
);
/** 方位或距离改变时提交配置，让工作台按基线重算。 */
function updateSingleCenterLine(
  patch: Partial<
    Pick<
      NonNullable<ImageAnnotationResult["singleCenterLineSource"]>,
      "side" | "distance"
    >
  >,
): void {
  const source = props.result.singleCenterLineSource;
  if (!source || attributesReadonly.value) return;
  emit("update", { singleCenterLineSource: { ...source, ...patch } });
}

/** 清空输入时保留当前距离，有限非负值才提交。 */
function handleCenterLineDistance(value: number | string | null): void {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0)
    updateSingleCenterLine({ distance: value });
}
// 下拉挂在 body，显式传递主题，避免依赖属性卡片的祖先选择器。
const labelDropdownClass = computed(() =>
  props.light
    ? "iaw-property-select-dropdown iaw-property-select-dropdown--light font-base"
    : "iaw-property-select-dropdown font-base",
);

type QualityCommentDraft = {
  reason: string;
  type: "must-fix" | "suggestion";
};

// 属性选择项独立使用黑色主题，其他按钮和标签颜色不受影响。
const optionTheme = {
  token: {
    colorPrimary: "#000000",
    colorPrimaryHover: "#000000",
    colorPrimaryActive: "#000000",
  },
};
const label = ref(props.result.label);
const occlusion = ref<ImageAnnotationOcclusion>(
  props.result.occlusion ?? occlusionOptions[0],
);
const licensePlate = ref(props.result.licensePlate ?? "");
const openDoors = ref<ImageAnnotationOpenDoor[]>([
  ...(props.result.openDoors ?? []),
]);
const wearsMask = ref<ImageAnnotationMask>(
  props.result.wearsMask ?? maskOptions[0],
);
const wearsHelmet = ref<ImageAnnotationHelmet>(
  props.result.wearsHelmet ?? helmetOptions[0],
);
const labelName = ref(annotationObjectName(props.result));
// 使用与异常列表及提交相同的规则，清空立即红框，撤销恢复也同步清除错误。
const objectNameMissing = computed(
  () =>
    Boolean(props.requiredObjectName) &&
    isAnnotationObjectNameMissing({
      ...props.result,
      labelName: labelName.value,
    }),
);
const isCar = computed(() => label.value === "小轿车");
const isPedestrian = computed(() => label.value === "行人");
const isMotorcycle = computed(() => label.value === "摩托车");
// 保留旧全局 ID，使已有快照和当前选中对象在更名后继续关联。
const isEnvironment = computed(
  () => props.isGlobalTag && props.result.id === "global-weather",
);
const isRoad = computed(
  () => props.isGlobalTag && props.result.id === "global-event",
);
const roadFields = computed(() => {
  const values = createDefaultRoadAttributes(props.result);
  return roadAttributeKeys.map((key) => ({
    key,
    title: t(`imageAnnotationWorkbench.road.${key}.title`),
    value: values[key],
    options: roadAttributeOptions[key].map((value, index) => ({
      value,
      label: t(`imageAnnotationWorkbench.road.${key}.options.${index}`),
    })),
  }));
});
const environmentFields = computed(() => {
  const values = createDefaultEnvironmentAttributes(props.result);
  return environmentAttributeKeys.map((key) => ({
    key,
    title: t(`imageAnnotationWorkbench.environment.${key}.title`),
    value: values[key],
    options: environmentAttributeOptions[key].map((value, index) => ({
      value,
      label: t(`imageAnnotationWorkbench.environment.${key}.options.${index}`),
    })),
  }));
});
const qualityOpinion = ref("");
const qualityCommentType = ref<QualityCommentDraft["type"]>("must-fix");

/** 骨骼点状态只更新当前对象属性；审核及保存中不接受写入。 */
function handleSkeletonPointStatesChange(
  skeletonPointStates: Record<string, SkeletonPointState>,
): void {
  if (
    attributesReadonly.value ||
    props.storageBusy ||
    props.result.shape !== "skeleton"
  )
    return;
  emit("update", { skeletonPointStates });
}

/** 对象属性经切换、撤回或恢复后，同步详情表单的受控字段。 */
watch(
  () => props.result,
  () => {
    label.value = props.result.label;
    occlusion.value = props.result.occlusion ?? occlusionOptions[0];
    licensePlate.value = props.result.licensePlate ?? "";
    openDoors.value = [...(props.result.openDoors ?? [])];
    wearsMask.value = props.result.wearsMask ?? maskOptions[0];
    wearsHelmet.value = props.result.wearsHelmet ?? helmetOptions[0];
    labelName.value = annotationObjectName(props.result);
  },
  { deep: true },
);

/** 审核对象切换时同步批注草稿，避免不同对象沿用相同输入。 */
watch(
  () => props.qualityComment,
  (comment) => {
    qualityOpinion.value = comment?.reason ?? "";
    qualityCommentType.value = comment?.type ?? "must-fix";
  },
  { immediate: true, deep: true },
);

/** 标签类型切换会同步更新当前标注对象的标签分组。 */
function handleLabelChange(value: SelectValue): void {
  if (
    hasDerivedGeometry(props.result) ||
    typeof value !== "string" ||
    attributesReadonly.value ||
    props.isGlobalTag ||
    value === label.value
  )
    return;
  if (props.choiceFields) {
    label.value = value;
    emit("update", { label: value });
    return;
  }
  const defaults = createDefaultAnnotationAttributes(value);
  label.value = value;
  occlusion.value = defaults.occlusion;
  licensePlate.value = defaults.licensePlate ?? "";
  openDoors.value = [...(defaults.openDoors ?? [])];
  wearsMask.value = defaults.wearsMask ?? maskOptions[0];
  wearsHelmet.value = defaults.wearsHelmet ?? helmetOptions[0];
  emit("update", {
    label: value,
    ...defaults,
    licensePlate: defaults.licensePlate,
    openDoors: defaults.openDoors,
    wearsMask: defaults.wearsMask,
    wearsHelmet: defaults.wearsHelmet,
  });
}

/** 只接受当前类别配置中的单个枚举值。 */
function handleChoiceChange(
  field: AnnotationChoiceField,
  event: RadioChangeEvent,
  subLineIndex?: number,
): void {
  const value = event.target.value;
  if (
    attributesReadonly.value ||
    typeof value !== "string" ||
    !field.options.includes(value)
  )
    return;
  updateChoice(field.key, value, subLineIndex);
}

/** 复选组按当前字段的选项保存独立的值列表。 */
function handleMultipleChoiceChange(
  field: AnnotationChoiceField,
  values: CheckboxValueType[],
  subLineIndex?: number,
): void {
  if (attributesReadonly.value) return;
  updateChoice(
    field.key,
    field.options.filter((option) => values.includes(option)),
    subLineIndex,
  );
}

function updateChoice(
  key: string,
  value: AnnotationChoiceValue,
  subLineIndex?: number,
): void {
  if (subLineIndex !== undefined) {
    emit("update", {
      subLines: props.result.subLines?.map((segment, index) =>
        index === subLineIndex
          ? {
              ...segment,
              choiceAttributes: { ...segment.choiceAttributes, [key]: value },
            }
          : segment,
      ),
    });
    return;
  }
  emit("update", {
    choiceAttributes: {
      ...props.result.choiceAttributes,
      [key]: value,
    },
  });
}

const collapsedSubLines = ref(new Set<number>());

// 切换对象或重新分段时，各子线恢复为展开状态。
watch(
  [
    () => props.result.id,
    () => props.result.label,
    () => props.result.subLines?.length,
  ],
  () => collapsedSubLines.value.clear(),
);

/** 切换指定子线的显示状态，保留其属性值。 */
function handleSubLineToggle(index?: number): void {
  if (index === undefined) return;
  if (!collapsedSubLines.value.delete(index))
    collapsedSubLines.value.add(index);
}

/** 未填写的复选组以空数组渲染，单选沿用原字符串。 */
const choiceSections = computed(() => {
  const fields = props.choiceFields ?? [];
  const subLines = props.result.subLines;
  const group = (
    fields: readonly AnnotationChoiceField[],
    values: ImageAnnotationResult["choiceAttributes"],
    title?: string,
    subLineIndex?: number,
  ) => ({
    title,
    subLineIndex,
    expanded:
      subLineIndex === undefined || !collapsedSubLines.value.has(subLineIndex),
    fields: fields.map((field) => {
      const value = values?.[field.key];
      return {
        ...field,
        checked: Array.isArray(value) ? value : [],
        selected: typeof value === "string" ? value : undefined,
      };
    }),
  });
  // 未分割时所有字段沿用模板定义的顺序与同一份对象属性。
  if (!subLines?.length) return [group(fields, props.result.choiceAttributes)];
  const subLineFields = fields.filter((field) => field.scope === "subLine");
  return [
    group(
      fields.filter((field) => field.scope !== "subLine"),
      props.result.choiceAttributes,
    ),
    ...subLines.map((segment, index) =>
      group(subLineFields, segment.choiceAttributes, `子线${index + 1}`, index),
    ),
  ];
});
/** 保留空名称草稿以供保存和修复，2D全局对象同样允许编辑；审核模式保持只读。 */
function handleLabelNameChange(value: string): void {
  if (
    attributesReadonly.value ||
    (props.isGlobalTag && !props.requiredObjectName)
  )
    return;
  labelName.value = value;
  emit("update", { labelName: value });
}
/** 统一处理输入框原生 change 事件，避免在模板中写类型断言。 */
function getInputValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}
/** 统一读取复选框状态，供模板事件调用。 */
function getCheckedValue(event: CheckboxChangeEvent): boolean {
  return Boolean(event.target.checked);
}
/** 更新车牌号，并保留用户主动清空的输入。 */
function handleLicensePlateChange(value: string): void {
  if (attributesReadonly.value) return;
  licensePlate.value = value;
  emit("update", { licensePlate: value });
}
/** 更新遮挡程度单选属性。 */
function handleOcclusionChange(event: RadioChangeEvent): void {
  if (attributesReadonly.value) return;
  const value = String(event.target.value);
  if (!occlusionOptions.includes(value as ImageAnnotationOcclusion)) return;
  occlusion.value = value as ImageAnnotationOcclusion;
  emit("update", { occlusion: occlusion.value });
}
/** 环境字段独立更新；审核模式与其他全局标签均不接受属性写入。 */
function handleEnvironmentChange(
  key: ImageAnnotationEnvironmentKey,
  event: RadioChangeEvent,
): void {
  if (!isEnvironment.value || attributesReadonly.value) return;
  const value = String(event.target.value);
  if (!environmentAttributeOptions[key].some((option) => option === value))
    return;
  emit("update", { [key]: value });
}
/** 道路单选只更新对应字段，不影响同一样本的环境数据。 */
function handleRoadChange(
  key: ImageAnnotationRoadKey,
  event: RadioChangeEvent,
): void {
  if (!isRoad.value || attributesReadonly.value) return;
  const value = String(event.target.value);
  if (!roadAttributeOptions[key].some((option) => option === value)) return;
  emit("update", { [key]: value });
}
/** 车道数允许留空，仅接受正整数；审核模式禁止写入。 */
function handleLaneCountChange(value: number | string | null): void {
  if (!isRoad.value || attributesReadonly.value) return;
  if (value === null || value === "") {
    emit("update", { laneCount: undefined });
    return;
  }
  const laneCount = Number(value);
  if (!Number.isSafeInteger(laneCount) || laneCount < 1) return;
  emit("update", { laneCount });
}
/** 更新口罩佩戴状态。 */
function handleMaskChange(event: RadioChangeEvent): void {
  if (attributesReadonly.value) return;
  const value = String(event.target.value);
  if (!maskOptions.includes(value as ImageAnnotationMask)) return;
  wearsMask.value = value as ImageAnnotationMask;
  emit("update", { wearsMask: wearsMask.value });
}
/** 更新头盔佩戴状态。 */
function handleHelmetChange(event: RadioChangeEvent): void {
  if (attributesReadonly.value) return;
  const value = String(event.target.value);
  if (!helmetOptions.includes(value as ImageAnnotationHelmet)) return;
  wearsHelmet.value = value as ImageAnnotationHelmet;
  emit("update", { wearsHelmet: wearsHelmet.value });
}
/** 更新车门多选状态并回传新数组，避免直接暴露内部引用。 */
function handleDoorChange(
  option: ImageAnnotationOpenDoor,
  checked: boolean,
): void {
  if (attributesReadonly.value) return;
  const nextValues = checked
    ? [...openDoors.value, option]
    : openDoors.value.filter((item) => item !== option);
  openDoors.value = nextValues;
  emit("update", { openDoors: nextValues });
}
/** 更新审核批注内容并同步到工作台草稿。 */
function handleQualityOpinionChange(value: string): void {
  qualityOpinion.value = value;
  emit("qualityCommentUpdate", { reason: value });
}
/** 更新审核意见类型并同步到工作台草稿。 */
function handleQualityCommentTypeChange(event: RadioChangeEvent): void {
  const value = String(event.target.value);
  if (value !== "must-fix" && value !== "suggestion") return;
  qualityCommentType.value = value;
  emit("qualityCommentUpdate", { type: value });
}
/** 根据当前工作模式触发审核批注保存或保留旧版入口事件。 */
function handleFooterAction(): void {
  if (props.isQualityMode) emit("qualityCommentSave");
  else emit("qualityComment");
}
/** 标题文字及空白可拖动，关闭按钮继续独立点击，不启动面板移动。 */
function handleHeaderPointerDown(event: PointerEvent): void {
  if (event.target instanceof Element && event.target.closest("button")) return;
  emit("dragStart", event);
}
</script>

<template>
  <section
    class="annotation-detail-panel"
    :class="{ 'annotation-detail-panel--light': light }"
    aria-label="对象属性"
  >
    <AnnotationPanelHeader
      class="adp-header"
      title="对象属性"
      close-label="关闭对象属性"
      close-title="关闭"
      @drag-start="handleHeaderPointerDown"
      @close="emit('close')"
      ><template #title-actions>
        <button
          v-if="showAttributeSync && !isGlobalTag && !isQualityMode"
          type="button"
          class="adp-sync-button"
          :aria-label="t('imageAnnotationSync.title')"
          :title="t('imageAnnotationSync.title')"
          :disabled="attributeSyncDisabled || storageBusy"
          @click="emit('attributeSync')"
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M8 5h8M8 10h8M8 15h8M8 20h8M4 19C1 14 1 9 5 4M2 5l3-1 .5 3M20 5c3 5 3 10-1 15M22 19l-3 1-.5-3"
            />
          </svg>
        </button> </template
      ><template #actions><slot name="header-actions" /></template
    ></AnnotationPanelHeader>
    <div class="adp-form">
      <label v-if="showTrackId && !isGlobalTag" class="adp-field">
        <span
          >{{ t("imageAnnotationSettings.fields.trackId")
          }}<span class="adp-required" aria-hidden="true"> *</span></span
        >
        <a-input
          :value="result.id"
          readonly
          aria-required="true"
          :aria-invalid="!result.id?.trim()"
          :title="result.id"
        />
      </label>
      <label class="adp-field"
        ><span
          >{{ t("imageAnnotationSettings.fields.label")
          }}<span class="adp-required" aria-hidden="true"> *</span></span
        ><a-select
          class="adp-label-select"
          :popup-class-name="labelDropdownClass"
          :value="props.isGlobalTag ? '全局标签' : label"
          aria-required="true"
          :aria-invalid="!props.isGlobalTag && !label?.trim()"
          :disabled="
            props.isGlobalTag ||
            attributesReadonly ||
            hasDerivedGeometry(result)
          "
          @change="handleLabelChange"
          ><a-select-option
            v-for="option in labelOptions"
            :key="option"
            :value="option"
            >{{ option }}</a-select-option
          ></a-select
        ></label
      >
      <label class="adp-field"
        ><span
          >{{ t("imageAnnotationValidation.objectName")
          }}<span
            v-if="requiredObjectName"
            class="adp-required"
            aria-hidden="true"
          >
            *</span
          ></span
        ><a-input
          :value="labelName"
          :disabled="
            (props.isGlobalTag && !props.requiredObjectName) ||
            attributesReadonly
          "
          :aria-label="t('imageAnnotationValidation.objectName')"
          :aria-required="props.requiredObjectName"
          :aria-invalid="objectNameMissing"
          :status="objectNameMissing ? 'error' : undefined"
          :class="{ 'adp-name--error': objectNameMissing }"
          @update:value="handleLabelNameChange"
      /></label>
      <fieldset
        v-if="hasDerivedGeometry(result)"
        class="adp-fieldset adp-baselines"
      >
        <legend>{{ t("laneLineProject.baselines") }}</legend>
        <ul v-if="baselines?.length" class="adp-baseline-list">
          <li
            v-for="baseline in baselines"
            :key="baseline.id"
            class="arp-result arp-result--reference"
          >
            <AnnotationObjectToolIcon
              :shape="baseline.shape"
              :color="getColor(baseline)"
            />
            <span class="arp-result-name font-sm">
              {{ baseline.label }}{{ baseline.order }}
            </span>
            <button
              type="button"
              class="arp-visible"
              :aria-label="
                t('laneLineProject.baselineVisibility', {
                  name: baseline.label + baseline.order,
                })
              "
              :aria-pressed="baseline.visible"
              @click.stop="emit('baselineVisibilityChange', baseline.id)"
            >
              <EyeOutlined v-if="baseline.visible" />
              <EyeInvisibleOutlined v-else />
            </button>
          </li>
        </ul>
        <span v-else>—</span>
      </fieldset>
      <AnnotationSkeletonPointInfo
        v-if="result.shape === 'skeleton' && result.skeleton && !isGlobalTag"
        :skeleton="result.skeleton"
        :value="result.skeletonPointStates"
        :disabled="attributesReadonly"
        :light="light"
        @change="handleSkeletonPointStatesChange"
      />
      <!-- 业务页提供完整字段，可包含多个输入和分组。 -->
      <slot v-if="$slots.attributes" name="attributes" :result="props.result" />
      <template v-else-if="result.singleCenterLineSource">
        <fieldset class="adp-fieldset">
          <legend>{{ t("laneLineProject.centerLineSide") }}</legend>
          <a-radio-group
            :value="result.singleCenterLineSource.side"
            :disabled="attributesReadonly"
            :aria-label="t('laneLineProject.centerLineSide')"
          >
            <a-radio
              value="left"
              @change="updateSingleCenterLine({ side: 'left' })"
            >
              {{ t("laneLineProject.centerLineLeft") }}
            </a-radio>
            <a-radio
              value="right"
              @change="updateSingleCenterLine({ side: 'right' })"
            >
              {{ t("laneLineProject.centerLineRight") }}
            </a-radio>
          </a-radio-group>
        </fieldset>
        <label class="adp-field">
          <span>{{ t("laneLineProject.centerLineDistance") }} (cm)</span>
          <a-input-number
            :value="result.singleCenterLineSource.distance"
            :min="0"
            :step="1"
            :controls="true"
            :disabled="attributesReadonly"
            :aria-label="t('laneLineProject.centerLineDistance')"
            @change="handleCenterLineDistance"
          />
        </label>
      </template>
      <template v-else-if="choiceFields">
        <section
          v-for="(section, index) in choiceSections"
          :key="index"
          :aria-label="section.title"
          class="adp-choice-section"
        >
          <h3 v-if="section.title" class="adp-choice-heading">
            {{ section.title }}
            <button
              type="button"
              class="adp-choice-toggle"
              :aria-expanded="section.expanded"
              :aria-label="`${section.title}${section.expanded ? '折叠' : '展开'}`"
              @click="handleSubLineToggle(section.subLineIndex)"
            >
              <CaretDownOutlined v-if="section.expanded" />
              <CaretRightOutlined v-else />
            </button>
          </h3>
          <template v-if="section.expanded">
            <fieldset
              v-for="field in section.fields"
              :key="field.key"
              class="adp-fieldset"
            >
              <legend>
                {{ field.label
                }}<span class="adp-required" aria-hidden="true"> *</span>
              </legend>
              <a-checkbox-group
                v-if="field.multiple"
                :value="field.checked"
                :disabled="attributesReadonly"
                :aria-label="field.label"
                aria-required="true"
                @change="
                  handleMultipleChoiceChange(
                    field,
                    $event,
                    section.subLineIndex,
                  )
                "
              >
                <a-checkbox
                  v-for="option in field.options"
                  :key="option"
                  class="adp-option font-xs"
                  :value="option"
                >
                  {{ option }}
                </a-checkbox>
              </a-checkbox-group>
              <a-radio-group
                v-else
                :value="field.selected"
                :disabled="attributesReadonly"
                :aria-label="field.label"
                aria-required="true"
                @change="
                  handleChoiceChange(field, $event, section.subLineIndex)
                "
              >
                <a-radio
                  v-for="option in field.options"
                  :key="option"
                  class="adp-option font-xs"
                  :value="option"
                >
                  {{ option }}
                </a-radio>
              </a-radio-group>
            </fieldset>
          </template>
        </section>
      </template>
      <a-config-provider v-else :theme="optionTheme">
        <template v-if="isEnvironment">
          <fieldset
            v-for="field in environmentFields"
            :key="field.key"
            class="adp-fieldset"
          >
            <legend>{{ field.title }}</legend>
            <a-radio-group
              :value="field.value"
              :disabled="attributesReadonly"
              @change="handleEnvironmentChange(field.key, $event)"
            >
              <a-radio
                v-for="option in field.options"
                :key="option.value"
                class="adp-option font-xs"
                :value="option.value"
                >{{ option.label }}</a-radio
              >
            </a-radio-group>
          </fieldset>
        </template>
        <template v-if="isRoad">
          <template v-for="field in roadFields" :key="field.key">
            <label v-if="field.key === 'intersectionType'" class="adp-field">
              <span>{{ t("imageAnnotationWorkbench.road.laneCount") }}</span>
              <a-input-number
                :value="props.result.laneCount"
                :min="1"
                :precision="0"
                :disabled="attributesReadonly"
                @change="handleLaneCountChange"
              />
            </label>
            <fieldset class="adp-fieldset">
              <legend>{{ field.title }}</legend>
              <a-radio-group
                :value="field.value"
                :disabled="attributesReadonly"
                @change="handleRoadChange(field.key, $event)"
              >
                <a-radio
                  v-for="option in field.options"
                  :key="option.value"
                  class="adp-option font-xs"
                  :value="option.value"
                  >{{ option.label }}</a-radio
                >
              </a-radio-group>
            </fieldset>
          </template>
        </template>
        <template v-if="!props.isGlobalTag">
          <fieldset class="adp-fieldset">
            <legend>遮挡程度</legend>
            <a-radio-group
              :value="occlusion"
              :disabled="attributesReadonly"
              @change="handleOcclusionChange"
            >
              <a-radio
                v-for="option in occlusionOptions"
                :key="option"
                class="adp-option font-xs"
                :value="option"
                >{{ option }}</a-radio
              >
            </a-radio-group>
          </fieldset>
          <template v-if="isCar">
            <label class="adp-field">
              <span>车牌号</span>
              <a-input
                :value="licensePlate"
                :disabled="attributesReadonly"
                @change="handleLicensePlateChange(getInputValue($event))"
              />
            </label>
            <fieldset class="adp-fieldset">
              <legend>车门打开状态</legend>
              <a-checkbox
                v-for="option in openDoorOptions"
                :key="option"
                class="adp-option font-xs"
                :checked="openDoors.includes(option)"
                :disabled="attributesReadonly"
                @change="handleDoorChange(option, getCheckedValue($event))"
                >{{ option }}</a-checkbox
              >
            </fieldset>
          </template>
          <fieldset v-if="isPedestrian" class="adp-fieldset">
            <legend>是否佩戴口罩</legend>
            <a-radio-group
              :value="wearsMask"
              :disabled="attributesReadonly"
              @change="handleMaskChange"
            >
              <a-radio
                v-for="option in maskOptions"
                :key="option"
                class="adp-option font-xs"
                :value="option"
                >{{ option }}</a-radio
              >
            </a-radio-group>
          </fieldset>
          <fieldset v-if="isMotorcycle" class="adp-fieldset">
            <legend>是否佩戴头盔</legend>
            <a-radio-group
              :value="wearsHelmet"
              :disabled="attributesReadonly"
              @change="handleHelmetChange"
            >
              <a-radio
                v-for="option in helmetOptions"
                :key="option"
                class="adp-option font-xs"
                :value="option"
                >{{ option }}</a-radio
              >
            </a-radio-group>
          </fieldset>
        </template>
      </a-config-provider>
    </div>
    <div
      v-if="props.isQualityMode && !hideObjectCommentEditor"
      class="adp-quality-comment-section"
    >
      <div class="adp-quality-comment-divider" aria-hidden="true" />
      <header class="adp-quality-comment-header">
        <strong>对象批注</strong>
      </header>
      <div class="adp-form">
        <label class="adp-field">
          <span>批注内容</span>
          <a-textarea
            :value="qualityOpinion"
            :rows="1"
            placeholder="请输入批注内容"
            @update:value="handleQualityOpinionChange"
          />
        </label>
        <fieldset class="adp-fieldset">
          <legend>批注类型</legend>
          <a-radio-group
            :value="qualityCommentType"
            @change="handleQualityCommentTypeChange"
          >
            <a-radio value="must-fix" class="adp-option font-xs"
              >必须修改</a-radio
            >
            <a-radio value="suggestion" class="adp-option font-xs"
              >建议修改</a-radio
            >
          </a-radio-group>
        </fieldset>
      </div>
    </div>
    <footer v-if="showQualityCommentAction" class="adp-footer">
      <button
        type="button"
        class="adp-quality-comment-button"
        :disabled="props.storageBusy"
        @click="handleFooterAction"
      >
        {{ props.isQualityMode ? "保存" : "审核批注" }}
      </button>
    </footer>
  </section>
</template>

<style lang="less">
@import "../panel-properties.less";
</style>
