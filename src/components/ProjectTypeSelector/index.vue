<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { AppstoreOutlined } from "@ant-design/icons-vue";
import { useProjectTypeStore } from "@/stores/project-type";
import DmProjectTypeIcon, {
  PROJECT_TYPE_ICON_CODES,
} from "@/components/icons/ProjectTypeIcon.vue";
import type {
  ProjectTypeSelectorCategory,
  ProjectTypeSelectorOption,
} from "./types";

defineOptions({ name: "ProjectTypeSelector" });

/**
 * 设计器编码（designerCode）到专属图标键（DmProjectTypeIcon）的映射：
 * 后端编码带 _DESIGNER 后缀，且个别命名与图标键不同（3D_DY 即 3D 点云、CT_DESIGNER 即 CT 医学影像），
 * 统一在此转换为图标键；展示映射属展示层职责，不进入 API 业务模型。未收录编码回退通用图标。
 */
const DESIGNER_ICON_KEYS: Record<string, string> = {
  IMAGE_2D_DESIGNER: "image-2d",
  IMAGE_2D_SEQUENCE_DESIGNER: "image-sequence-2d",
  IMAGE_VIDEO_TRACKING_DESIGNER: "video-object-tracking",
  IMAGE_CLEANING_DESIGNER: "image-cleaning",
  IMAGE_SAR_DESIGNER: "sar",
  CT_DESIGNER: "ct-medical-image",
  "3D_DY": "point-cloud-3d",
  POINT_CLOUD_3D_SEQUENCE_DESIGNER: "point-cloud-3d-sequence",
  POINT_CLOUD_4D_DESIGNER: "point-cloud-4d",
  POINT_CLOUD_LARGE_DESIGNER: "point-cloud-large",
  TEXT_SUMMARIZATION_DESIGNER: "text-summary",
  TEXT_MULTI_TURN_DIALOGUE_DESIGNER: "text-multi-turn-dialogue",
  TEXT_REWRITING_DESIGNER: "text-rewrite",
  TEXT_MIND_MAP_DESIGNER: "text-mind-map",
  TEXT_ENTITY_RECOGNITION_DESIGNER: "text-entity-recognition",
  TEXT_PARSING_DESIGNER: "text-parsing",
  TEXT_QA_PAIR_DESIGNER: "text-qa-pair",
  TEXT_ANSWER_SELECTION_DESIGNER: "text-answer-selection",
  LLM_MULTIDIMENSIONAL_TABLE_DESIGNER: "large-model-table",
  LLM_EVALUATION_DESIGNER: "large-model-evaluation",
  AUDIO_TRANSCRIPTION_DESIGNER: "audio-transcription",
  AUDIO_SEGMENTATION_DESIGNER: "audio-segmentation",
  AUDIO_STEREO_SEGMENTATION_DESIGNER: "audio-dual-channel-segmentation",
  VIDEO_ANNOTATION_DESIGNER: "video-annotation",
  VIDEO_SEGMENTATION_DESIGNER: "video-segmentation",
  COLLECTION_AGENT_TRACKER_DESIGNER: "agent-tracker",
  COLLECTION_IMAGE_DESIGNER: "image-collection",
  COLLECTION_AUDIO_DESIGNER: "audio-collection",
};

const props = defineProps<{
  /** 项目类型分类数据；不传时组件自动经全局 store 加载并缓存，传入时以传入内容为准。 */
  data?: ProjectTypeSelectorCategory[];
  /** 是否多选：开启后 v-model 为选中卡片 id 集合，点击已选中卡片取消选中；默认单选。 */
  multiple?: boolean;
  /** 当前选中的卡片 id（单选）或 id 集合（多选）；选中卡片以主题蓝底高亮回显。 */
  modelValue?: number | number[];
  /** 禁用态：卡片不可点击、悬浮不触发选中配色，选中卡片保持高亮回显（编辑回显场景）。 */
  disabled?: boolean;
}>();

const emit = defineEmits<{
  /**
   * 用户点击卡片后输出选中值：单选输出被点击卡片 id（重复点击输出相同值，不提供取消）；
   * 多选输出切换后的新选中集合。
   */
  "update:modelValue": [value: number | number[]];
}>();

const { t } = useI18n();
const projectTypeStore = useProjectTypeStore();

// 自取数据模式：未传入 data 时才走全局 store；传入 data 时完全不触发 store 请求。
const isStoreMode = computed(() => props.data === undefined);

// 全局候选加载失败标记：仅自取数据模式下用于组件内提示。
const storeLoadFailed = ref(false);

/** 实际渲染数据：传入 data 时以传入内容为准，否则读取全局 store 缓存。 */
const effectiveCategories = computed<ProjectTypeSelectorCategory[]>(
  () => props.data ?? projectTypeStore.data,
);

// 自取数据模式挂载时初始化全局候选（store 内含缓存与并发请求合并）；失败仅提示，不阻断表单。
onMounted(() => {
  if (!isStoreMode.value) return;
  void projectTypeStore.initialize().catch(() => {
    storeLoadFailed.value = true;
  });
});

/** 自取数据模式下的加载中展示状态。 */
const isLoading = computed(
  () => isStoreMode.value && projectTypeStore.status === "loading",
);

/** 自取数据模式下的加载失败展示状态。 */
const isLoadFailed = computed(() => isStoreMode.value && storeLoadFailed.value);

/** 当前选中的 id 集合：按模式收敛传入值（单选取单个 id、多选取数组），统一供选中态与页签定位使用。 */
const selectedIds = computed<number[]>(() => {
  const value = props.modelValue;
  if (props.multiple) return Array.isArray(value) ? value : [];
  return typeof value === "number" ? [value] : [];
});

/** 返回首个包含选中卡片的页签分类编码；无选中或未命中数据时返回 undefined。 */
function findCategoryCodeBySelection(): string | undefined {
  return effectiveCategories.value.find((category) =>
    category.options.some((option) => selectedIds.value.includes(option.id)),
  )?.categoryCode;
}

// 当前页签：初始定位到回显选中值所在页签，未选择或数据为空时取第一个页签。
const activeTab = ref<string>(
  findCategoryCodeBySelection() ??
    effectiveCategories.value[0]?.categoryCode ??
    "",
);

// 选中值或分类数据变化后校正页签：当前页签仍包含选中卡片时保持不动（多选可能跨页签），
// 否则定位到首个包含选中卡片的页签；无有效选中值时保持当前页签，
// 仅当当前页签已不在数据内（如异步加载完成、data 整体替换）时回退到第一个页签。
watch(
  () => [selectedIds.value, effectiveCategories.value] as const,
  () => {
    const currentTabHasSelection = effectiveCategories.value.some(
      (category) =>
        category.categoryCode === activeTab.value &&
        category.options.some((option) =>
          selectedIds.value.includes(option.id),
        ),
    );
    if (currentTabHasSelection) return;
    const selectedKey = findCategoryCodeBySelection();
    if (selectedKey) {
      activeTab.value = selectedKey;
      return;
    }
    // 页签失效说明数据整体变化，回退到首个页签避免空选中态。
    if (
      !effectiveCategories.value.some((c) => c.categoryCode === activeTab.value)
    ) {
      activeTab.value = effectiveCategories.value[0]?.categoryCode ?? "";
    }
  },
);

/** 页签与卡片的展示配置：标记选中态与专属图标命中情况，模板仅保留简单绑定。 */
const categoryPanes = computed(() =>
  effectiveCategories.value.map((category) => ({
    key: category.categoryCode,
    label: category.categoryName,
    options: category.options.map((option: ProjectTypeSelectorOption) => ({
      id: option.id,
      title: option.typeName,
      description: option.description,
      // 设计器编码映射为专属图标键；键未收录或图标组件不含该图形时回退通用图标。
      iconKey: DESIGNER_ICON_KEYS[option.typeCode],
      hasTypeIcon:
        DESIGNER_ICON_KEYS[option.typeCode] !== undefined &&
        PROJECT_TYPE_ICON_CODES.has(DESIGNER_ICON_KEYS[option.typeCode]),
      selected: selectedIds.value.includes(option.id),
      // 停用类型（status=DISABLED）：卡片置灰且不可选中，仅提示该类型存在。
      unavailable: option.status === "DISABLED",
    })),
  })),
);

/** 点击卡片输出选中值：多选切换该卡片选中态并输出新集合，单选直接输出该卡片 id。 */
function handleSelect(option: { id: number; unavailable: boolean }): void {
  // 组件禁用（编辑回显）或卡片为停用类型（status=DISABLED）时不输出选中值，保持原选中不变。
  if (props.disabled || option.unavailable) return;
  if (!props.multiple) {
    emit("update:modelValue", option.id);
    return;
  }
  const current = selectedIds.value;
  emit(
    "update:modelValue",
    current.includes(option.id)
      ? current.filter((id) => id !== option.id)
      : [...current, option.id],
  );
}
</script>

<template>
  <div class="project-type-selector">
    <!-- 自取数据模式下内置加载中与失败提示；传入 data 时由调用方自行控制数据状态。 -->
    <a-spin :spinning="isLoading">
      <a-tabs v-model:active-key="activeTab" class="pts-tabs">
        <a-tab-pane
          v-for="pane in categoryPanes"
          :key="pane.key"
          :tab="pane.label"
        >
          <div class="pts-options">
            <div
              v-for="option in pane.options"
              :key="option.id"
              class="pts-card"
              :class="{
                'pts-card--selected': option.selected,
                'pts-card--disabled': disabled,
                'pts-card--unavailable': option.unavailable,
              }"
              @click="handleSelect(option)"
            >
              <div class="pts-card-head">
                <span class="pts-card-icon">
                  <!-- 编码映射到专属图标时渲染对应 SVG，未收录编码回退通用图标。 -->
                  <DmProjectTypeIcon
                    v-if="option.hasTypeIcon"
                    :type="option.iconKey"
                  />
                  <AppstoreOutlined v-else />
                </span>
                <span class="pts-card-title font-base">{{ option.title }}</span>
              </div>
              <p class="pts-card-desc font-sm">{{ option.description }}</p>
            </div>
          </div>
        </a-tab-pane>
      </a-tabs>
      <!-- 全局候选加载失败时仅提示，不阻断表单其他字段；重新挂载组件可重试。 -->
      <p v-if="isLoadFailed" class="pts-error font-sm">
        {{ t("components.projectTypeSelector.loadFailed") }}
      </p>
    </a-spin>
  </div>
</template>

<style scoped>
/* 项目类型页签项固定 136×40，文案水平垂直居中。 */
.pts-tabs :deep(.ant-tabs-tab) {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 136px;
  height: 40px;
  padding: 0;
  margin: 0;
}

/* 全局候选加载失败时的错误提示（仅自取数据模式展示）。 */
.pts-error {
  margin: 8px 0 0;
  color: var(--dm-error);
}

/* 选项卡片流式排布：从左到右一行最多 4 张（4×192 + 3×12 间距），超出换行。 */
.pts-options {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  max-width: calc(4 * 192px + 3 * 12px);
  margin-top: 16px;
}

/* 选项卡片：固定 192×128，无边框浅阴影。 */
.pts-card {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 192px;
  height: 128px;
  min-height: 128px;
  min-width: 0;
  padding: 18px;
  border: 0;
  border-radius: 5px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  box-shadow: 0 2px 10px rgba(27, 49, 77, 0.04);
  cursor: pointer;
  text-align: left;
  transition:
    background-color 0.18s ease,
    box-shadow 0.18s ease;
}

/* 悬浮态：浅灰底提示可点击，与选中蓝底区分；组件禁用、停用与已选中卡片不触发悬浮配色。 */
.pts-card:not(.pts-card--disabled):not(.pts-card--unavailable):not(
    .pts-card--selected
  ):hover {
  background: var(--dm-fill-3);
}

/* 选中态：主题蓝底、标题与描述转白（明暗主题各自取色）。 */
.pts-card--selected {
  background: var(--dm-primary);
}

.pts-card--selected .pts-card-title {
  color: #fff;
}

.pts-card--selected .pts-card-desc {
  color: rgba(255, 255, 255, 0.82);
}

/* 禁用态（编辑模式回显）：指针不可用，选中卡片保持高亮、未选中卡片保持常态。 */
.pts-card--disabled {
  cursor: not-allowed;
}

/* 停用类型卡片（status=DISABLED）：整体置灰、指针不可用；若正被编辑回显选中，蓝底一并变淡。 */
.pts-card--unavailable {
  cursor: not-allowed;
  opacity: 0.45;
}

.pts-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 图标底色沿用列表统计卡片的浅蓝圆底样式。 */
.pts-card-icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 36px;
  place-items: center;
  border-radius: 5px;
  color: #1677ff;
  background: #edf5ff;
  font-size: 18px;
}

.pts-card-icon :deep(svg) {
  width: 24px;
  height: 24px;
}

.pts-card-title {
  min-width: 0;
  color: var(--dm-text);
  font-weight: 600;
}

.pts-card-desc {
  margin: 8px 0 0;
  color: var(--dm-text-3);
  line-height: 1.5;
  overflow-wrap: anywhere;
}
</style>
