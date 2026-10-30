import { computed, ref, type ComputedRef, type Ref } from "vue";
import { Modal, message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import type {
  BoundingBox,
  EmbodiedEpisode,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";
import type {
  AttributeValue,
  WorkbenchTemplate,
} from "@/api/embodied-annotation-workbench/template";
import { getAttributeDefaults } from "@/api/embodied-annotation-workbench/template-values";
import type { useEpisodeDraft } from "./useEpisodeDraft";

interface ObjectContext {
  draft: ReturnType<typeof useEpisodeDraft>;
  episode: ComputedRef<EmbodiedEpisode | undefined>;
  template: Ref<WorkbenchTemplate | null>;
  actionId: Ref<string | undefined>;
  targetId: Ref<string | undefined>;
  currentMs: Ref<number>;
  view: Ref<"segment" | "target" | "sample">;
  seek: (ms: number) => void;
}
/** 管理片段内多对象引用、模板标签及当前帧空间标注。 */
export function useWorkbenchObjects(context: ObjectContext) {
  const {
    draft,
    episode,
    template,
    actionId,
    targetId,
    currentMs,
    view,
    seek,
  } = context;
  const { t } = useI18n();
  const prefix = "embodiedWorkbench.nextUi.";
  const objectDialog = ref(false);
  const drawing = ref(false);
  const drawingTarget = ref<string>();
  const drawingLabel = ref<string>();
  const drawingParent = ref<string>();
  const labels = computed(
    () =>
      template.value?.labels.filter(
        (label) =>
          label.tool === "rectangle" &&
          (template.value?.editorKind !== "embodied" ||
            label.scope === "object"),
      ) ?? [],
  );
  const currentTarget = computed(() =>
    episode.value?.targets.find((target) => target.id === targetId.value),
  );
  const targetColors = computed(() =>
    Object.fromEntries(
      (episode.value?.targets ?? []).map((target) => [
        target.id,
        template.value?.labels.find((label) => label.id === target.labelId)
          ?.color || "var(--dm-primary)",
      ]),
    ),
  );
  const availableObjects = computed(() =>
    (episode.value?.targets ?? []).map((target) => ({
      ...target,
      linked:
        episode.value?.actions
          .find((action) => action.id === actionId.value)
          ?.targetIds.includes(target.id) ?? false,
    })),
  );

  /** 对象基本信息共享，引用片段需重新核对；仅帧位置改动则限定受影响时间范围。 */
  function invalidate(item: EmbodiedEpisode, id: string, time?: number): void {
    item.actions.forEach((action) => {
      if (
        action.targetIds.includes(id) &&
        (time === undefined || (time >= action.startMs && time <= action.endMs))
      )
        action.status = "编辑中";
    });
  }
  /** 进入对象属性时保留父片段，禁止从无关联上下文打开对象。 */
  function handleTargetSelect(id: string): void {
    if (
      !episode.value?.actions
        .find((action) => action.id === actionId.value)
        ?.targetIds.includes(id)
    )
      return;
    targetId.value = id;
    view.value = "target";
    draft.endGroup();
  }
  /** 在操作片段中打开标签选择与已有身份关联面板。 */
  function handleObjectAdd(): void {
    if (draft.locked.value || !actionId.value || !template.value) return;
    draft.endGroup();
    objectDialog.value = true;
  }
  /** 新对象先选择模板标签，再在父片段内绘制；不提前创建空对象。 */
  function handleNewObject(labelId: string): void {
    const action = episode.value?.actions.find(
      (item) => item.id === actionId.value,
    );
    if (
      draft.locked.value ||
      !action ||
      !labels.value.some((label) => label.id === labelId)
    )
      return;
    objectDialog.value = false;
    drawing.value = true;
    drawingParent.value = action.id;
    drawingTarget.value = undefined;
    drawingLabel.value = labelId;
    if (currentMs.value < action.startMs || currentMs.value > action.endMs)
      seek(action.startMs);
  }
  /** 复用对象只追加身份引用，既不覆盖已有对象也不复制其他帧的框。 */
  function handleAssociate(id: string): void {
    const action = episode.value?.actions.find(
      (item) => item.id === actionId.value,
    );
    if (
      draft.locked.value ||
      !action ||
      action.targetIds.includes(id) ||
      !episode.value?.targets.some((target) => target.id === id)
    )
      return;
    draft.change((item) => {
      const parent = item.actions.find((row) => row.id === action.id)!;
      parent.targetIds = [...parent.targetIds, id];
      parent.status = "编辑中";
    });
    objectDialog.value = false;
    message.success(
      t(prefix + "linkedDone", {
        code: action.code,
        track: episode.value.targets.find((target) => target.id === id)
          ?.trackId,
      }),
    );
  }
  /** 解除当前片段的一个引用，不删除全局对象、其他引用或空间关键帧。 */
  function handleUnlink(id: string): void {
    const action = episode.value?.actions.find(
      (item) => item.id === actionId.value,
    );
    if (!action || draft.locked.value) return;
    draft.change((item) => {
      const parent = item.actions.find((row) => row.id === action.id)!;
      parent.targetIds = parent.targetIds.filter((target) => target !== id);
      parent.status = "编辑中";
    });
    if (targetId.value === id) targetId.value = undefined;
    view.value = "segment";
  }
  /** 为已有对象补当前帧位置，与新建身份入口明确分开。 */
  function handleDrawTarget(id: string): void {
    const action = episode.value?.actions.find(
      (item) => item.id === actionId.value,
    );
    if (!action?.targetIds.includes(id) || draft.locked.value) return;
    drawing.value = true;
    drawingParent.value = action.id;
    drawingTarget.value = id;
    drawingLabel.value = undefined;
    if (currentMs.value < action.startMs || currentMs.value > action.endMs)
      seek(action.startMs);
  }
  /** 退出绘制不写入草稿，未完成的框不会产生空对象。 */
  function handleCancelDraw(): void {
    drawing.value = false;
    drawingTarget.value = undefined;
    drawingLabel.value = undefined;
    drawingParent.value = undefined;
  }
  /** 完成框选后记录对象与引用，兼容普通 HTTP 标识，同源帧重画仅替换该帧。 */
  function handleDraw(box: BoundingBox): void {
    const episodeValue = episode.value;
    const action = episodeValue?.actions.find(
      (item) => item.id === drawingParent.value,
    );
    if (!episodeValue || !action || !drawing.value || draft.locked.value)
      return;
    const time = currentMs.value;
    if (time < action.startMs || time > action.endMs) {
      message.warning(t(prefix + "drawRange"));
      return;
    }
    const label = labels.value.find((item) => item.id === drawingLabel.value);
    if (!drawingTarget.value && !label) return;
    const id = drawingTarget.value ?? `target-${utils.createUUID()}`;
    draft.change((item) => {
      let target = item.targets.find((row) => row.id === id);
      if (!target && label) {
        const number =
          Math.max(
            0,
            ...item.targets.map((row) => Number(row.trackId.slice(1)) || 0),
          ) + 1;
        target = {
          id,
          trackId: `T${String(number).padStart(2, "0")}`,
          name: `${label.displayName} ${number}`,
          category: label.displayName,
          labelId: label.id,
          attributes: getAttributeDefaults(label),
          state: "未知",
          occlusion: 0,
          truncated: false,
          keyframes: [],
        };
        item.targets.push(target);
      }
      if (!target) return;
      const frame = Math.min(
        Math.ceil((item.durationMs * item.fps) / 1000) - 1,
        Math.max(0, Math.round((time * item.fps) / 1000)),
      );
      target.keyframes = [
        ...target.keyframes.filter((row) => row.frame !== frame),
        { frame, timeMs: time, box: { ...box }, visible: true },
      ].sort((a, b) => a.timeMs - b.timeMs);
      const parent = item.actions.find((row) => row.id === action.id)!;
      parent.targetIds = [...new Set([...parent.targetIds, id])];
      invalidate(item, id, time);
    });
    targetId.value = id;
    view.value = "target";
    handleCancelDraw();
  }
  /** 对象可见名称等共享字段变更合并连续输入，不允许组件直接修改引用模型。 */
  function handleTargetUpdate(patch: Partial<TargetObject>): void {
    const target = currentTarget.value;
    if (!target) return;
    const keys = Object.keys(patch);
    draft.change(
      (item) => {
        const row = item.targets.find((object) => object.id === target.id)!;
        Object.assign(row, patch, { id: row.id, trackId: row.trackId });
        invalidate(item, target.id);
      },
      `target:${target.id}:${keys.join(",")}`,
    );
  }
  /** 标签变更会清理旧属性并重新应用默认值，先明确告知共享影响。 */
  function handleCategory(labelId: string): void {
    const target = currentTarget.value;
    const label = labels.value.find((row) => row.id === labelId);
    if (!target || !label || draft.locked.value || target.labelId === labelId)
      return;
    Modal.confirm({
      title: t(prefix + "categoryTitle"),
      content: t(prefix + "categoryContent", { label: label.displayName }),
      okText: t("embodiedWorkbench.confirm"),
      cancelText: t("embodiedWorkbench.cancel"),
      onOk: () => {
        draft.change((item) => {
          const row = item.targets.find((object) => object.id === target.id)!;
          row.labelId = label.id;
          row.category = label.displayName;
          row.attributes = getAttributeDefaults(label);
          invalidate(item, row.id);
        });
      },
    });
  }
  /** 模板属性按稳定标签/属性 ID 保存，只读配置不能通过 DOM 事件绕过。 */
  function handleAttribute(
    scope: "target" | "global" | "segment",
    labelId: string,
    attributeId: string,
    value: AttributeValue,
  ): void {
    const label = (
      scope === "global" ? template.value?.globalLabels : template.value?.labels
    )?.find((row) => row.id === labelId);
    const attribute = label?.attributes.find((row) => row.id === attributeId);
    const target = currentTarget.value;
    if (
      !attribute ||
      attribute.readonly ||
      (scope === "target" && target?.labelId !== labelId) ||
      (scope === "segment" &&
        episode.value?.actions.find((row) => row.id === actionId.value)
          ?.labelId !== labelId)
    )
      return;
    // 明确清空用null落盘，避免undefined被JSON省略后重新套用模版默认值。
    const answer = value === undefined ? null : value;
    const currentValues =
      scope === "global"
        ? episode.value?.globalAttributes?.[labelId]
        : scope === "segment"
          ? episode.value?.actions.find((item) => item.id === actionId.value)
              ?.attributes
          : target?.attributes;
    if (
      currentValues &&
      Object.hasOwn(currentValues, attributeId) &&
      JSON.stringify(currentValues[attributeId]) === JSON.stringify(answer)
    )
      return;
    draft.change((item) => {
      if (scope === "global") {
        item.globalAttributes ??= {};
        item.globalAttributes[labelId] ??= {};
        item.globalAttributes[labelId]![attributeId] = answer;
      } else if (scope === "segment") {
        const row = item.actions.find((action) => action.id === actionId.value);
        if (row) {
          row.attributes = { ...row.attributes, [attributeId]: answer };
          row.status = "编辑中";
        }
      } else if (target) {
        const row = item.targets.find((object) => object.id === target.id)!;
        row.attributes = { ...row.attributes, [attributeId]: answer };
        invalidate(item, row.id);
      }
    }, `attribute:${scope}:${labelId}:${attributeId}`);
  }
  return {
    objectDialog,
    drawing,
    currentTarget,
    targetColors,
    availableObjects,
    labels,
    handleTargetSelect,
    handleObjectAdd,
    handleNewObject,
    handleAssociate,
    handleUnlink,
    handleDrawTarget,
    handleCancelDraw,
    handleDraw,
    handleTargetUpdate,
    handleCategory,
    handleAttribute,
  };
}
