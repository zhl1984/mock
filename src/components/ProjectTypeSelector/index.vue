<script setup lang="ts">
import { computed, onMounted, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";
import {
  AimOutlined,
  ApartmentOutlined,
  AppstoreOutlined,
  AudioOutlined,
  AuditOutlined,
  BoxPlotOutlined,
  CameraOutlined,
  CopyOutlined,
  CustomerServiceOutlined,
  DatabaseOutlined,
  EditOutlined,
  FieldTimeOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  FilterOutlined,
  LikeOutlined,
  MedicineBoxOutlined,
  MessageOutlined,
  OneToOneOutlined,
  PictureOutlined,
  QuestionCircleOutlined,
  RadarChartOutlined,
  RobotOutlined,
  ScissorOutlined,
  SoundOutlined,
  SplitCellsOutlined,
  TableOutlined,
  TagsOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons-vue";
import { useProjectTypeStore } from "@/stores/project-type";
import type {
  ProjectTypeSelectorCategory,
  ProjectTypeSelectorOption,
} from "./types";

defineOptions({ name: "ProjectTypeSelector" });

/** 类型编码到展示图标的映射：取 @ant-design/icons-vue 语义最接近的近似图标，可按设计稿替换。 */
const TYPE_CODE_ICONS: Record<string, Component> = {
  IMAGE_2D: PictureOutlined,
  IMAGE_2D_SEQUENCE: CopyOutlined,
  IMAGE_VIDEO_TRACKING: AimOutlined,
  IMAGE_CLEANING: FilterOutlined,
  IMAGE_SAR: RadarChartOutlined,
  IMAGE_CT: MedicineBoxOutlined,
  POINT_CLOUD_3D: BoxPlotOutlined,
  POINT_CLOUD_3D_SEQUENCE: OneToOneOutlined,
  POINT_CLOUD_4D: FieldTimeOutlined,
  POINT_CLOUD_LARGE: DatabaseOutlined,
  TEXT_SUMMARIZATION: FileTextOutlined,
  TEXT_MULTI_TURN_DIALOGUE: MessageOutlined,
  TEXT_REWRITING: EditOutlined,
  TEXT_MIND_MAP: ApartmentOutlined,
  TEXT_ENTITY_RECOGNITION: TagsOutlined,
  TEXT_PARSING: FileSearchOutlined,
  TEXT_QA_PAIR: QuestionCircleOutlined,
  TEXT_ANSWER_SELECTION: LikeOutlined,
  LLM_MULTIDIMENSIONAL_TABLE: TableOutlined,
  LLM_EVALUATION: AuditOutlined,
  AUDIO_TRANSCRIPTION: AudioOutlined,
  AUDIO_SEGMENTATION: ScissorOutlined,
  AUDIO_STEREO_SEGMENTATION: SoundOutlined,
  VIDEO_ANNOTATION: VideoCameraOutlined,
  VIDEO_SEGMENTATION: SplitCellsOutlined,
  COLLECTION_AGENT_TRACKER: RobotOutlined,
  COLLECTION_IMAGE: CameraOutlined,
  COLLECTION_AUDIO: CustomerServiceOutlined,
};

/** 未匹配到类型编码时使用的兜底图标。 */
const FALLBACK_ICON = AppstoreOutlined;

/** 返回选项卡片展示图标。 */
function resolveOptionIcon(typeCode: string): Component {
  return TYPE_CODE_ICONS[typeCode] ?? FALLBACK_ICON;
}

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
  console.log("11111111111");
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

/** 页签与卡片的展示配置：解析图标并标记选中态，模板仅保留简单绑定。 */
const categoryPanes = computed(() =>
  effectiveCategories.value.map((category) => ({
    key: category.categoryCode,
    label: category.categoryName,
    options: category.options.map((option: ProjectTypeSelectorOption) => ({
      id: option.id,
      title: option.typeName,
      description: option.description,
      icon: resolveOptionIcon(option.typeCode),
      selected: selectedIds.value.includes(option.id),
    })),
  })),
);

/** 点击卡片输出选中值：多选切换该卡片选中态并输出新集合，单选直接输出该卡片 id。 */
function handleSelect(optionId: number): void {
  // 禁用态不输出选中值（编辑模式仅回显，不允许改选）。
  if (props.disabled) return;
  if (!props.multiple) {
    emit("update:modelValue", optionId);
    return;
  }
  const current = selectedIds.value;
  emit(
    "update:modelValue",
    current.includes(optionId)
      ? current.filter((id) => id !== optionId)
      : [...current, optionId],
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
              }"
              @click="handleSelect(option.id)"
            >
              <div class="pts-card-head">
                <span class="pts-card-icon">
                  <component :is="option.icon" />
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

/* 悬浮态：浅灰底提示可点击，与选中蓝底区分；选中卡片悬浮保持蓝底，禁用态不触发悬浮配色。 */
.pts-card:not(.pts-card--disabled):not(.pts-card--selected):hover {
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

.pts-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 图标底色沿用列表统计卡片的浅蓝圆底样式。 */
.pts-card-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 36px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 18px;
}

.pts-card-icon :deep(svg) {
  width: 18px;
  height: 18px;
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
