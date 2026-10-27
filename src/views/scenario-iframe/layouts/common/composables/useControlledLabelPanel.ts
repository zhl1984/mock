import { computed, shallowRef, type ShallowRef } from "vue";
import utils from "@/utils";
import type { ScenarioLabelPanelLabel } from "../../../type";
import type {
  ScenarioObjectFormItem,
  ScenarioTemplateItemId,
} from "../../../templates/types";
import type {
  ControlledPanelAction,
  ControlledPanelContext,
  ControlledPanelSnapshot,
} from "../types";
import { normalizeObjectRelations } from "./objectRelations";

interface ControlledPanelOptions {
  scope: () => Pick<ControlledPanelContext, "taskId" | "itemId">;
  dispatch: (
    action: ControlledPanelAction,
    context: ControlledPanelContext,
  ) => void;
  allowMultipleAnnotationsPerObject: () => boolean;
}

/** 新接入入口：只持有宿主确认快照，不改变旧 2D 本地状态和保存策略。 */
export function useControlledLabelPanel<
  S extends ControlledPanelSnapshot = ControlledPanelSnapshot,
>(options: ControlledPanelOptions) {
  const state: ShallowRef<S | null> = shallowRef(null);
  // 所有展示均来自同一快照，属性区不会单独维护另一份对象集合。
  const activeObject = computed(() =>
    state.value?.objects.find((object) => object.id === state.value?.objectId),
  );
  const activeSchema = computed(
    () =>
      activeObject.value?.schema ??
      state.value?.labels.find(
        (label) => label.id === activeObject.value?.labelKey,
      )?.schema ??
      [],
  );
  const labels = computed(
    () =>
      state.value?.labels.map((label) => {
        const objects = state.value!.objects.filter(
          (object) => object.labelKey === label.id,
        );
        return {
          ...label,
          objectCount: objects.length,
          visible: objects.some((object) => object.visible !== false),
        };
      }) ?? [],
  );
  const showAnnotationHierarchy = computed(
    options.allowMultipleAnnotationsPerObject,
  );

  /** 接收方先验证载荷形状；这里统一拒绝跨会话和晚到的确认快照。 */
  function acceptSnapshot(value: S) {
    const scope = options.scope();
    if (
      value.context.taskId !== scope.taskId ||
      value.context.itemId !== scope.itemId
    )
      return false;
    if (state.value && value.context.revision <= state.value.context.revision)
      return false;
    const snapshot = utils.cloneDeep(value);
    snapshot.objects = normalizeObjectRelations(snapshot.objects);
    state.value = snapshot;
    return true;
  }

  /** 事件绑定渲染时上下文，切帧、撤销或外部更新后旧回调立即失效。 */
  function isCurrentContext(context: ControlledPanelContext) {
    const scope = options.scope();
    return (
      context.taskId === scope.taskId &&
      context.itemId === scope.itemId &&
      !!state.value &&
      utils.isEqual(context, state.value.context)
    );
  }

  /** 按当前标签取展示对象，不修改关联或给模板透传几何数据。 */
  function getObjectProps(labelId: ScenarioTemplateItemId) {
    return {
      items:
        state.value?.objects.filter((object) => object.labelKey === labelId) ??
        [],
      active: state.value?.objectId ?? null,
      annotationId: state.value?.annotationId ?? null,
    };
  }

  // 捕获快照版本；发送前再次校验，防止缓存的模板回调串写新对象。
  const sendAction = computed(() => {
    const context = state.value?.context;
    return (action: ControlledPanelAction) => {
      if (context && isCurrentContext(context))
        options.dispatch(action, context);
    };
  });
  // 标签选择、显隐和批删使用相同上下文，不改变旧工作台的保存时机。
  const labelEvents = computed(() => {
    const send = sendAction.value;
    return {
      "active-change": (labelId: number) =>
        send({ type: "select-label", labelId }),
      "visibility-change": (value: { labelId: number; visible: boolean }) =>
        send({ type: "label-visibility", ...value }),
      "objects-delete": (label: ScenarioLabelPanelLabel) =>
        send({ type: "delete-label-objects", labelId: label.id }),
    };
  });
  // 模板事件转换为通用意图，具体权限和命令确认由接入方执行。
  const objectEvents = computed(() => {
    const send = sendAction.value;
    return {
      "active-change": (objectId: string | number | null) =>
        send({ type: "select-object", objectId }),
      "visibility-change": (value: {
        objectId: string | number;
        visible: boolean;
      }) => send({ type: "object-visibility", ...value }),
      "annotation-active": (value: {
        objectId: string | number;
        annotationId: string | number;
      }) => send({ type: "select-annotation", ...value }),
      "annotation-delete": (value: {
        objectId: string | number;
        annotationId: string | number;
      }) => send({ type: "delete-annotation", ...value }),
      delete: (object: ScenarioObjectFormItem) =>
        send({ type: "delete-object", objectId: object.id }),
      rename: (value: { objectId: string | number; label: string }) =>
        send({
          type: "rename-object",
          objectId: value.objectId,
          name: value.label,
        }),
    };
  });
  // 属性补丁捕获当时选中对象；对象切换后不会把旧表单内容写入新对象。
  const propertyChange = computed(() => {
    const objectId = activeObject.value?.id;
    const send = sendAction.value;
    return (values: Record<string, unknown>) => {
      if (objectId !== undefined)
        send({ type: "update-values", objectId, values });
    };
  });
  // 公共 Panel 使用同一份已确认状态和版本绑定事件；road 只负责传递该视图。
  const view = computed(() => ({
    key: JSON.stringify([
      state.value?.context.taskId,
      state.value?.context.itemId,
      state.value?.context.frameId,
    ]),
    labels: labels.value,
    labelId: state.value?.labelId ?? null,
    objectId: state.value?.objectId ?? null,
    annotationId: state.value?.annotationId ?? null,
    annotationNames: state.value?.annotationNames,
    allowMultipleAnnotationsPerObject: showAnnotationHierarchy.value,
    getObjectProps,
    labelEvents: labelEvents.value,
    objectEvents: objectEvents.value,
  }));
  return {
    view,
    state,
    acceptSnapshot,
    isCurrentContext,
    activeObject,
    activeSchema,
    labels,
    getObjectProps,
    showAnnotationHierarchy,
    labelEvents,
    objectEvents,
    propertyChange,
  };
}

/** 面板的可选受控接口；事件绑定快照版本，不暴露写入对象集合的入口。 */
export type ControlledLabelPanelView = ReturnType<
  typeof useControlledLabelPanel
>["view"]["value"];
