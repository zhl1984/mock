import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";

import type { DynamicFormField } from "@/dynamic-form/types";

import type {
  ScenarioAnnotation,
  ScenarioAnnotationAttributesChangePayload,
  ScenarioAnnotationsSyncPayload,
  ScenarioLabelPanelLabel,
  ScenarioLabelPanelObject,
  ScenarioLayoutMessageProps,
  ScenarioPropertySnapshot,
} from "../../../type";
import type { QualityTarget } from "../../../templates/qualityComment";
import type { ScenarioTemplateItemId } from "../../../templates/types";
import { createObjectName } from "../../../utils";

/** 帧号只接受安全整数或非空字符串，两侧都转成同一文本再比较。 */
function readFrameId(value: unknown): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value))
    return String(value);
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  if (/^-?\d+$/.test(text)) {
    const parsed = Number(text);
    if (Number.isSafeInteger(parsed)) return String(parsed);
  }
  return text;
}

/** 全量标注里仍能定位到该对象时，切帧只是暂时不展示，不能当成删除。 */
function annotationMatchesObject(
  annotation: ScenarioAnnotation,
  objectId: string | number,
  annotationId: string | number | null,
) {
  const business =
    annotation.annotation &&
    typeof annotation.annotation === "object" &&
    !Array.isArray(annotation.annotation)
      ? annotation.annotation
      : undefined;
  const trackId = business?.trackId;
  return (
    String(annotation.annotationId) === String(objectId) ||
    String(annotation.annotationId) === String(annotationId) ||
    (trackId != null && String(trackId) === String(objectId))
  );
}

/** 公共标签面板由具体工作台提供标签、对象和属性 schema。 */
export interface LabelPanelProps extends ScenarioLayoutMessageProps {
  labels?: ScenarioLabelPanelLabel[];
  objects?: ScenarioLabelPanelObject[];
  /** 宿主同步画布对象时，按标签 ID 补充对应的真实属性 schema。 */
  schemasByLabel?: Record<number, DynamicFormField[]>;
  /** 同一对象可挂多条标注，并在对象下展示每条标注的名称。 */
  allowMultipleAnnotationsPerObject?: boolean;
  /** 是否由公共面板参与收集样本级全局标签；默认由具体工作台自行保存。 */
  collectGlobalLabelAttributes?: boolean;
}

/** 公共标签面板向外抛出的布局事件。 */
export type LabelPanelEmit = {
  (event: "close"): void;
  (event: "filter", keyword: string): void;
  /** 删除对象时一次性通知场景移除全部关联标注。 */
  (
    event: "annotation-remove",
    payload: { annotationIds: Array<string | number> },
  ): void;
  /** 场景移除绘制对象后，立即请求宿主保存删除后的完整标注快照。 */
  (
    event: "annotations-save-request",
    payload: { annotationIds: Array<string | number> },
  ): void;
  /** 请求宿主展开属性面板。只由编辑图标发出；没有画布标注时不伪造标注选中。 */
  (event: "property-open"): void;
  /** 属性合并后通知宿主更新后续保存使用的对象快照。 */
  (
    event: "annotation-attributes-change",
    payload: ScenarioAnnotationAttributesChangePayload,
  ): void;
  /** 请求宿主为指定对象打开质检表单，目标在点击时固定为完整快照。 */
  (
    event: "quality-create",
    target: Extract<QualityTarget, { scope: "OBJECT" }>,
  ): void;
  /** 通知场景同步关联标注的临时可见状态。 */
  (
    event: "annotation-visibility",
    payload: { annotationIds: string[]; visible: boolean },
  ): void;
  /** 面板初始化完成，请求场景补发最新标注快照；iframe load 早于消息监听，不能作为就绪信号。 */
  (event: "label-ready"): void;
  /** 对象激活后通知场景定位标注；空值表示取消激活。 */
  (
    event: "annotation-activate",
    payload: { annotationId: string | number | null },
  ): void;
  /** 把当前对象的属性表单快照推给属性面板。 */
  (event: "property-sync", payload: ScenarioPropertySnapshot): void;
};

/**
 * 维护公共标签面板的数据副本、选择状态和消息编排。
 * 面板不直接修改调用方数据，属性编辑只更新本地副本。
 */
export function useLabelPanelState(
  props: LabelPanelProps,
  emit: LabelPanelEmit,
  canEdit = () => true,
) {
  /** 默认展开首个普通标签，其余分组由用户在列表内自行展开。 */
  const labelId = ref<number | null>(null);
  /**
   * 画布选中或新建时递增，强制展开对应标签分组。
   * 分组可以在 labelId 不变时被用户折叠，只改 labelId 不会再次打开。
   */
  const labelExpandToken = ref(0);
  const objectId = ref<string | number | null>(null);
  const annotationId = ref<string | number | null>(null);
  const annotationNames = ref<Record<string, string>>({});
  /** 固定标签默认收起，允许多个固定分组各自展开。 */
  const expandedPinnedIds = ref<number[]>([]);
  const localObjects = shallowRef<ScenarioLabelPanelObject[]>([]);
  /** 最近一次全量同步；当前帧只是它的视图，切层不必再传对象。 */
  let fullAnnotations: ScenarioAnnotation[] | null = null;
  /** 未收到帧号时保持 null，列表继续展示全部普通对象。 */
  let activeFrameId: string | null = null;

  /** 标签数量由面板按所属对象聚合，避免调用方重复维护展示计数。 */
  const labelItems = computed<ScenarioLabelPanelLabel[]>(() => {
    const counts = new Map<number, number>();
    localObjects.value.forEach((item) => {
      counts.set(item.labelKey, (counts.get(item.labelKey) ?? 0) + 1);
    });
    return (props.labels ?? []).map((label) => {
      const objects = localObjects.value.filter(
        (item) => item.labelKey === label.id,
      );
      return {
        ...label,
        objectCount: counts.get(label.id) ?? 0,
        // 有任一对象可见时，组眼睛保持可见态；全部隐藏后再次点击才能恢复整组。
        visible: objects.length
          ? objects.some((item) => item.visible !== false)
          : (label.visible ?? true),
      };
    });
  });

  const regularLabels = computed(() =>
    labelItems.value.filter((label) => !label.pinned),
  );

  const pinnedLabels = computed(() =>
    labelItems.value.filter((label) => label.pinned),
  );

  /**
   * 同步外部数据变化后的选中状态。
   * 数据异步到达时默认选中首个普通标签；已选对象被移除时清空对象和标注。
   */
  function syncSelection(notifyMissing = true) {
    if (!regularLabels.value.length) {
      labelId.value = null;
    } else if (
      !regularLabels.value.some((label) => label.id === labelId.value)
    ) {
      labelId.value = regularLabels.value[0].id;
    }
    if (
      objectId.value !== null &&
      !localObjects.value.some((item) => item.id === objectId.value)
    ) {
      objectId.value = null;
      annotationId.value = null;
      // 帧过滤只隐藏其他帧，不能通知宿主跳转；真正从全量数据消失时仍要清空。
      if (!notifyMissing) return;
      emit("annotation-activate", { annotationId: null });
      sendPropertySnapshot();
    }
  }

  watch(
    () => props.objects,
    (next) => {
      localObjects.value = (next ?? []).map((item) => ({
        ...item,
        annotations: [...item.annotations],
        form: { ...item.form },
      }));
      // 保存后外部只刷新全局条目；先合并宿主快照，避免普通对象及选择被中途清空。
      if (fullAnnotations !== null) {
        publishFrameObjects();
        return;
      }
      // 尚无宿主快照时仍以外部对象初始化；空快照则必须走上面的重建分支。
      syncSelection();
    },
    { immediate: true },
  );

  watch(() => props.labels, syncSelection, { immediate: true });

  /** 按标签筛选对象，多开分组各自渲染自己名下的对象集合。 */
  function objectsByLabelId(id: number) {
    return localObjects.value.filter((item) => item.labelKey === id);
  }

  /** 把标签模板的显隐意图转换为该标签下全部业务对象。 */
  function handleLabelVisibilityChange(payload: {
    labelId: ScenarioTemplateItemId;
    visible: boolean;
  }) {
    const objects = localObjects.value.filter(
      (item) => item.labelKey === payload.labelId,
    );
    setObjectsVisibility(objects, payload.visible);
  }

  /** 把对象模板的显隐意图转换为关联标注消息。 */
  function handleObjectVisibilityChange(payload: {
    objectId: ScenarioTemplateItemId;
    visible: boolean;
  }) {
    const object = localObjects.value.find(
      (item) => item.id === payload.objectId,
    );
    if (object) setObjectsVisibility([object], payload.visible);
  }

  /** 删除普通对象及其关联标注；当前对象被删时同步清空属性上下文。 */
  function handleObjectDelete(payload: { id: ScenarioTemplateItemId }) {
    if (!canEdit()) return;
    const target = localObjects.value.find((item) => item.id === payload.id);
    if (!target) return;
    localObjects.value = localObjects.value.filter(
      (item) => item.id !== target.id,
    );
    // 删除当前对象不能自动选择其他对象，避免属性与画布定位意外跳转。
    if (objectId.value === target.id) {
      objectId.value = null;
      annotationId.value = null;
      emit("annotation-activate", { annotationId: null });
      sendPropertySnapshot();
    }
    if (target.annotations.length) {
      const annotationIds = [...target.annotations];
      emit("annotation-remove", { annotationIds });
      // 消息按发送顺序到达宿主，保存请求必须在场景删除完成后处理。
      emit("annotations-save-request", { annotationIds });
    }
  }

  /**
   * 整体替换对象集合并通知场景；隐藏当前对象时同时清理选择与属性快照，
   * 避免不可见标注仍保持画布激活或属性编辑上下文。
   */
  function setObjectsVisibility(
    objects: ScenarioLabelPanelObject[],
    visible: boolean,
  ) {
    if (!objects.length) return;
    const objectIds = new Set(objects.map((item) => item.id));
    const annotationIds = [
      ...new Set(objects.flatMap((item) => item.annotations.map(String))),
    ];
    const clearsSelection =
      !visible &&
      (objectIds.has(objectId.value ?? "") ||
        annotationIds.includes(String(annotationId.value)));
    localObjects.value = localObjects.value.map((item) =>
      objectIds.has(item.id) ? { ...item, visible } : item,
    );
    if (clearsSelection) {
      objectId.value = null;
      annotationId.value = null;
      emit("annotation-activate", { annotationId: null });
      sendPropertySnapshot();
    }
    if (annotationIds.length)
      emit("annotation-visibility", { annotationIds, visible });
  }

  /** 根据对象生成稳定质检目标；属性面板与独立入口共用同一快照规则。 */
  function createQualityTarget(objectId: ScenarioTemplateItemId) {
    const object = localObjects.value.find((item) => item.id === objectId);
    const label = labelItems.value.find((item) => item.id === object?.labelKey);
    if (!object || !label) return null;
    // 2D 对象仅关联一条标注，批注主键随当前帧快照更新。
    const annotationObjectId = fullAnnotations?.find(
      (annotation) => annotation.annotationId === object.annotations[0],
    )?.annotationObjectId;
    return {
      scope: "OBJECT",
      ...(annotationObjectId != null ? { annotationObjectId } : {}),
      objectId: object.id,
      objectName: object.label,
      labelId: label.id,
      labelName: label.label,
      annotationIds: [...object.annotations],
    } as const;
  }

  /** 对象模板入口仍打开独立质检表单。 */
  function handleQualityComment(payload: { objectId: ScenarioTemplateItemId }) {
    const target = createQualityTarget(payload.objectId);
    if (target) emit("quality-create", target);
  }

  /** 推送当前对象属性；没有激活对象时发送空快照，避免属性面板沿用旧值。 */
  function sendPropertySnapshot() {
    const current = localObjects.value.find(
      (item) => item.id === objectId.value,
    );
    const label = labelItems.value.find(
      (item) => item.id === current?.labelKey,
    );
    emit("property-sync", {
      objectId: objectId.value,
      // 固定全局条目没有对象身份，不把分组名误当成业务标签名。
      identity:
        current && label && !label.pinned
          ? {
              labelId: label.id,
              labelName: label.label,
              objectName: current.objectName ?? "",
            }
          : null,
      labelOptions: regularLabels.value.map((item) => ({
        value: item.id,
        label: item.label,
      })),
      schema: current?.schema ?? [],
      values: current ? { ...current.form } : null,
      qualityTarget: current ? createQualityTarget(current.id) : null,
    });
  }

  /** 判断固定标签分组是否展开。 */
  function isPinnedExpanded(id: number) {
    return expandedPinnedIds.value.includes(id);
  }

  /** 展开/收起固定标签；收起时清理该分组下不可见的选择，避免属性面板残留。 */
  function handlePinnedToggle(id: number) {
    const nextExpanded = !isPinnedExpanded(id);
    expandedPinnedIds.value = nextExpanded
      ? [...expandedPinnedIds.value, id]
      : expandedPinnedIds.value.filter((item) => item !== id);
    if (nextExpanded) return;
    const selected = localObjects.value.some(
      (item) => item.id === objectId.value && item.labelKey === id,
    );
    if (!selected) return;
    objectId.value = null;
    annotationId.value = null;
    emit("annotation-activate", { annotationId: null });
    sendPropertySnapshot();
  }

  /**
   * 把当前选中对象的属性推给属性面板。
   * 面板未打开时宿主不因此展开；已经打开时切换对象要换成新对象的属性。
   */
  function syncSelectedProperties() {
    sendPropertySnapshot();
  }

  /** 激活条目并定位其首个画布标注。同步属性内容，但不打开属性面板。 */
  function handleObjectActiveChange(nextObjectId: string | number | null) {
    if (objectId.value === nextObjectId) return;
    objectId.value = nextObjectId;
    const current = localObjects.value.find((item) => item.id === nextObjectId);
    annotationId.value = current?.annotations[0] ?? null;
    // 全局标签没有画布标注，不发送伪造的标注 ID，也不因此打开属性。
    if (!current || annotationId.value !== null)
      emit("annotation-activate", { annotationId: annotationId.value });
    syncSelectedProperties();
  }

  /**
   * 从编辑图标打开属性面板。
   * 当前高亮框属于该对象时保留；否则定位到第一个画布框。
   * 全局标签没有框，不伪造标注 ID。先同步属性，再请求宿主展开面板。
   */
  function handlePropertyEdit(nextObjectId: string | number) {
    const current = localObjects.value.find((item) => item.id === nextObjectId);
    if (!current) return;
    objectId.value = current.id;
    const highlighted = current.annotations.some(
      (item) => String(item) === String(annotationId.value),
    );
    if (!highlighted) annotationId.value = current.annotations[0] ?? null;
    if (!highlighted && annotationId.value !== null)
      emit("annotation-activate", { annotationId: annotationId.value });
    sendPropertySnapshot();
    emit("property-open");
  }

  /** 直接点击对象下的标注条目时，同时更新对象选择，并刷新已打开的属性内容。 */
  function handleAnnotationActive(payload: {
    objectId: string | number;
    annotationId: string | number;
  }) {
    objectId.value = payload.objectId;
    annotationId.value = payload.annotationId;
    emit("annotation-activate", { annotationId: payload.annotationId });
    syncSelectedProperties();
  }

  /** 将协议中的画布业务对象安全收窄为普通键值结构。 */
  function toRecord(value: unknown): Record<string, unknown> | undefined {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    return value as Record<string, unknown>;
  }

  /**
   * 按已收到的帧号裁剪全量标注后再重建。
   * 对象仍在其他帧时只清面板高亮；全量里也没有时才通知宿主取消选中。
   */
  function publishFrameObjects() {
    if (!fullAnnotations) return;
    const previousObjectId = objectId.value;
    const previousAnnotationId = annotationId.value;
    const visible =
      activeFrameId == null
        ? fullAnnotations
        : fullAnnotations.filter(
            (item) =>
              readFrameId(toRecord(item.annotation)?.frameId) === activeFrameId,
          );
    applyScenarioSnapshot(visible, activeFrameId == null);
    if (
      activeFrameId != null &&
      previousObjectId != null &&
      objectId.value == null &&
      !fullAnnotations.some((item) =>
        annotationMatchesObject(item, previousObjectId, previousAnnotationId),
      )
    ) {
      emit("annotation-activate", { annotationId: null });
      sendPropertySnapshot();
    }
  }

  /** 只接受有效帧号；无效消息不清除已经生效的当前帧。 */
  function handleActiveFrame(payload: unknown) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      return;
    const frameId = readFrameId((payload as { frameId?: unknown }).frameId);
    if (frameId == null) return;
    activeFrameId = frameId;
    publishFrameObjects();
  }

  /** 使用宿主已经查询的画布快照重建对象，避免平台重复请求标注 query 接口。 */
  function applyScenarioSnapshot(
    annotations: NonNullable<ScenarioAnnotationsSyncPayload["annotations"]>,
    notifyMissing = true,
  ) {
    const validLabels = new Set(regularLabels.value.map((label) => label.id));
    const pinnedLabelIds = new Set(pinnedLabels.value.map((label) => label.id));
    const labelNames = new Map(
      regularLabels.value.map((label) => [label.id, label.label]),
    );
    // 画布快照只重建普通对象；全局标签条目及其本地表单值必须保留。
    const pinnedObjects = localObjects.value.filter((item) =>
      pinnedLabelIds.has(item.labelKey),
    );
    const regularObjects: ScenarioLabelPanelObject[] = [];
    const names: Record<string, string> = {};
    const multiple = props.allowMultipleAnnotationsPerObject === true;
    annotations.forEach((annotation) => {
      const business = toRecord(annotation.annotation);
      const rawLabelId = business?.labelId;
      const nextLabelId = Number(rawLabelId);
      // labelId 缺失或不属于当前模板时无法确定归属，不创建猜测对象。
      if (!Number.isSafeInteger(nextLabelId) || !validLabels.has(nextLabelId))
        return;
      // 后端查询使用 labelAttributes；attributes 仅兼容迁移期宿主的旧映射。
      const form =
        toRecord(business?.labelAttributes) ??
        toRecord(business?.attributes) ??
        {};
      const rawSourceType = business?.sourceType;
      const sourceType =
        rawSourceType === "HUMAN" || rawSourceType === "MODEL"
          ? rawSourceType
          : undefined;
      const labelName =
        labelNames.get(nextLabelId) ||
        annotation.annotationName ||
        String(annotation.annotationId);
      const annotationKey = String(annotation.annotationId);
      names[annotationKey] = annotation.annotationName || annotationKey;
      const trackId =
        multiple && typeof business?.trackId === "string" && business.trackId
          ? business.trackId
          : annotationKey;
      const existing = multiple
        ? regularObjects.find((item) => item.id === trackId)
        : undefined;
      if (existing) {
        existing.annotations = [
          ...existing.annotations,
          annotation.annotationId,
        ];
        return;
      }
      // 显式空字符串代表用户清空；仅名称字段缺失时才使用宿主名或生成默认名。
      // 单标注对象的宿主名称也是对象名；多标注模式保留独立的对象与标注名称。
      const businessName =
        typeof business?.name === "string" ? business.name.trim() : undefined;
      const objectName =
        businessName ??
        (!multiple ? annotation.annotationName?.trim() : undefined) ??
        createObjectName(labelName, regularObjects, nextLabelId);
      regularObjects.push({
        id: multiple ? trackId : annotation.annotationId,
        label: objectName,
        // 列表和属性面板共享同一名称，避免改名后列表重新生成标签序号。
        objectName,
        annotations: [annotation.annotationId],
        form: { ...form },
        labelKey: nextLabelId,
        sourceType,
        schema: props.schemasByLabel?.[nextLabelId] ?? [],
        visible: annotation.visible !== false,
      });
    });
    annotationNames.value = names;
    localObjects.value = [...regularObjects, ...pinnedObjects];
    syncSelection(notifyMissing);
    // 宿主确认的身份变化或撤销恢复后，当前对象的标签、名称及 schema 同步回填。
    if (objectId.value !== null) sendPropertySnapshot();
  }

  /** 只移除一条标注；对象下没有剩余框时按删除对象处理。 */
  function handleAnnotationDelete(payload: {
    objectId: ScenarioTemplateItemId;
    annotationId: ScenarioTemplateItemId;
  }) {
    const target = localObjects.value.find(
      (item) => item.id === payload.objectId,
    );
    if (!target) return;
    const remaining = target.annotations.filter(
      (id) => String(id) !== String(payload.annotationId),
    );
    if (!remaining.length) {
      handleObjectDelete({ id: target.id });
      return;
    }
    localObjects.value = localObjects.value.map((item) =>
      item.id === target.id ? { ...item, annotations: remaining } : item,
    );
    if (String(annotationId.value) === String(payload.annotationId)) {
      annotationId.value = remaining[0] ?? null;
      emit("annotation-activate", { annotationId: annotationId.value });
      sendPropertySnapshot();
    }
    emit("annotation-remove", { annotationIds: [payload.annotationId] });
    emit("annotations-save-request", { annotationIds: [payload.annotationId] });
  }

  /** 消费宿主标注同步：全量快照重建对象，激活动作只更新选择。 */
  function handleScenarioAnnotationsSync(payload: unknown) {
    const sync = payload as Partial<ScenarioAnnotationsSyncPayload> | undefined;
    if (sync?.action === "sync" && Array.isArray(sync.annotations)) {
      fullAnnotations = sync.annotations;
      publishFrameObjects();
      return;
    }
    if (sync?.action !== "active") return;
    const nextAnnotationId = sync.annotation?.annotationId;
    if (nextAnnotationId == null || nextAnnotationId === "") {
      if (objectId.value !== null || annotationId.value !== null) {
        objectId.value = null;
        annotationId.value = null;
        emit("annotation-activate", { annotationId: null });
        syncSelectedProperties();
      }
      return;
    }
    if (
      typeof nextAnnotationId !== "string" &&
      typeof nextAnnotationId !== "number"
    )
      return;
    const current = localObjects.value.find((item) =>
      item.annotations.some(
        (itemAnnotationId) =>
          String(itemAnnotationId) === String(nextAnnotationId),
      ),
    );
    // 场景标注没有平台对象关系时不猜测标签或创建临时对象。
    if (!current) return;
    const currentLabel = labelItems.value.find(
      (label) => label.id === current.labelKey,
    );
    if (currentLabel?.pinned) {
      if (!isPinnedExpanded(current.labelKey)) {
        expandedPinnedIds.value = [
          ...expandedPinnedIds.value,
          current.labelKey,
        ];
      }
    } else {
      labelId.value = current.labelKey;
      // 同一标签已是当前分组时，仍要打开用户刚刚折叠的面板。
      labelExpandToken.value += 1;
    }
    objectId.value = current.id;
    const matchedAnnotationId = current.annotations.find(
      (itemAnnotationId) =>
        String(itemAnnotationId) === String(nextAnnotationId),
    );
    annotationId.value = matchedAnnotationId ?? nextAnnotationId;
    // 不回传 annotation-activate，避免宿主重复跳转并改写续写对象。已打开的属性面板换成当前对象。
    syncSelectedProperties();
  }

  /** 属性面板编辑回传按对象 ID 合并，不盲写当前选中对象。 */
  function handlePropertyChange(payload: unknown) {
    const data = payload as
      | { objectId?: string | number; values?: Record<string, unknown> }
      | undefined;
    if (data?.objectId === undefined || !data.values) return;
    const values = data.values;
    const target = localObjects.value.find((item) => item.id === data.objectId);
    if (!target) return;
    const labelAttributes = { ...target.form, ...values };
    // 通过替换数组触发更新，避免直接修改调用方传入的嵌套对象。
    localObjects.value = localObjects.value.map((item) =>
      item.id === data.objectId ? { ...item, form: labelAttributes } : item,
    );
    // 宿主持有最终几何保存快照，必须同步完整属性而不是只留在 iframe 内存。
    emit("annotation-attributes-change", {
      objectId: target.id,
      annotationIds: [...target.annotations],
      labelAttributes,
    });
  }

  /** 收集固定分组的样本级属性；普通对象仍由宿主画布生成帧快照。 */
  function collectGlobalLabelAttributes() {
    const GLOBAL = localObjects.value.flatMap((item) => {
      if (item.businessLabelId === undefined) return [];
      return [
        {
          ...(item.backendId !== undefined
            ? { id: item.backendId }
            : { frontId: `global:${item.businessLabelId}` }),
          reviewAction: "ADD",
          classAttributes: { modelObject: null, frontObject: null },
          name: item.label,
          labelId: item.businessLabelId,
          labelAttributes: { ...item.form },
        },
      ];
    });
    return { data: { GLOBAL } };
  }

  const unregisterDraftCollector = props.collectGlobalLabelAttributes
    ? props.registerCollector?.(
        "annotation-draft",
        collectGlobalLabelAttributes,
      )
    : undefined;
  const unregisterSubmitCollector = props.collectGlobalLabelAttributes
    ? props.registerCollector?.(
        "annotation-submit",
        collectGlobalLabelAttributes,
      )
    : undefined;

  /** 属性面板就绪时补发快照，覆盖两个 iframe 的加载顺序差异。 */
  const unregister = props.registerMessageHandler?.((message) => {
    if (message.source === "scenario" && message.type === "ANNOTATIONS_SYNC") {
      handleScenarioAnnotationsSync(message.payload);
      return;
    }
    if (
      message.source === "scenario" &&
      message.type === "ACTIVE_FRAMEID_SYNC"
    ) {
      handleActiveFrame(message.payload);
      return;
    }
    if (message.source !== "property") return;
    if (message.type === "PROPERTY_PANEL_READY") {
      sendPropertySnapshot();
      return;
    }
    if (canEdit() && message.type === "PROPERTY_VALUES_CHANGE")
      handlePropertyChange(message.payload);
  });

  onBeforeUnmount(() => {
    unregisterDraftCollector?.();
    unregisterSubmitCollector?.();
    unregister?.();
  });

  return {
    labelId,
    labelExpandToken,
    objectId,
    annotationId,
    annotationNames,
    regularLabels,
    pinnedLabels,
    objectsByLabelId,
    handleLabelVisibilityChange,
    handleObjectVisibilityChange,
    handleObjectDelete,
    handleAnnotationDelete,
    handleQualityComment,
    isPinnedExpanded,
    handlePinnedToggle,
    handleObjectActiveChange,
    handlePropertyEdit,
    handleAnnotationActive,
  };
}
