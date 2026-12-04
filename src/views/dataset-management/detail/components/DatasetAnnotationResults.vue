<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type { SelectValue } from "ant-design-vue/es/select";
import { useI18n } from "vue-i18n";
import {
  getDatasetAnnotationResults,
  type DatasetAnnotationResult,
} from "@/api/dataset-annotations";
import LlmAnnotationResult from "@/components/LlmAnnotationResult.vue";
import llmImageResults from "@/locales/messages/llm-image-results";
import { formatDateTime } from "@/utils/format";
import {
  filterPublishedResults,
  selectPublishedResult,
} from "../result-selection";

/**
 * 数据集右侧仅展示业务API返回的最终发布记录。
 * 四类来源长期保留；当前没有真实记录的来源保持空态。
 * 模板映射和COCO导出不改变模型结果的来源分类。
 * select事件只携带当前可见版本，父级据此替换而非合并叠加。
 * 组件不写入结果，也不触发检索临时模型标注。
 */
const props = defineProps<{
  datasetId: number;
  sampleId: string;
  selectedObject?: string;
  hideEmptyGroups?: boolean;
}>();
const emit = defineEmits<{
  select: [value: DatasetAnnotationResult | null];
  selectObject: [id: string];
}>();
// 局部注册文案，避免与其他并行任务修改共享语言包入口。
const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageResults } },
});
const results = shallowRef<DatasetAnnotationResult[]>([]);
const loading = ref(false);
const failed = ref(false);
const activeGroup = ref<string | number>("llm");
const projectCode = ref<string>();
const resultId = ref<string>();
const groups = ["template", "coco", "llm", "other"] as const;
const displayedGroups = computed(() =>
  !props.hideEmptyGroups || failed.value
    ? groups
    : groups.filter((group) =>
        results.value.some((item) => item.sourceType === group),
      ),
);
let requestId = 0;

/** 分组按真实来源区分；收起清除叠框，各组单独选择来源和固定版本。 */
const groupResults = computed(() =>
  results.value.filter((item) => item.sourceType === activeGroup.value),
);
const selected = computed(() =>
  selectPublishedResult(groupResults.value, projectCode.value, resultId.value),
);
const visibleSections = computed(() => {
  const result = selected.value?.result;
  return {
    caption: Boolean(result?.caption.trim()),
    tags: Boolean(result && Object.keys(result.tags).length),
    objects: Boolean(result?.objects.length),
  };
});
/** 标签模板标注与 COCO 标注统一采用「全局标签 → 标签组 → 对象属性」卡片布局。 */
const resultMode = computed<"default" | "template">(() =>
  selected.value?.sourceType === "template" ||
  selected.value?.sourceType === "coco"
    ? "template"
    : "default",
);
const sourceLabel = computed(() =>
  t(
    activeGroup.value === "llm" || activeGroup.value === "template"
      ? "llmImageResults.project"
      : "llmImageResults.source",
  ),
);
/**
 * 同一来源的多个版本共享一个选项。
 * 同名项目或导入来源保留编号，避免误选。
 */
const projectOptions = computed(() => [
  ...new Map(
    groupResults.value.map((item) => [
      item.projectCode,
      {
        value: item.projectCode,
        label:
          item.projectName === item.projectCode
            ? item.projectName
            : `${item.projectName} · ${item.projectCode}`,
      },
    ]),
  ).values(),
]);
/**
 * 版本下拉只包含当前项目，选项值始终使用不可变发布记录ID。
 * 其他项目即使具有相同版本号，也不能成为当前画布来源。
 */
const versionOptions = computed(() =>
  groupResults.value
    .filter((item) => item.projectCode === selected.value?.projectCode)
    .map((item) => ({ value: item.id, label: `v${item.version}` })),
);
/**
 * 完整JSON展示人工修订后的正式值，与当前框和语义字段对应。
 * 原始输出独立追溯，不能被修订后的内容替代。
 */
const currentJson = computed(() =>
  JSON.stringify(selected.value?.result.current, null, 2),
);
/** 原始快照单独展开，避免长文本占满结果侧栏。 */
const rawJson = computed(() =>
  JSON.stringify(selected.value?.result.raw, null, 2),
);

/** 修改历史只读取所选样本发布版本，切换来源时不能沿用上一份记录。 */
const history = computed(
  () =>
    selected.value?.result.history.map((entry) => ({
      ...entry,
      atDisplay: formatDateTime(entry.at),
      beforeDisplay: JSON.stringify(entry.before, null, 2),
      afterDisplay: JSON.stringify(entry.after, null, 2),
    })) ?? [],
);

/** 来源切换回到该来源最新版本，不能沿用另一来源的版本ID。 */
function handleProject(value: SelectValue): void {
  if (typeof value !== "string") return;
  projectCode.value = value;
  resultId.value = undefined;
}

/** 保存发布记录ID，历史版本选择不受配置后续变更影响。 */
function handleVersion(value: SelectValue): void {
  if (typeof value !== "string") return;
  resultId.value = value;
}

/** API仅返回正式发布记录；双重身份过滤阻止跨数据集、样本或抽样帧混入。 */
async function loadResults(): Promise<void> {
  const current = ++requestId;
  const datasetId = props.datasetId;
  const sampleId = props.sampleId;
  results.value = [];
  projectCode.value = undefined;
  resultId.value = undefined;
  loading.value = true;
  failed.value = false;
  try {
    const values = await getDatasetAnnotationResults(datasetId, sampleId);
    // 快速切图、切换数据集及卸载后，旧请求不能恢复旧结果或改变当前加载态。
    if (current !== requestId) return;
    results.value = filterPublishedResults(values, datasetId, sampleId);
    // 视频没有结果时保留文件信息；有结果时默认打开已有的第一类。
    if (props.hideEmptyGroups && displayedGroups.value.length)
      activeGroup.value = displayedGroups.value.includes("llm")
        ? "llm"
        : displayedGroups.value[0]!;
  } catch {
    if (current === requestId) {
      failed.value = true;
      if (props.hideEmptyGroups) activeGroup.value = "llm";
    }
  } finally {
    if (current === requestId) loading.value = false;
  }
}

// 切换分类时不沿用上一组的项目和结果ID，避免同名来源串用。
watch(
  activeGroup,
  () => {
    projectCode.value = undefined;
    resultId.value = undefined;
  },
  { flush: "sync" },
);

// 同步清除选择保证收起来源后，画布不会比侧栏多保留一个渲染周期。
watch(selected, (value) => emit("select", value), {
  immediate: true,
  flush: "sync",
});
// 默认批处理同轮数据集和样本变化，避免用新数据集配旧样本发起中间请求。
watch(
  () => [props.datasetId, props.sampleId],
  () => {
    void loadResults();
    activeGroup.value = props.hideEmptyGroups ? "file" : "llm";
  },
  { immediate: true },
);
// 在父层关闭查看器后失效请求，避免卸载组件继续发出选择事件。
onBeforeUnmount(() => {
  requestId += 1;
});
</script>

<template>
  <section class="dataset-annotation-results">
    <!-- 分组依据实际来源，不能因为模型映射模板或导出COCO而复制结果。 -->
    <a-collapse
      v-model:active-key="activeGroup"
      class="dar-sections"
      accordion
      :destroy-inactive-panel="true"
      ghost
      expand-icon-position="end"
    >
      <a-collapse-panel v-for="group in displayedGroups" :key="group">
        <template #header
          ><span class="font-md font-bold">{{
            t(`llmImageResults.groups.${group}`)
          }}</span></template
        >
        <a-spin :spinning="loading">
          <div v-if="failed" class="flex-column gap-8" role="alert">
            <span>{{ t("llmImageResults.loadFailed") }}</span>
            <a-button
              size="small"
              :aria-label="t('llmImageResults.retry')"
              @click="loadResults"
              >{{ t("llmImageResults.retry") }}</a-button
            >
          </div>
          <div
            v-else-if="selected && group === activeGroup"
            class="flex-column gap-16"
          >
            <label v-if="projectOptions.length > 1" class="flex-column gap-8">
              {{ sourceLabel }}
              <a-select
                :value="selected.projectCode"
                :aria-label="sourceLabel"
                :options="projectOptions"
                @change="handleProject"
              />
            </label>
            <label v-if="versionOptions.length > 1" class="flex-column gap-8">
              {{ t("llmImageResults.version") }}
              <a-select
                :value="selected.id"
                :aria-label="t('llmImageResults.version')"
                :options="versionOptions"
                @change="handleVersion"
              />
            </label>
            <LlmAnnotationResult
              v-if="
                visibleSections.caption ||
                visibleSections.tags ||
                visibleSections.objects
              "
              variant="card"
              :mode="resultMode"
              :result="selected.result"
              :show-caption="visibleSections.caption"
              :show-tags="visibleSections.tags"
              :show-objects="visibleSections.objects"
              :selected-object-id="selectedObject"
              @select-object="emit('selectObject', $event)"
            />
            <!-- 使用原生按需展开保留完整追溯，字段内容始终作为文本渲染。 -->
            <details
              v-if="typeof selected.result.current !== 'string'"
              :open="
                !visibleSections.caption &&
                !visibleSections.tags &&
                !visibleSections.objects
              "
            >
              <summary>{{ t("llmImageResults.fullJson") }}</summary>
              <pre class="dar-json pd-12">{{ currentJson }}</pre>
            </details>
            <details v-if="selected.result.raw !== selected.result.current">
              <summary>{{ t("llmImageResults.rawJson") }}</summary>
              <pre class="dar-json pd-12">{{ rawJson }}</pre>
            </details>
            <details
              v-if="
                history.length || typeof selected.result.current !== 'string'
              "
            >
              <summary>
                {{ t("llmImageResults.history") }} ({{ history.length }})
              </summary>
              <p v-if="!history.length" class="dar-muted">
                {{ t("llmImageResults.noHistory") }}
              </p>
              <section
                v-for="(entry, index) in history"
                :key="index"
                class="m-t-16"
              >
                <p class="dar-wrap m-0">
                  {{ entry.actor }} ·
                  <time :datetime="entry.at">{{ entry.atDisplay }}</time>
                </p>
                <h4 class="font-base m-0 m-t-8">
                  {{ t("llmImageResults.before") }}
                </h4>
                <pre class="dar-json pd-12">{{ entry.beforeDisplay }}</pre>
                <h4 class="font-base m-0 m-t-8">
                  {{ t("llmImageResults.after") }}
                </h4>
                <pre class="dar-json pd-12">{{ entry.afterDisplay }}</pre>
              </section>
            </details>
          </div>
          <a-empty
            v-else-if="!loading"
            :description="t('llmImageResults.empty')"
          />
        </a-spin>
      </a-collapse-panel>
      <a-collapse-panel key="file">
        <template #header
          ><span class="font-md font-bold">{{
            t("llmImageResults.fileInformation")
          }}</span></template
        >
        <slot v-if="activeGroup === 'file'" name="file-information" />
      </a-collapse-panel>
    </a-collapse>
  </section>
</template>

<style scoped>
.dataset-annotation-results {
  color: var(--dm-text);
}
/* 沿用查看器20px外侧内边距，栏目标题不再叠加折叠组件默认缩进。 */
.dar-sections > :deep(.ant-collapse-item > .ant-collapse-header) {
  align-items: center;
  padding: 16px 0;
  line-height: 24px;
  text-align: left;
}
.dar-sections > :deep(.ant-collapse-item + .ant-collapse-item) {
  border-top: 1px solid var(--dm-border-2);
}
.dar-sections
  > :deep(
    .ant-collapse-item > .ant-collapse-content > .ant-collapse-content-box
  ) {
  padding: 0 0 16px;
}
.dar-muted {
  color: var(--dm-text-3);
}
.dar-wrap {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.dar-json {
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--dm-bg-layout);
  border-radius: var(--ant-border-radius, 6px);
}
</style>
