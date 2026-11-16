<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import type { SelectValue } from "ant-design-vue/es/select";
import type {
  AnnotationObject,
  DesignAction,
  DesignBatch,
  DesignSample,
  DesignState,
  ToolKind,
} from "@/api/multimodal-design/types";
import AnnotationCanvas from "./AnnotationCanvas.vue";

const props = defineProps<{
  state: DesignState;
  batch: DesignBatch | null;
  busy: boolean;
}>();
const emit = defineEmits<{
  action: [action: DesignAction];
  "dirty-change": [change: { batchId: string; dirty: boolean }];
}>();
const { t } = useI18n();
type Scope = "frame" | "range" | "clip";
const sampleId = ref("");
const draft = ref<DesignSample | null>(null);
const selectedId = ref("");
const tool = ref<ToolKind>("rectangle");
const scope = ref<Scope>("frame");
const rangeStart = ref(1);
const rangeEnd = ref(1);
const previewStamp = ref("");
const reason = ref("");
// 只按批次快照决定编辑能力；不随页面正在配置的新规范改变。
const config = computed(() => props.batch?.config);
const editable = computed(
  () => props.batch?.status === "review" || props.batch?.status === "rework",
);
const locked = computed(() => !editable.value || props.busy);
// 成员选择按 ID 而非列表下标，父层重排不会指向另一个样本。
const source = computed(
  () =>
    props.batch?.samples.find((sample) => sample.id === sampleId.value) ?? null,
);
const currentIndex = computed(
  () =>
    props.batch?.samples.findIndex((sample) => sample.id === sampleId.value) ??
    -1,
);
// 原始语义也参与快照比较，防止取消或提交时悄悄覆盖来源字段。
const dirty = computed(
  () => JSON.stringify(draft.value) !== JSON.stringify(source.value),
);
const selectionLocked = computed(() => props.busy || dirty.value);
const decisionLocked = computed(() => props.busy || dirty.value);
const rejectLocked = computed(
  () => decisionLocked.value || !reason.value.trim(),
);
// 找不到当前对象时详情面板收起，不回退修改另一对象。
const selectedObject = computed(() =>
  draft.value?.objects.find((object) => object.id === selectedId.value),
);
// 图片没有片段语义；视频范围必须同时匹配素材与片段身份。
const hasClip = computed(() =>
  Boolean(source.value?.videoId && source.value.clipId),
);
const clipFrames = computed(
  () =>
    props.batch?.samples
      .map((sample, index) => ({ sample, index }))
      .filter(
        ({ sample }) =>
          source.value &&
          sample.videoId === source.value.videoId &&
          sample.clipId === source.value.clipId,
      ) ?? [],
);
const rangeInvalid = computed(() => {
  // 单帧修改不需要额外的片段边界。
  if (scope.value === "frame") return false;
  if (!hasClip.value) return true;
  if (scope.value === "clip") return false;
  const start = rangeStart.value - 1;
  const end = rangeEnd.value - 1;
  // 必须包含当前帧，防止预览范围与 API 始终更新当前帧的行为不同。
  return (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start > currentIndex.value ||
    end < currentIndex.value ||
    start > end ||
    start < 0 ||
    end >= (props.batch?.samples.length ?? 0) ||
    clipFrames.value.filter(({ index }) => index >= start && index <= end)
      .length !==
      end - start + 1
  );
});
const affectedFrames = computed(() => {
  // 非法范围不展示貌似合法的部分预览。
  if (rangeInvalid.value || !source.value) return [];
  if (scope.value === "frame")
    return [{ sample: source.value, index: currentIndex.value }];
  return clipFrames.value.filter(
    ({ index }) =>
      scope.value === "clip" ||
      (index >= rangeStart.value - 1 && index <= rangeEnd.value - 1),
  );
});
// 预览指纹覆盖全部提交内容；任意编辑后必须重新确认影响。
const stamp = computed(() =>
  JSON.stringify({
    batchId: props.batch?.id,
    draft: draft.value,
    scope: scope.value,
    start: rangeStart.value,
    end: rangeEnd.value,
  }),
);
const previewVisible = computed(
  () => previewStamp.value !== "" && previewStamp.value === stamp.value,
);
const saveLocked = computed(
  () =>
    locked.value || !dirty.value || rangeInvalid.value || !previewVisible.value,
);
const previewLocked = computed(
  () => locked.value || !dirty.value || rangeInvalid.value,
);
// 对象列表保留原始身份，展示标签单独生成，不修改 API 数据。
const sampleOptions = computed(
  () =>
    props.batch?.samples.map((sample, index) => ({
      value: sample.id,
      label: `${index + 1}. ${sample.name} · ${t("multimodal.workbench.seconds", { time: sample.time })}`,
    })) ?? [],
);
const objectOptions = computed(
  () =>
    draft.value?.objects.map((object) => ({
      value: object.id,
      label: `${object.category || t("multimodal.workbench.tools." + object.tool)} · ${object.id}`,
    })) ?? [],
);
const categoryOptions = computed(
  () =>
    config.value?.categories.map((category) => ({
      value: category.name,
      label: category.name,
    })) ?? [],
);
// 只提供本批次规范允许的工具，不因当前配置新增工具而扩权。
const toolOptions = computed(
  () =>
    config.value?.tools.map((value) => ({
      value,
      label: t("multimodal.workbench.tools." + value),
    })) ?? [],
);
// 控制点的无障碍标签在脚本层组织，模板只绑定结果。
const controlPoints = computed(
  () =>
    selectedObject.value?.points.map((point, index) => ({
      index,
      x: point[0],
      y: point[1],
      label: t("multimodal.workbench.point", { index: index + 1 }),
      xLabel: t("multimodal.workbench.xCoordinate", { index: index + 1 }),
      yLabel: t("multimodal.workbench.yCoordinate", { index: index + 1 }),
    })) ?? [],
);
const pointNames = computed(
  () =>
    config.value?.skeletonPoints
      .split(/[,，]/)
      .map((name) => name.trim())
      .filter(Boolean) ?? [],
);
const skeletonHelp = computed(() =>
  selectedObject.value?.tool === "skeleton"
    ? t("multimodal.workbench.skeletonSize", { count: pointNames.value.length })
    : "",
);
// 骨骼边遵循批次保存的零基索引连接，不擅自连接相邻点。
const skeletonEdges = computed(
  () =>
    config.value?.skeletonEdges
      .split(/[,，]/)
      .map((edge) => edge.trim().split("-").map(Number))
      .filter((edge) => edge.length === 2 && edge.every(Number.isInteger)) ??
    [],
);
// 继承和参考均来自运行时固定配置，此面板不改变复用来源。
const sources = computed(() =>
  props.state.sources.filter(
    (item) =>
      item.id === config.value?.inheritSourceId ||
      item.id === config.value?.referenceSourceId,
  ),
);
const fields = computed(
  () =>
    config.value?.fields.map((field) => ({
      id: field.id,
      label: t("multimodal.workbench.fieldRule", {
        name: field.name,
        type: t("multimodal.workbench.fieldTypes." + field.type),
        required: t(
          field.required
            ? "multimodal.workbench.required"
            : "multimodal.workbench.optional",
        ),
        options: field.options,
      }),
    })) ?? [],
);
// 历史只追溯本批次，其他任务审核记录不能混入。
const history = computed(() =>
  props.state.history
    .filter((entry) => entry.batchId === props.batch?.id)
    .slice()
    .reverse()
    .map((entry) => ({
      id: entry.id,
      text: t("multimodal.workbench.historyEntry", {
        at: utils.formatDateTime(entry.at),
        actor: entry.actor,
        action: t(
          "multimodal.workbench.historyActions." + entry.action,
          entry.action,
        ),
      }),
    })),
);
// 对象变更明细展示具体类别、属性和几何，补充受影响帧的计数预览。
// 新增/删除与语义明确标为当前帧，不冒充整个范围的空间修改。
const previewChanges = computed(
  () =>
    draft.value?.objects.map((object) => ({
      id: object.id,
      label: t("multimodal.workbench.previewObject", {
        id: object.id,
        category: object.category,
        attributes: object.attributes,
        points: JSON.stringify(object.points),
      }),
    })) ?? [],
);
// 删除对象只列当前帧已有但草稿移除的身份，其他帧对象继续保留。
const removedObjects = computed(
  () =>
    source.value?.objects
      .filter(
        (object) =>
          !draft.value?.objects.some((edited) => edited.id === object.id),
      )
      .map((object) => object.id)
      .join(", ") ?? "",
);
const impactRows = computed(() =>
  affectedFrames.value.map(({ sample }) => ({
    id: sample.id,
    label:
      sample.id === sampleId.value
        ? t("multimodal.workbench.previewCurrent", {
            count: draft.value?.objects.length ?? 0,
          })
        : t("multimodal.workbench.previewFrame", {
            name: sample.name,
            time: sample.time,
            count: sample.objects.filter((object) =>
              draft.value?.objects.some(
                (edited) => edited.trackId && edited.trackId === object.trackId,
              ),
            ).length,
          }),
  })),
);

/**
 * 同步当前样本快照；原始语义与对象始终留在 props，不就地修改。
 * 草稿与输入快照分离，取消只影响本组件。
 * 成功保存后父层的新样本引用也复用这条同步路径。
 */
function handleReset() {
  draft.value = source.value ? utils.cloneDeep(source.value) : null;
  selectedId.value = draft.value?.objects[0]?.id ?? "";
  scope.value = "frame";
  rangeStart.value = currentIndex.value + 1;
  rangeEnd.value = currentIndex.value + 1;
  previewStamp.value = "";
}

/**
 * 选择由父组件传入的批次成员；存在草稿时保留当前帧，避免丢失修改。
 * value 是成员 ID，不能按图片名称推断成员。
 * 用户必须先保存或放弃当前帧，再切换到另一帧。
 */
function handleSampleChange(value: SelectValue) {
  // 事件处理也保留状态守卫，不能只依赖按钮视觉禁用。
  if (selectionLocked.value || typeof value !== "string") return;
  sampleId.value = value;
}

/**
 * 画布返回新数组；人工新增对象使用规范第一个类别，已有类别不覆盖。
 * 数组中的坐标仍属于当前帧，不扩散到所选时间范围。
 * 默认类别仅在对象尚未选择类别时补入。
 */
function handleObjectsChange(objects: AnnotationObject[]) {
  // 非审核/返修态的画布更新不能进入本地草稿。
  if (locked.value || !draft.value) return;
  draft.value.objects = objects.map((object) => ({
    ...object,
    category: object.category || config.value?.categories[0]?.name || "",
  }));
}

/**
 * 选中只影响详情面板，不触发业务保存。
 * 画布与下拉使用同一个稳定对象 ID。
 * 此状态不属于提交样本，不制造未保存提示。
 */
function handleSelect(id: SelectValue) {
  // 下拉组件可能返回多选或数字，只接收单个字符串对象 ID。
  if (typeof id === "string") selectedId.value = id;
}

/**
 * 仅替换当前对象的一个控制点，并限制在固定画布坐标内。
 * axis 为 X/Y 轴索引，index 为对象点序。
 * 不做点排序，避免破坏骨骼命名与多边形顶点关系。
 */
function handlePointChange(
  value: number | string | null,
  index: number,
  axis: 0 | 1,
) {
  // 清空数字输入时保留上次合法坐标，不将空值转换为零点。
  if (locked.value || !selectedObject.value || value === null || value === "")
    return;
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate)) return;
  selectedObject.value.points = selectedObject.value.points.map(
    (point, pointIndex) => {
      // 未命中的点不需要任何几何转换。
      if (pointIndex !== index) return point;
      const next: [number, number] = [...point];
      next[axis] = Math.max(0, Math.min(axis === 0 ? 1000 : 600, coordinate));
      return next;
    },
  );
}

/**
 * 删除只落入当前帧草稿，跨帧预览不会伪造轨迹删除。
 * 其他帧已有对象继续保留各自位置和身份。
 * 删除后选择本帧剩余首个对象，避免详情引用孤立对象。
 */
function handleDeleteObject() {
  if (locked.value || !draft.value) return;
  draft.value.objects = draft.value.objects.filter(
    (object) => object.id !== selectedId.value,
  );
  selectedId.value = draft.value.objects[0]?.id ?? "";
}

/**
 * 在无持久化副作用的前提下确认这次草稿和范围的影响。
 * 预览指纹绑定内容和范围，不能复用较早的确认。
 * 只建立本地确认状态，审核历史由保存 API 产生。
 */
function handlePreview() {
  // 范围非法或尚无修改时不能建立有效预览指纹。
  if (previewLocked.value) return;
  previewStamp.value = stamp.value;
}

/**
 * 事件只带当前样本与明确范围，几何保留规则由父组件 API 执行。
 * range 使用批次成员的零基闭区间，界面显示序号从 1 开始。
 * 提交副本防止父层异步操作与继续编辑共享对象。
 */
function handleSave() {
  // API 成功后的快照回传前保留草稿，失败不会伪装成保存完成。
  if (saveLocked.value || !props.batch || !draft.value) return;
  const affected = affectedFrames.value;
  const range: [number, number] = [
    affected[0]?.index ?? currentIndex.value,
    affected[affected.length - 1]?.index ?? currentIndex.value,
  ];
  emit("action", {
    type: "edit-sample",
    batchId: props.batch.id,
    sample: utils.cloneDeep(draft.value),
    scope: scope.value,
    range,
  });
  previewStamp.value = "";
}

/**
 * 通过仅向父层请求推进本级；最后一级发布保持父层整批语义。
 * 本地未保存修订必须先处理，不能隐式连带保存。
 * 组件不自行创建正式结果，也不预判父层提交成功。
 */
function handleApprove() {
  if (props.batch?.status !== "review" || decisionLocked.value) return;
  emit("action", { type: "approve", batchId: props.batch.id });
}

/**
 * 驳回必须提交去除首尾空白后的原因，不能隐式丢弃未保存修改。
 * 原因来自当前批次，切换批次后清空。
 * 父层负责返修状态、重提及从首级重审的实际转换。
 */
function handleReject() {
  if (props.batch?.status !== "review" || rejectLocked.value) return;
  emit("action", {
    type: "reject",
    batchId: props.batch.id,
    reason: reason.value.trim(),
  });
}

/**
 * 连接只读取当前对象点位，缺失端点不伪造位置。
 * 零基连接索引来源于批次配置快照。
 * 返回渲染用线段，不修改对象 points 或生成额外点。
 */
function skeletonLines(object: AnnotationObject) {
  return skeletonEdges.value.flatMap(([from, to], index) => {
    const first = object.points[from ?? -1];
    const last = object.points[to ?? -1];
    // 缺失端点留待规范校验；画布不补零坐标连接。
    return first && last
      ? [{ id: index, x1: first[0], y1: first[1], x2: last[0], y2: last[1] }]
      : [];
  });
}

// 切换批次按新批次第一个样本开始，审核原因不跨批次带入。
watch(
  () => props.batch?.id,
  () => {
    sampleId.value = props.batch?.samples[0]?.id ?? "";
    reason.value = "";
    tool.value = props.batch?.config.tools[0] ?? "rectangle";
  },
  { immediate: true },
);
// 整体状态替换会给无关批次分配新引用，不能据此覆盖当前人工修订。
// 身份变化或当前样本内容真正更新时，才按最新保存结果回填草稿。
watch(
  [() => props.batch?.id, source],
  ([batchId, sample], [previousBatchId, previousSample]) => {
    // 同批次同内容代表其他任务的 tick 或历史更新，保留当前帧及预览。
    if (batchId === previousBatchId && utils.isEqual(sample, previousSample))
      return;
    handleReset();
  },
  { immediate: true },
);
// 同步通知父层，确保同一轮输入之后的任务动作也受未保存门禁保护。
// 不缓存多个草稿；保存回传或明确放弃会自然发出 dirty:false。
watch(
  dirty,
  (value) =>
    emit("dirty-change", { batchId: props.batch?.id ?? "", dirty: value }),
  { immediate: true, flush: "sync" },
);
</script>

<template>
  <section class="review-workbench flex-column gap-16">
    <header class="flex-between flex-wrap gap-8">
      <h2 class="font-lg m-0">{{ t("multimodal.workbench.title") }}</h2>
      <a-tag>{{ t("multimodal.workbench.mock") }}</a-tag>
    </header>
    <a-empty v-if="!batch" :description="t('multimodal.workbench.empty')" />
    <template v-else>
      <!-- 状态限制同时出现在说明、表单和画布交互层。 -->
      <a-alert
        v-if="!editable"
        type="info"
        show-icon
        :message="t('multimodal.workbench.readOnly')"
      />
      <a-alert
        v-if="batch.rejection"
        type="warning"
        show-icon
        :message="
          t('multimodal.workbench.rejection', { reason: batch.rejection })
        "
      />
      <div class="flex items-center flex-wrap gap-12">
        <label for="rw-sample">{{ t("multimodal.workbench.sample") }}</label>
        <a-select
          id="rw-sample"
          class="rw-sample-select"
          :value="sampleId"
          :options="sampleOptions"
          :disabled="selectionLocked"
          @change="handleSampleChange"
        />
        <a-tag>{{
          t("multimodal.workbench.config", { version: batch.configVersion })
        }}</a-tag>
      </div>
      <a-empty
        v-if="!draft"
        :description="t('multimodal.workbench.noSamples')"
      />
      <template v-else>
        <!-- 时间与身份始终可见，避免同名轨迹在不同片段被误认。 -->
        <div class="rw-context flex flex-wrap gap-16 pd-12 font-sm">
          <span
            >{{ t("multimodal.workbench.video") }}:
            {{ draft.videoId || t("multimodal.workbench.imageSample") }}</span
          >
          <span
            >{{ t("multimodal.workbench.clip") }}:
            {{ draft.clipId || t("multimodal.workbench.imageSample") }}</span
          >
          <span
            >{{ t("multimodal.workbench.time") }}:
            {{ t("multimodal.workbench.seconds", { time: draft.time }) }}</span
          >
          <span
            >{{ t("multimodal.workbench.sampleStatus") }}:
            {{ t("multimodal.workbench.statuses." + draft.status) }}</span
          >
        </div>
        <div class="rw-grid gap-16">
          <div class="flex-column gap-12">
            <a-radio-group
              v-model:value="tool"
              :options="toolOptions"
              option-type="button"
              :disabled="locked"
            />
            <!-- inert 阻止只读画布产生新增或拖动，仍通过对象列表查看详情。 -->
            <div :inert="locked">
              <AnnotationCanvas
                :key="sampleId"
                :image="draft.image"
                :objects="draft.objects"
                :selected-id="selectedId"
                :tool="tool"
                @update:objects="handleObjectsChange"
                @select="handleSelect"
              >
                <template #skeleton="{ object }">
                  <g class="rw-bones">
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
                      class="rw-point-label font-sm"
                      >{{ pointNames[index] }}</text
                    >
                  </g>
                </template>
              </AnnotationCanvas>
            </div>
            <p class="rw-muted font-sm m-0">
              {{ t("multimodal.workbench.coordinate") }}
            </p>
            <p v-if="editable" class="rw-muted font-sm m-0">
              {{ t("multimodal.workbench.drawHint") }}
            </p>
            <label for="rw-semantic" class="font-bold">{{
              t("multimodal.workbench.semantic")
            }}</label>
            <a-textarea
              id="rw-semantic"
              v-model:value="draft.semantic"
              :rows="5"
              :disabled="locked"
            />
            <!-- 原输出独立显示，人工修订不会覆盖此来源字段。 -->
            <details class="rw-details pd-12">
              <summary>{{ t("multimodal.workbench.original") }}</summary>
              <pre class="rw-pre font-sm m-t-12 m-b-0">{{
                draft.originalSemantic || t("multimodal.workbench.noSemantic")
              }}</pre>
            </details>
          </div>
          <aside class="rw-inspector flex-column gap-12 pd-16">
            <h3 class="font-md m-0">{{ t("multimodal.workbench.objects") }}</h3>
            <a-select
              v-if="objectOptions.length"
              :value="selectedId"
              :options="objectOptions"
              :disabled="busy"
              @change="handleSelect"
            />
            <p v-else class="rw-muted m-0">
              {{ t("multimodal.workbench.noObjects") }}
            </p>
            <a-form
              v-if="selectedObject"
              layout="vertical"
              class="rw-object-form"
            >
              <!-- 类别、属性和坐标均修改本地对象，轨迹身份保持只读。 -->
              <a-form-item :label="t('multimodal.workbench.category')">
                <a-select
                  v-model:value="selectedObject.category"
                  :options="categoryOptions"
                  :disabled="locked"
                />
              </a-form-item>
              <a-form-item :label="t('multimodal.workbench.attributes')">
                <a-textarea
                  v-model:value="selectedObject.attributes"
                  :rows="2"
                  :disabled="locked"
                />
              </a-form-item>
              <p class="rw-muted font-sm">
                {{ t("multimodal.workbench.track") }}:
                {{ selectedObject.trackId }}
              </p>
              <a-tag>{{
                selectedObject.inherited
                  ? t("multimodal.workbench.inherited")
                  : t("multimodal.workbench.generated")
              }}</a-tag>
              <p v-if="skeletonHelp" class="rw-muted font-sm">
                {{ skeletonHelp }}
              </p>
              <div
                v-for="point in controlPoints"
                :key="point.index"
                class="rw-point-row items-center gap-8 m-t-8"
              >
                <span class="font-sm">{{ point.label }}</span>
                <a-input-number
                  :value="point.x"
                  :min="0"
                  :max="1000"
                  :disabled="locked"
                  :aria-label="point.xLabel"
                  @change="handlePointChange($event, point.index, 0)"
                />
                <a-input-number
                  :value="point.y"
                  :min="0"
                  :max="600"
                  :disabled="locked"
                  :aria-label="point.yLabel"
                  @change="handlePointChange($event, point.index, 1)"
                />
              </div>
              <a-button
                danger
                class="m-t-12"
                :disabled="locked"
                @click="handleDeleteObject"
                >{{ t("multimodal.workbench.removeObject") }}</a-button
              >
            </a-form>
            <details class="rw-details pd-12">
              <summary>{{ t("multimodal.workbench.schema") }}</summary>
              <p class="font-sm">
                {{
                  config?.outputFormat === "structured"
                    ? t("multimodal.workbench.structuredOutput")
                    : t("multimodal.workbench.textOutput")
                }}
              </p>
              <p v-for="field in fields" :key="field.id" class="font-sm">
                {{ field.label }}
              </p>
              <p class="font-sm font-bold">
                {{ t("multimodal.workbench.categories") }}
              </p>
              <p
                v-for="category in config?.categories"
                :key="category.id"
                class="font-sm"
              >
                {{ category.name }}: {{ category.attributes }}
              </p>
              <p class="font-sm font-bold">
                {{ t("multimodal.workbench.skeletonSchema") }}
              </p>
              <p class="font-sm rw-wrap">
                {{ config?.skeletonPoints }} / {{ config?.skeletonEdges }}
              </p>
              <p class="font-sm font-bold">
                {{ t("multimodal.workbench.prompt") }}
              </p>
              <p class="font-sm rw-wrap">{{ config?.prompt }}</p>
              <p class="font-sm font-bold">
                {{ t("multimodal.workbench.source") }}
              </p>
              <p v-if="!sources.length" class="font-sm">
                {{ t("multimodal.workbench.noSource") }}
              </p>
              <p v-for="item in sources" :key="item.id" class="font-sm">
                {{
                  t("multimodal.workbench.sourceReference", {
                    name: item.name,
                    version: item.version,
                  })
                }}
              </p>
            </details>
          </aside>
        </div>
        <!-- 预览与确认并列，修改任意草稿字段后确认按钮会重新禁用。 -->
        <div v-if="editable" class="rw-edit-panel flex-column gap-12 pd-16">
          <a-alert
            v-if="dirty"
            type="warning"
            show-icon
            :message="t('multimodal.workbench.unsaved')"
          />
          <label class="font-bold">{{ t("multimodal.workbench.scope") }}</label>
          <a-radio-group v-model:value="scope" :disabled="locked">
            <a-radio-button value="frame">{{
              t("multimodal.workbench.frame")
            }}</a-radio-button>
            <a-radio-button value="range" :disabled="!hasClip">{{
              t("multimodal.workbench.range")
            }}</a-radio-button>
            <a-radio-button value="clip" :disabled="!hasClip">{{
              t("multimodal.workbench.entireClip")
            }}</a-radio-button>
          </a-radio-group>
          <div v-if="scope === 'range'" class="flex flex-wrap gap-12">
            <label class="flex-column gap-4"
              >{{ t("multimodal.workbench.rangeStart")
              }}<a-input-number
                v-model:value="rangeStart"
                :min="1"
                :max="batch.samples.length"
                :disabled="locked"
            /></label>
            <label class="flex-column gap-4"
              >{{ t("multimodal.workbench.rangeEnd")
              }}<a-input-number
                v-model:value="rangeEnd"
                :min="1"
                :max="batch.samples.length"
                :disabled="locked"
            /></label>
          </div>
          <a-alert
            v-if="rangeInvalid"
            type="error"
            show-icon
            :message="t('multimodal.workbench.invalidRange')"
          />
          <p class="rw-muted font-sm m-0">
            {{ t("multimodal.workbench.geometryBoundary") }}
          </p>
          <div
            v-if="previewVisible"
            class="rw-preview pd-12"
            aria-live="polite"
          >
            <strong>{{ t("multimodal.workbench.previewTitle") }}</strong>
            <!-- 具体内容与帧列表共同构成确认依据，数量相同不代表变更相同。 -->
            <pre class="rw-pre font-sm">{{
              t("multimodal.workbench.previewSemantic", {
                semantic: draft.semantic,
              })
            }}</pre>
            <p
              v-for="change in previewChanges"
              :key="change.id"
              class="rw-wrap font-sm"
            >
              {{ change.label }}
            </p>
            <p v-if="removedObjects" class="rw-wrap font-sm">
              {{
                t("multimodal.workbench.previewRemoved", {
                  ids: removedObjects,
                })
              }}
            </p>
            <p class="font-sm">
              {{
                t("multimodal.workbench.previewSummary", {
                  count: affectedFrames.length,
                })
              }}
            </p>
            <p v-for="row in impactRows" :key="row.id" class="font-sm">
              {{ row.label }}
            </p>
          </div>
          <div class="flex flex-wrap gap-8">
            <a-button :disabled="previewLocked" @click="handlePreview">{{
              t("multimodal.workbench.preview")
            }}</a-button>
            <a-button
              type="primary"
              :disabled="saveLocked"
              :loading="busy"
              @click="handleSave"
              >{{ t("multimodal.workbench.confirmApply") }}</a-button
            >
            <a-button :disabled="busy || !dirty" @click="handleReset">{{
              t("multimodal.workbench.reset")
            }}</a-button>
          </div>
          <p class="rw-muted font-xs m-0">
            {{ t("multimodal.workbench.previewRequired") }}
          </p>
        </div>
      </template>
      <!-- 审核动作始终针对整批，返修状态只允许保存，不提供越级发布。 -->
      <div
        v-if="batch.status === 'review'"
        class="rw-review-panel flex-column gap-12 pd-16"
      >
        <strong>{{
          t("multimodal.workbench.reviewLevel", {
            level: batch.reviewLevel,
            total: batch.config.reviewLevels,
          })
        }}</strong>
        <p class="rw-muted font-sm m-0">
          {{ t("multimodal.workbench.publishRule") }}
        </p>
        <div data-review-reason>
          <label for="rw-reason">{{
            t("multimodal.workbench.rejectReason")
          }}</label>
          <a-textarea
            id="rw-reason"
            v-model:value="reason"
            class="m-t-8"
            :rows="2"
            :disabled="busy"
            :placeholder="t('multimodal.workbench.rejectPlaceholder')"
          />
        </div>
        <div class="flex flex-wrap gap-8">
          <a-button
            type="primary"
            :disabled="decisionLocked"
            :loading="busy"
            @click="handleApprove"
            >{{ t("multimodal.workbench.approve") }}</a-button
          >
          <a-button danger :disabled="rejectLocked" @click="handleReject">{{
            t("multimodal.workbench.reject")
          }}</a-button>
        </div>
      </div>
      <details class="rw-details pd-12">
        <summary>{{ t("multimodal.workbench.history") }}</summary>
        <p v-if="!history.length" class="rw-muted font-sm">
          {{ t("multimodal.workbench.noHistory") }}
        </p>
        <p v-for="entry in history" :key="entry.id" class="font-sm">
          {{ entry.text }}
        </p>
      </details>
    </template>
  </section>
</template>

<style scoped>
/* 子面板置于主页面内，不重复实现页面头部或业务路由布局。 */
.review-workbench {
  color: var(--dm-text);
  min-width: 0;
}
.rw-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  align-items: start;
}
.rw-sample-select {
  width: min(460px, 100%);
}
/* 说明区与编辑区共用主题背景，在深浅主题下保持层次。 */
.rw-context,
.rw-inspector,
.rw-edit-panel,
.rw-review-panel {
  background: var(--dm-bg-layout);
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.rw-inspector {
  min-width: 0;
}
.rw-details {
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
}
.rw-details summary {
  cursor: pointer;
}
.rw-muted {
  color: var(--dm-text-2);
}
/* 原始 JSON 与历史长文本可换行，不能撑破工作台列宽。 */
.rw-pre,
.rw-wrap {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.rw-preview {
  border: 1px solid var(--dm-primary);
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.rw-point-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 80px 80px;
}
.rw-point-row :deep(.ant-input-number) {
  width: 100%;
}
.rw-point-label {
  fill: var(--dm-text);
  stroke: var(--dm-bg-container);
  stroke-width: 2px;
  paint-order: stroke;
  pointer-events: none;
}
.rw-bones {
  fill: none;
}
/* 受限宽度下按职责纵向排列，不压缩坐标输入或覆盖操作按钮。 */
@media (max-width: 1080px) {
  .rw-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
