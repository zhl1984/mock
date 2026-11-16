<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { SelectValue } from "ant-design-vue/es/select";
import utils from "@/utils";
import type {
  AnnotationObject,
  DesignState,
  PublishedResult,
} from "@/api/multimodal-design/types";
import AnnotationCanvas from "./AnnotationCanvas.vue";

const props = defineProps<{ state: DesignState; busy: boolean }>();
const emit = defineEmits<{
  export: [result: PublishedResult, format: "native" | "coco" | "yolo"];
}>();
const { t } = useI18n();
const resultId = ref("");
const sampleId = ref("");
// 正式结果只取 published；即使批次已生成，也不会进入版本选择。
const versions = computed(() =>
  props.state.published.slice().sort((a, b) => b.version - a.version),
);
// 找不到所选 ID 时进入空态，不用当前任务结果顶替。
// 选择改变只影响浏览状态，绝不覆盖已发布集合。
const selected = computed(
  () => versions.value.find((result) => result.id === resultId.value) ?? null,
);
// 样本必须来自当前选中的发布快照，不能跨版本复用同名样本。
// 当前配置与批次返修内容均不参与此查询。
const sample = computed(
  () =>
    selected.value?.samples.find((item) => item.id === sampleId.value) ?? null,
);
// 结构分组中的传统标签是来源引用，不能伪装成本设计的可导出结果。
const traditionalSources = computed(() =>
  props.state.sources.filter(
    (source) => source.kind === "traditional" && source.status === "published",
  ),
);
// 下拉显示来源项目、正式版本和规范版本，避免同号版本混淆。
// 导出使用选项的稳定 ID，不依赖这段展示文本。
const versionOptions = computed(() =>
  versions.value.map((result) => ({
    value: result.id,
    label: t("multimodal.results.versionOption", {
      project: result.project,
      version: result.version,
      configVersion: result.configVersion,
    }),
  })),
);
// 卡片同时标明来源内当前/历史版本，历史始终可选择。
// 版本号只用于显示与来源内比较，不充当全局 ID。
const versionCards = computed(() =>
  versions.value.map((result) => ({
    id: result.id,
    label: t("multimodal.results.versionOption", {
      project: result.project,
      version: result.version,
      configVersion: result.configVersion,
    }),
    tag: t(
      isCurrent(result)
        ? "multimodal.results.current"
        : "multimodal.results.historical",
    ),
    className:
      result.id === resultId.value
        ? "rsp-version rsp-version--selected pd-12"
        : "rsp-version pd-12",
  })),
);
// 样本选项保留准确采样时间，不将序号当视频时间。
// 不为缺失或未抽样帧补造选项。
const sampleOptions = computed(
  () =>
    selected.value?.samples.map((item) => ({
      value: item.id,
      label: `${item.name} · ${t("multimodal.results.seconds", { time: item.time })}`,
    })) ?? [],
);
// 固定来源按已发布配置的 ID 查找；缺失元数据时仍展示稳定 ID。
const sourceReferences = computed(() => {
  const config = selected.value?.config;
  return [config?.inheritSourceId, config?.referenceSourceId]
    .filter((id): id is string => Boolean(id))
    .map((id) => {
      const source = props.state.sources.find((item) => item.id === id);
      return {
        id,
        label: source
          ? t("multimodal.results.sourceReference", {
              name: source.name,
              version: source.version,
            })
          : id,
      };
    });
});
// 时间格式化仅用于展示，历史截止仍比较原始时间戳。
// 不改变正式结果的 publishedAt 字段。
const publishedAt = computed(() =>
  utils.formatDateTime(selected.value?.publishedAt),
);
// 规范字段由选中结果自带的配置定义，避免新配置改变旧结果说明。
// 必填和类型标签通过本面板国际化键生成。
const fields = computed(
  () =>
    selected.value?.config.fields.map((field) => ({
      id: field.id,
      text: t("multimodal.results.field", {
        name: field.name,
        type: t("multimodal.results.fieldTypes." + field.type),
        required: t(
          field.required
            ? "multimodal.results.required"
            : "multimodal.results.optional",
        ),
      }),
    })) ?? [],
);
// 素材清单只展示引用地址，页面不会主动读取或打包素材字节。
const references = computed(
  () =>
    selected.value?.samples.map((item) => ({
      id: item.id,
      text: t("multimodal.results.reference", {
        id: item.id,
        image: item.image,
      }),
      context: `${item.videoId} / ${item.clipId} / ${item.time}`,
    })) ?? [],
);
// 对象详情保留来源标记，人工修订不会抹除继承身份。
// 未发布对象与当前工作台选择不参与此列表。
const objects = computed(
  () =>
    sample.value?.objects.map((object) => ({
      id: object.id,
      detail: t("multimodal.results.objectDetail", {
        category: object.category,
        tool: t("multimodal.results.tools." + object.tool),
        track: object.trackId,
      }),
      attributes: t("multimodal.results.attributes", {
        value: object.attributes,
      }),
      inherited: object.inherited,
    })) ?? [],
);
// 追溯以发布时刻截止，避免把后来的导出或重跑误认为当时的审核事实。
// 相同批次在发布之后的新动作不属于该发布版本的审核事实。
// 原始历史不排序写回，只对展示副本倒序排列。
const history = computed(() =>
  props.state.history
    .filter(
      (entry) =>
        selected.value &&
        entry.batchId === selected.value.batchId &&
        Date.parse(entry.at) <= Date.parse(selected.value.publishedAt),
    )
    .slice()
    .reverse()
    .map((entry) => ({
      id: entry.id,
      text: t("multimodal.results.historyEntry", {
        at: utils.formatDateTime(entry.at),
        actor: entry.actor,
        action: t(
          "multimodal.results.historyActions." + entry.action,
          entry.action,
        ),
      }),
    })),
);
// 轨迹键包含视频和片段，不能将不同片段同名对象合并。
const trajectories = computed(() => {
  const grouped = new Map<
    string,
    {
      id: string;
      label: string;
      frames: { id: string; time: number; label: string }[];
    }
  >();
  for (const frame of selected.value?.samples ?? []) {
    // 图片或无稳定轨迹 ID 的对象仅在样本详情显示。
    if (!frame.videoId || !frame.clipId) continue;
    for (const object of frame.objects) {
      if (!object.trackId) continue;
      const key = JSON.stringify([frame.videoId, frame.clipId, object.trackId]);
      const track = grouped.get(key) ?? {
        id: key,
        label: t("multimodal.results.trackDetail", {
          video: frame.videoId,
          clip: frame.clipId,
          track: object.trackId,
        }),
        frames: [],
      };
      // 同一轨迹在一帧只记一次，不把重复对象计为额外采样。
      if (!track.frames.some((item) => item.id === frame.id))
        track.frames.push({
          id: frame.id,
          time: frame.time,
          label: t("multimodal.results.trackFrame", {
            time: frame.time,
            name: frame.name,
          }),
        });
      grouped.set(key, track);
    }
  }
  return [...grouped.values()].map((track) => ({
    ...track,
    frames: track.frames.sort((a, b) => a.time - b.time),
  }));
});
// 读图使用正式版本的骨骼连接，独立于当前配置及正在返修的样本。
const skeletonEdges = computed(
  () =>
    selected.value?.config.skeletonEdges
      .split(/[,，]/)
      .map((edge) => edge.split("-").map(Number))
      .filter((edge) => edge.length === 2 && edge.every(Number.isInteger)) ??
    [],
);
// 点名顺序来自这个版本的骨骼规范，必须与其 points 索引对应。
// 未知点名不以当前配置名称补齐。
const pointNames = computed(
  () =>
    selected.value?.config.skeletonPoints
      .split(/[,，]/)
      .map((name) => name.trim()) ?? [],
);

/**
 * 最新只在同来源项目、同数据集内判定，不建立全局唯一最新结果。
 * 用途不同或项目不同的结果各自拥有当前版本。
 * 这里的版本比较不会改写任何继承和导出引用。
 */
function isCurrent(result: PublishedResult) {
  return !versions.value.some(
    (other) =>
      other.project === result.project &&
      other.config.datasetId === result.config.datasetId &&
      other.version > result.version,
  );
}

/**
 * 固定版本切换只改变本地浏览选择，不修改正式结果快照。
 * 输入必须是单个字符串 ID，不接受下拉的标签对象或数组。
 * 切换后统一由 watcher 选择该版本的第一个样本。
 */
function handleVersionChange(value: SelectValue) {
  // Select 的联合值只接收字符串 ID，拒绝多选或标签值。
  if (props.busy || typeof value !== "string") return;
  resultId.value = value;
}

/**
 * 从版本卡片的稳定标识选中快照，不依赖按钮显示名称。
 * 事件 currentTarget 指向卡片按钮，子标签点击仍归属同一版本。
 * 忙态由统一选择处理方法阻止。
 */
function handleVersionClick(event: MouseEvent) {
  const id =
    event.currentTarget instanceof HTMLElement
      ? event.currentTarget.dataset.resultId
      : "";
  if (id) handleVersionChange(id);
}

/**
 * 样本选择仅限已选正式版本，切换版本后由 watcher 复位。
 * 这里只存储浏览 ID，画布始终只读。
 * 导出目标仍是整个选中版本，不能被单样本选择缩减。
 */
function handleSampleChange(value: SelectValue) {
  if (typeof value === "string") sampleId.value = value;
}

/**
 * 发出已选快照的独立副本，由父组件负责导出、报告和下载。
 * format 为原生或明确的空间子集，不在组件内转换几何。
 * 素材字节、下载状态和失败处理均由父层负责。
 */
function handleExport(format: "native" | "coco" | "yolo") {
  // 忙态和未发布空态下不发送导出事件。
  if (props.busy || !selected.value) return;
  emit("export", utils.cloneDeep(selected.value), format);
}

/**
 * 按正式配置连接有效端点；缺失点不补造几何位置。
 * 连接只影响当前版本的可视化，不修改结果数据。
 * 返回对象不带 Vue 状态，SVG 只读取坐标。
 */
function skeletonLines(object: AnnotationObject) {
  return skeletonEdges.value.flatMap(([from, to], index) => {
    const first = object.points[from ?? -1];
    const last = object.points[to ?? -1];
    return first && last
      ? [{ id: index, x1: first[0], y1: first[1], x2: last[0], y2: last[1] }]
      : [];
  });
}

// 新版本发布后仍固定用户原选择；初次进入才默认选择已有最新版本。
watch(
  versions,
  () => {
    if (!versions.value.some((result) => result.id === resultId.value))
      resultId.value = versions.value[0]?.id ?? "";
  },
  { immediate: true },
);
// 每个版本有独立样本集合，不能沿用旧版本不存在的样本 ID。
watch(
  selected,
  () => {
    sampleId.value = selected.value?.samples[0]?.id ?? "";
  },
  { immediate: true },
);
</script>

<template>
  <section class="result-sets-panel flex-column gap-16">
    <header class="flex-between flex-wrap gap-8">
      <h2 class="font-lg m-0">{{ t("multimodal.results.title") }}</h2>
      <a-tag>{{ t("multimodal.results.mock") }}</a-tag>
    </header>
    <!-- 来源结构分组保留传统标签入口信息，与独立规范结果区分。 -->
    <div
      class="rsp-groups gap-12"
      :aria-label="t('multimodal.results.structure')"
    >
      <section class="rsp-group pd-16">
        <h3 class="font-md m-t-0 m-b-8">
          {{ t("multimodal.results.traditional") }}
        </h3>
        <p class="rsp-muted font-sm">
          {{ t("multimodal.results.traditionalNote") }}
        </p>
        <p v-if="!traditionalSources.length" class="rsp-muted font-sm">
          {{ t("multimodal.results.noTraditional") }}
        </p>
        <a-tag v-for="source in traditionalSources" :key="source.id">{{
          t("multimodal.results.sourceReference", {
            name: source.name,
            version: source.version,
          })
        }}</a-tag>
      </section>
      <section class="rsp-group pd-16">
        <h3 class="font-md m-t-0 m-b-8">
          {{ t("multimodal.results.multimodal") }}
        </h3>
        <a-select
          class="w-full"
          :value="resultId"
          :options="versionOptions"
          :disabled="busy || !versions.length"
          :aria-label="t('multimodal.results.selectVersion')"
          @change="handleVersionChange"
        />
      </section>
    </div>
    <a-empty v-if="!selected" :description="t('multimodal.results.empty')" />
    <template v-else>
      <a-alert
        type="info"
        show-icon
        :message="t('multimodal.results.fixedSnapshot')"
      />
      <!-- 历史版本与当前版本并列保留，点击固定选择而非修改结果。 -->
      <nav
        class="flex flex-wrap gap-8"
        :aria-label="t('multimodal.results.selectVersion')"
      >
        <button
          v-for="version in versionCards"
          :key="version.id"
          type="button"
          :class="version.className"
          :data-result-id="version.id"
          :aria-pressed="version.id === resultId"
          :disabled="busy"
          @click="handleVersionClick"
        >
          <span class="font-bold">{{ version.label }}</span>
          <span class="font-xs">{{ version.tag }}</span>
        </button>
      </nav>
      <div class="rsp-metadata gap-12 pd-16">
        <div>
          <span class="rsp-muted">{{ t("multimodal.results.project") }}</span>
          <p class="font-bold m-t-8 m-b-0">{{ selected.project }}</p>
        </div>
        <div>
          <span class="rsp-muted">{{ t("multimodal.results.dataset") }}</span>
          <p class="m-t-8 m-b-0">{{ selected.config.datasetId }}</p>
        </div>
        <div>
          <span class="rsp-muted">{{ t("multimodal.results.batch") }}</span>
          <p class="m-t-8 m-b-0">{{ selected.batchId }}</p>
        </div>
        <div>
          <span class="rsp-muted">{{
            t("multimodal.results.publishedAt")
          }}</span>
          <p class="m-t-8 m-b-0">{{ publishedAt }}</p>
        </div>
      </div>
      <!-- 导出范围说明始终紧邻按钮，不在点击下载后才揭示数据损失。 -->
      <section class="rsp-export flex-column gap-8 pd-16">
        <h3 class="font-md m-0">{{ t("multimodal.results.export") }}</h3>
        <p class="font-sm m-0">{{ t("multimodal.results.nativeNote") }}</p>
        <a-alert
          type="warning"
          show-icon
          :message="t('multimodal.results.conversionNote')"
        />
        <p class="rsp-muted font-sm m-0">
          {{ t("multimodal.results.referencesNote") }}
        </p>
        <div class="flex flex-wrap gap-8 m-t-8">
          <a-button
            type="primary"
            :disabled="busy"
            @click="handleExport('native')"
            >{{ t("multimodal.results.native") }}</a-button
          >
          <a-button :disabled="busy" @click="handleExport('coco')">{{
            t("multimodal.results.coco")
          }}</a-button>
          <a-button :disabled="busy" @click="handleExport('yolo')">{{
            t("multimodal.results.yolo")
          }}</a-button>
        </div>
      </section>
      <details class="rsp-details pd-12">
        <summary>
          {{
            t("multimodal.results.config", { version: selected.configVersion })
          }}
        </summary>
        <p v-for="field in fields" :key="field.id" class="font-sm">
          {{ field.text }}
        </p>
        <p class="font-sm font-bold">
          {{ t("multimodal.results.categories") }}
        </p>
        <p
          v-for="category in selected.config.categories"
          :key="category.id"
          class="font-sm"
        >
          {{ category.name }}: {{ category.attributes }}
        </p>
        <p class="font-sm font-bold">
          {{ t("multimodal.results.skeletonSchema") }}
        </p>
        <p class="font-sm">
          {{ selected.config.skeletonPoints }} /
          {{ selected.config.skeletonEdges }}
        </p>
        <p class="font-sm font-bold">{{ t("multimodal.results.prompt") }}</p>
        <pre class="rsp-pre font-sm">{{ selected.config.prompt }}</pre>
        <p class="font-sm font-bold">{{ t("multimodal.results.source") }}</p>
        <p v-if="!sourceReferences.length" class="font-sm">
          {{ t("multimodal.results.noSource") }}
        </p>
        <p v-for="source in sourceReferences" :key="source.id" class="font-sm">
          {{ source.label }}
        </p>
      </details>
      <a-select
        class="rsp-sample-select"
        :value="sampleId"
        :options="sampleOptions"
        :aria-label="t('multimodal.results.sample')"
        @change="handleSampleChange"
      />
      <div v-if="sample" class="rsp-content gap-16">
        <div class="flex-column gap-12">
          <!-- 已发布画布不可编辑，使用同一组件对照正式几何与素材。 -->
          <div inert>
            <AnnotationCanvas
              :image="sample.image"
              :objects="sample.objects"
              selected-id=""
              tool="rectangle"
            >
              <template #skeleton="{ object }">
                <g class="rsp-bones">
                  <line
                    v-for="line in skeletonLines(object)"
                    :key="line.id"
                    :x1="line.x1"
                    :x2="line.x2"
                    :y1="line.y1"
                    :y2="line.y2"
                  />
                  <text
                    v-for="(point, index) in object.points"
                    :key="index"
                    :x="point[0] + 10"
                    :y="point[1]"
                    class="rsp-point-label font-sm"
                    >{{ pointNames[index] }}</text
                  >
                </g>
              </template>
            </AnnotationCanvas>
          </div>
          <h3 class="font-md m-0">{{ t("multimodal.results.semantic") }}</h3>
          <pre class="rsp-pre font-sm m-0">{{ sample.semantic }}</pre>
          <details class="rsp-details pd-12">
            <summary>{{ t("multimodal.results.original") }}</summary>
            <pre class="rsp-pre font-sm">{{ sample.originalSemantic }}</pre>
          </details>
        </div>
        <aside class="rsp-group pd-16">
          <h3 class="font-md m-t-0">{{ t("multimodal.results.objects") }}</h3>
          <p v-if="!objects.length" class="rsp-muted">
            {{ t("multimodal.results.noObjects") }}
          </p>
          <article
            v-for="object in objects"
            :key="object.id"
            class="rsp-object pd-y-12"
          >
            <strong class="font-sm">{{ object.detail }}</strong>
            <p class="font-sm">{{ object.attributes }}</p>
            <a-tag>{{
              object.inherited
                ? t("multimodal.results.inherited")
                : t("multimodal.results.generated")
            }}</a-tag>
          </article>
        </aside>
      </div>
      <section class="rsp-group pd-16">
        <h3 class="font-md m-t-0">{{ t("multimodal.results.trajectory") }}</h3>
        <p class="rsp-muted font-sm">
          {{ t("multimodal.results.trajectoryNote") }}
        </p>
        <p v-if="!trajectories.length" class="rsp-muted font-sm">
          {{ t("multimodal.results.noTracks") }}
        </p>
        <!-- 每条轨迹独立列出实际帧时间，避免暗示跨片段追踪或自动插值。 -->
        <div
          v-for="track in trajectories"
          :key="track.id"
          class="rsp-track pd-y-12"
        >
          <strong class="font-sm">{{ track.label }}</strong>
          <div class="flex flex-wrap gap-8 m-t-8">
            <a-tag v-for="frame in track.frames" :key="frame.id">{{
              frame.label
            }}</a-tag>
          </div>
        </div>
      </section>
      <details class="rsp-details pd-12">
        <summary>{{ t("multimodal.results.materialReferences") }}</summary>
        <p class="rsp-muted font-sm">
          {{ t("multimodal.results.referencesNote") }}
        </p>
        <div v-for="reference in references" :key="reference.id" class="m-t-12">
          <p class="font-sm m-0">{{ reference.text }}</p>
          <p class="rsp-muted font-xs m-t-4 m-b-0">{{ reference.context }}</p>
        </div>
      </details>
      <details class="rsp-details pd-12">
        <summary>{{ t("multimodal.results.history") }}</summary>
        <p v-if="!history.length" class="rsp-muted font-sm">
          {{ t("multimodal.results.noHistory") }}
        </p>
        <p v-for="entry in history" :key="entry.id" class="font-sm">
          {{ entry.text }}
        </p>
      </details>
    </template>
  </section>
</template>

<style scoped>
/* 正式版本面板保持自身最小宽度，不撑破父页面工作区。 */
.result-sets-panel {
  color: var(--dm-text);
  min-width: 0;
}
.rsp-groups {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.rsp-group,
.rsp-export,
.rsp-metadata {
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-layout);
}
/* 版本卡片是普通选择按钮，遵循主题状态而非单独建立色板。 */
.rsp-version {
  display: flex;
  flex-direction: column;
  gap: 6px;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  text-align: left;
  cursor: pointer;
}
.rsp-version--selected {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.rsp-version:disabled {
  cursor: default;
}
.rsp-metadata {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.rsp-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  align-items: start;
}
/* 来源、语义和素材路径均可能超长，允许换行而不裁掉身份信息。 */
.rsp-details {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.rsp-details summary {
  cursor: pointer;
}
.rsp-muted {
  color: var(--dm-text-2);
}
.rsp-pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.rsp-sample-select {
  width: min(460px, 100%);
}
.rsp-object,
.rsp-track {
  border-bottom: 1px solid var(--dm-border-2);
  overflow-wrap: anywhere;
}
.rsp-bones {
  fill: none;
}
.rsp-point-label {
  fill: var(--dm-text);
  stroke: var(--dm-bg-container);
  stroke-width: 2px;
  paint-order: stroke;
  pointer-events: none;
}
/* 窄屏保持正式快照与导出入口可达，避免侧栏压缩画布。 */
@media (max-width: 1080px) {
  .rsp-content,
  .rsp-groups {
    grid-template-columns: minmax(0, 1fr);
  }
  .rsp-metadata {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
