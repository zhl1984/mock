<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { BorderOutlined } from "@ant-design/icons-vue";
import {
  scenarioIframeApi,
  type ScenarioIframeLabel,
} from "@/views/scenario-iframe/api";
import type {
  ScenarioCollectResponse,
  ScenarioLayoutMessageProps,
} from "@/views/scenario-iframe/type";
import type { MessageHandle } from "@/views/scenario-iframe/messages/message";
import ObjectCard from "./annotation-objects/ObjectCard.vue";
import { AnnotationObjects } from "./annotation-objects/data";
import { collectObjects } from "./annotation-objects/collection";
import type {
  DisplayUpdate,
  ObjectRecord,
  SegmentRange,
} from "./annotation-objects/types";
import { validMeta, validateObjects } from "./annotation-objects/validation";
import { isAnnotationPanelReadonly } from "./annotationPermission";

const props = defineProps<ScenarioLayoutMessageProps>();
const emit = defineEmits<{
  ready: [];
  state: [
    value: {
      annotations: NonNullable<
        Awaited<ReturnType<typeof scenarioIframeApi.queryAnnotations>>["FRAME"]
      >;
    },
  ];
  tool: [
    value: {
      labelId: number;
      tool: string;
      color: string | null;
      labelName: string;
      config: ScenarioIframeLabel;
    },
  ];
  sync: [value: DisplayUpdate];
  remove: [value: { annotationIds: string[] }];
  frameLocate: [value: { frameId: number }];
}>();
const route = useRoute();
const { t } = useI18n();
const data = new AnnotationObjects();
const items = shallowRef<ObjectRecord[]>([]);
const relationIndex = shallowRef(data.relations());
const labels = shallowRef<ScenarioIframeLabel[]>([]);
const loading = ref(false),
  loaded = ref(false),
  initialized = ref(false);
const segmentId = ref<number | string | null>(null);
const segments = shallowRef<
  { id: number | string | null; start: number | null; end: number | null }[]
>([]);
const range = computed<SegmentRange | null>(() => {
  const entry = segments.value.find((item) => item.id === segmentId.value);
  return segmentId.value !== null &&
    entry &&
    entry.start !== null &&
    entry.end !== null &&
    entry.end >= entry.start
    ? { start: entry.start, end: entry.end }
    : null;
});
const visible = computed(() =>
  // 同帧沿用稳定顺序，缺失帧号排最后，不修改保存集合。
  items.value
    .filter(
      (item) =>
        range.value &&
        typeof item.meta.time === "number" &&
        item.meta.time >= range.value.start &&
        item.meta.time <= range.value.end,
    )
    .sort(
      (a, b) =>
        (a.meta.frameIndex ?? Infinity) - (b.meta.frameIndex ?? Infinity),
    ),
);
const disabled = computed(
  () =>
    !loaded.value ||
    !initialized.value ||
    isAnnotationPanelReadonly(route.query),
);
const touched = ref(new Set<string>());
const submitted = ref(false),
  validateVersion = ref(0);
const relationErrors = ref<Record<string, string>>({});
const removing = ref(new Set<string>());
// 候选计算只依赖关联索引和片段边界，属性表单刷新不会使其失效。
const relationCandidates = computed(() =>
  relationIndex.value.forRange(range.value),
);
const relationNames = computed<Map<string, string>>((previous) => {
  // 表单快照整体替换时保留相同名称映射，避免重新组装所有下拉选项。
  const names = new Map(items.value.map((item) => [item.key, item.name]));
  return previous &&
    names.size === previous.size &&
    [...names].every(([key, name]) => previous.get(key) === name)
    ? previous
    : names;
});
const relationViews = computed(() => {
  const names = relationNames.value;
  return new Map(
    [...relationCandidates.value].map(([key, entry]) => [
      key,
      {
        selected: entry.selected,
        options: entry.options.map((value) => ({
          value,
          label: names.get(value) ?? value,
        })),
      },
    ]),
  );
});
let confirmation: MessageHandle | undefined;
let confirmingKey: string | null = null;
let revision = 0;
let disposed = false;
const rows = computed(() =>
  visible.value.map((item) => ({
    item,
    relation: relationViews.value.get(item.key),
    nameError:
      touched.value.has(item.key) || submitted.value
        ? nameError(item)
        : undefined,
    labelError:
      submitted.value &&
      !labels.value.some((label) => label.labelId === item.labelId)
        ? t("annotationObjects.requiredLabel")
        : undefined,
    relationError: relationErrors.value[item.key],
    metaError:
      submitted.value && !validMeta(item)
        ? t("annotationObjects.invalidMeta")
        : undefined,
    removing: removing.value.has(item.key),
  })),
);
const tools = computed(() =>
  labels.value.map((label) => ({
    id: label.labelId,
    name: label.labelName,
    disabled: disabled.value || !label.toolBinding?.toolCode,
    style: { color: label.labelColor ?? undefined },
  })),
);
const activeToolId = ref<number | null>(null);
// 权限收回时不能继续展示可用工具的激活状态。
watch(disabled, (value) => {
  if (value) activeToolId.value = null;
});

/**
 * 渲染集合只读快照，业务变更集中到数据模型后整体替换。
 * 缓存与历史快照不放进 Vue 深层响应式，避免表单直接改写保存基准。
 */
function refresh() {
  items.value = data.items();
  relationIndex.value = data.relations();
  initialized.value = data.ready;
}
/**
 * 唯一性使用完整对象集合，不局限于当前片段。
 * 关联到同一 track 仍是不同业务对象，名称不能因此重复。
 */
function nameError(item: ObjectRecord) {
  const issue = data.nameIssue(item.key, item.name);
  return issue ? t(`annotationObjects.${issue}Name`) : undefined;
}
/**
 * 每次点击启用一次矩形绘制，等待场景完成或取消。
 * 场景负责命名、坐标以及当前时间与操作片段归属的校验。
 */
function handleTool(labelId: number) {
  const labelConfig = labels.value.find((label) => label.labelId === labelId);
  const tool = labelConfig?.toolBinding?.toolCode;
  // 当前只支持一个绑定工具，使用配置编码，不猜测场景工具枚举。
  if (!disabled.value && tool && labelConfig) {
    activeToolId.value = labelId;
    emit("tool", {
      labelId,
      tool,
      color: labelConfig.labelColor,
      labelName: labelConfig.labelName,
      config: labelConfig,
    });
  }
}
/**
 * 名称输入先保留草稿，失焦验证后才同步场景显示。
 * 不在每次键入时回传，避免把暂时为空或重复的名称写到画布。
 */
function handleName(key: string, name: string) {
  if (disabled.value) return;
  data.edit(key, { name });
  refresh();
}
/**
 * 只同步文案，属性与轨迹留在面板等待收集，回传不形成循环。
 * 不带几何快照，防止覆盖场景刚完成的拖动或缩放结果。
 */
function syncDisplay(key: string) {
  const item = items.value.find((entry) => entry.key === key);
  if (!item || nameError(item)) return;
  const label = labels.value.find((entry) => entry.labelId === item.labelId);
  if (label) {
    const value = data.displayUpdate(item, label);
    if (value) emit("sync", value);
  }
}
/** 合法名称去除首尾空白后再发送，非法名称提示置于输入框下。 */
function handleNameBlur(key: string) {
  if (disabled.value) return;
  touched.value = new Set([...touched.value, key]);
  const item = items.value.find((entry) => entry.key === key);
  if (item && !nameError(item)) {
    data.edit(key, { name: item.name.trim() });
    refresh();
    syncDisplay(key);
  }
}
/**
 * 切标签重建空属性，保留当前对象身份、名称和绘制数据。
 * 新标签不采用配置默认值，防止用户误认为已经填写了新标签表单。
 */
function handleLabel(key: string, labelId: number) {
  if (
    disabled.value ||
    !labels.value.some((label) => label.labelId === labelId)
  )
    return;
  data.selectLabel(key, labelId);
  delete relationErrors.value[key];
  refresh();
  syncDisplay(key);
}
/**
 * 关联复制后独立编辑；归并造成同帧冲突时保留原表单并提示。
 * 候选与冲突判断覆盖所有帧，不能只使用当前片段中的可见卡片。
 */
function handleRelation(key: string, target: string | null) {
  if (disabled.value) return;
  // 根和后续成员也可能改变轨迹，需比较整个对象集合。
  const previousTracks = new Map(
    items.value.map((item) => [item.key, item.trackId]),
  );
  if (!data.associate(key, target)) {
    relationErrors.value = {
      ...relationErrors.value,
      [key]: t("annotationObjects.trackConflict"),
    };
    return;
  }
  delete relationErrors.value[key];
  refresh();
  // 仅发送轨迹补丁，不携带未失焦的名称草稿或旧几何。
  for (const item of items.value) {
    if (
      previousTracks.has(item.key) &&
      previousTracks.get(item.key) !== item.trackId
    ) {
      for (const annotation of item.annotations) {
        emit("sync", {
          action: "update",
          annotationId: annotation.id,
          annotation: { trackId: item.trackId },
        });
      }
    }
  }
}
/**
 * 动态属性按字段合并，不允许属性表单覆写保留元信息。
 * 删除旧 _meta 输入，属性控件只编辑标签配置定义的值。
 */
function handleAttributes(key: string, changes: Record<string, unknown>) {
  if (disabled.value) return;
  const item = items.value.find((entry) => entry.key === key);
  if (!item) return;
  const clean = { ...changes };
  delete clean._meta;
  data.edit(key, { values: { ...item.values, ...clean } });
  refresh();
}
/**
 * 删除确认捕获样本修订号，场景快照负责最终移除卡片。
 * 弹窗期间切样本或重置初始化，旧确认不得删除新数据。
 * 对象包含多个绘图时，一次请求携带全部子标注身份。
 */
function handleRemove(key: string) {
  if (disabled.value || removing.value.has(key)) return;
  const item = items.value.find((entry) => entry.key === key);
  if (!item) return;
  const current = revision;
  confirmation?.close();
  confirmingKey = key;
  confirmation = props.openMessage?.({
    kind: "confirm",
    props: {
      title: t("annotationObjects.deleteTitle"),
      content: t("annotationObjects.deleteContent", { name: item.name }),
      danger: true,
      okText: t("common.confirmAction"),
      cancelText: t("common.cancel"),
    },
    on: {
      close() {
        if (confirmingKey === key) confirmingKey = null;
      },
      confirm() {
        if (current !== revision || disabled.value) return;
        const existing = items.value.find((entry) => entry.key === key);
        if (!existing || removing.value.has(key)) return;
        removing.value = new Set([...removing.value, key]);
        emit("remove", {
          annotationIds: existing.annotations.map(
            (annotation) => annotation.id,
          ),
        });
      },
    },
  });
}
/**
 * 场景 state 支持分次下发，缺省字段不清除已经收到的激活上下文。
 * 未完成的时段仍可同步，只在展示阶段判定是否有可用时间范围。
 */
function applyState(payload: unknown) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
  if ("segmentId" in payload) {
    const value = payload.segmentId;
    if (
      value === null ||
      typeof value === "number" ||
      typeof value === "string"
    )
      segmentId.value = value;
  }
  if ("segmentList" in payload && Array.isArray(payload.segmentList))
    segments.value = payload.segmentList.flatMap((entry: unknown) => {
      if (
        !entry ||
        typeof entry !== "object" ||
        !("id" in entry) ||
        !("start" in entry) ||
        !("end" in entry)
      )
        return [];
      const id = entry.id;
      if (id !== null && typeof id !== "string" && typeof id !== "number")
        return [];
      return [
        {
          id,
          start: typeof entry.start === "number" ? entry.start : null,
          end: typeof entry.end === "number" ? entry.end : null,
        },
      ];
    });
}
const stopMessages = props.registerMessageHandler?.((event) => {
  // 业务快照只接受场景来源；其他 label 布局不会参与此面板初始化。
  if (event.source !== "scenario") return;
  if (event.type === "ANNOTATIONS_SYNC") {
    if (
      event.payload &&
      typeof event.payload === "object" &&
      "action" in event.payload &&
      event.payload.action === "add"
    )
      activeToolId.value = null;
    if (data.sync(event.payload)) {
      refresh();
      // 完整快照是场景的处理结果：仍存在的对象也解除等待，允许重试删除。
      removing.value = new Set();
      if (
        confirmingKey !== null &&
        !items.value.some((item) => item.key === confirmingKey)
      )
        confirmation?.close();
    }
  } else if (event.type === "SCENARIO_DRAW_CANCEL") {
    activeToolId.value = null;
  } else if (event.type === "SCENARIO_STATE_CHANGE") applyState(event.payload);
});
/**
 * 所有帧统一校验/收集，当前片段仅影响显示，不决定删除或保存范围。
 * 暂存允许业务草稿，提交对隐藏对象也执行完整校验。
 * 即使暂存也必须知道帧归属，否则遗漏的分组可能变成后端删除。
 */
function collect(submit: boolean): ScenarioCollectResponse {
  if (!loaded.value || !initialized.value)
    return {
      valid: false,
      errors: [{ message: t("annotationObjects.notReady") }],
    };
  if (submit) {
    submitted.value = true;
    validateVersion.value++;
  }
  const errors = submit
    ? validateObjects(items.value, labels.value, (key) =>
        t("annotationObjects." + key),
      )
    : [];
  if (submit) {
    relationErrors.value = Object.fromEntries(
      errors
        .filter((error) => error.field?.endsWith(".trackId"))
        .map((error) => [error.field!.slice(0, -8), error.message]),
    );
  }
  if (errors.length) return { valid: false, errors };
  // 未知帧不能被静默过滤，否则一次暂存可能误删整帧数据。
  if (
    items.value.some(
      (item) =>
        typeof item.meta.frameId !== "number" ||
        !Number.isSafeInteger(item.meta.frameId) ||
        item.meta.frameId < 0,
    )
  ) {
    return {
      valid: false,
      errors: [{ message: t("annotationObjects.invalidMeta") }],
    };
  }
  return {
    data: collectObjects(
      items.value,
      data.baseline(),
      data.frameIds(),
      labels.value,
    ),
  };
}
const stopCollectors = [
  props.registerCollector?.("annotation-draft", () => collect(false)),
  props.registerCollector?.("annotation-submit", () => collect(true)),
];
/**
 * 加载失败保留空态并允许重试；任务切换时通过 watcher 清理旧结果。
 * READY 在配置和标注查询完成后发出，先发布完整标注 state。
 */
async function loadLabels(taskId: string, isCurrent: () => boolean) {
  loading.value = true;
  try {
    const [result, initial] = await Promise.all([
      scenarioIframeApi.getLabelConfig(taskId, "NORMAL"),
      scenarioIframeApi.queryAnnotations(taskId, String(route.params.itemId), {
        scope: { targetTypes: ["FRAME"], frameIds: [] },
      }),
    ]);
    if (!isCurrent()) return;
    labels.value = result.labels.filter(
      (label) => label.labelType === "NORMAL",
    );
    if (!data.ready) {
      if (!data.initialize({ FRAME: initial.FRAME ?? [] }))
        throw new Error(t("scenarioIframeLayout.loadFailed"));
      refresh();
      // annotations 保留完整 FRAME 分组，场景负责恢复绘图。
      emit("state", { annotations: initial.FRAME ?? [] });
    }
    loaded.value = true;
    emit("ready");
  } catch (cause) {
    if (isCurrent())
      message.error(
        cause instanceof Error
          ? cause.message
          : t("scenarioIframeLayout.loadFailed"),
      );
  } finally {
    if (isCurrent()) loading.value = false;
  }
}
/**
 * 手动重试配置和查询；已完成初始化时不覆盖现有绘图和表单。
 * 使用任务/样本身份隔离过期响应，避免晚到的旧结果影响当前样本。
 */
function handleRetry() {
  const taskId = route.params.taskId;
  const itemId = route.params.itemId;
  if (typeof taskId === "string")
    void loadLabels(
      taskId,
      () =>
        !disposed &&
        taskId === route.params.taskId &&
        itemId === route.params.itemId,
    );
}
// 样本切换是完整生命周期边界，不能把旧基准当作新样本的模型删除。
// watcher 清理标记同时覆盖卸载，旧配置响应不得写回已销毁的面板。
watch(
  () => [route.params.taskId, route.params.itemId],
  ([taskId], _old, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    revision++;
    activeToolId.value = null;
    confirmation?.destroy();
    data.reset();
    refresh();
    labels.value = [];
    loaded.value = false;
    segmentId.value = null;
    segments.value = [];
    touched.value = new Set();
    submitted.value = false;
    relationErrors.value = {};
    removing.value = new Set();
    if (typeof taskId === "string") void loadLabels(taskId, () => active);
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  disposed = true;
  confirmation?.destroy();
  stopMessages?.();
  stopCollectors.forEach((stop) => stop?.());
});
</script>

<template>
  <section class="annotation-objects-panel font-base pd-8 flex-column">
    <header class="aop-heading m-b-8">
      {{ t("annotationObjects.labels") }}
    </header>
    <div class="flex flex-wrap gap-8 m-b-16">
      <a-button
        v-for="tool in tools"
        :key="tool.id"
        :disabled="tool.disabled"
        :aria-pressed="tool.id === activeToolId"
        :class="{ 'aop-tool--active': tool.id === activeToolId }"
        @click="handleTool(tool.id)"
        ><BorderOutlined :style="tool.style" />{{ tool.name }}</a-button
      >
    </div>
    <div v-if="loading" class="aop-state"><a-spin /></div>
    <a-button v-else-if="!loaded" @click="handleRetry">{{
      t("actionProperty.retryConfig")
    }}</a-button>
    <div v-else-if="!initialized" class="aop-state"><a-spin /></div>
    <template v-else>
      <header class="aop-heading m-b-8">
        {{ t("annotationObjects.results") }}
        <span class="aop-count">{{
          t("annotationObjects.count", { count: visible.length })
        }}</span>
      </header>
      <a-empty
        v-if="!rows.length"
        class="aop-empty"
        :description="
          range
            ? t('annotationObjects.empty')
            : t('annotationObjects.noSegment')
        "
      />
      <div v-else class="aop-list flex flex-column gap-12">
        <ObjectCard
          v-for="row in rows"
          :key="row.item.key"
          :item="row.item"
          :relations="row.relation?.options ?? []"
          :relation="row.relation?.selected"
          :labels="labels"
          :disabled="disabled"
          :name-error="row.nameError"
          :label-error="row.labelError"
          :relation-error="row.relationError"
          :meta-error="row.metaError"
          :validate-version="validateVersion"
          :removing="row.removing"
          @name="handleName(row.item.key, $event)"
          @name-blur="handleNameBlur(row.item.key)"
          @label="handleLabel(row.item.key, $event)"
          @relation="handleRelation(row.item.key, $event)"
          @attributes="handleAttributes(row.item.key, $event)"
          @remove="handleRemove(row.item.key)"
          @frame-locate="emit('frameLocate', $event)"
        />
      </div>
    </template>
  </section>
</template>

<style scoped lang="less">
.annotation-objects-panel {
  /* 宿主决定可用尺寸，窄容器内不因 padding 或长文本撑出横向滚动。 */
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: var(--sip-padding);
  min-width: 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.aop-heading {
  flex-shrink: 0;
  font-weight: 600;
}
.aop-tool--active {
  color: var(--dm-primary);
  border-color: var(--dm-primary);
}
.aop-list {
  width: 100%;
  flex: 1 0 auto;
  min-width: 0;
}
.aop-count {
  color: var(--dm-text-2);
  font-weight: 400;
}
.aop-state {
  display: flex;
  justify-content: center;
  align-items: center;
  flex: 1;
  min-height: 120px;
  padding: 40px 0;
}
.aop-empty {
  /* 图标和提示作为整体在列表剩余空间居中，保留默认空状态图标。 */
  flex: 1;
  min-height: 160px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  margin: 0;
}
</style>
