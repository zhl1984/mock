import { computed, shallowRef, type ShallowRef } from "vue";
import utils from "@/utils";
import type { DynamicFormField } from "@/dynamic-form/types";
import type { ControlledPanelContext } from "../types";

/** 属性 iframe 只接收当前对象投影，不建立标签或对象业务集合。 */
export interface ControlledPropertySnapshot {
  context: ControlledPanelContext;
  objectId: string | number | null;
  schema: DynamicFormField[];
  values: Record<string, unknown> | null;
  readOnly: boolean;
}

/** 字段变更保留渲染时的上下文，由宿主确认后回显。 */
export interface ControlledPropertyChange {
  context: ControlledPanelContext;
  objectId: string | number;
  values: Record<string, unknown>;
}

/** 消息边界验证渲染依赖字段；工作台扩展元信息由对应适配器校验。 */
export function isControlledPropertySnapshot(
  value: unknown,
): value is ControlledPropertySnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<ControlledPropertySnapshot>;
  const context = snapshot.context;
  return (
    !!context &&
    typeof context.taskId === "string" &&
    typeof context.itemId === "string" &&
    typeof context.frameId === "string" &&
    Number.isSafeInteger(context.revision) &&
    (snapshot.objectId === null ||
      typeof snapshot.objectId === "string" ||
      typeof snapshot.objectId === "number") &&
    Array.isArray(snapshot.schema) &&
    snapshot.schema.every(
      (field) =>
        field &&
        typeof field.id === "string" &&
        typeof field.type === "string" &&
        typeof field.name === "string" &&
        (field.options === undefined ||
          (Array.isArray(field.options) &&
            field.options.every(
              (option) => option && typeof option.label === "string",
            ))),
    ) &&
    (snapshot.values === null ||
      (!!snapshot.values &&
        typeof snapshot.values === "object" &&
        !Array.isArray(snapshot.values))) &&
    typeof snapshot.readOnly === "boolean"
  );
}

/** 新接入方显式使用的受控属性状态，既有 2D PropertyPanel 不改用此入口。 */
export function useControlledPropertyPanel<
  S extends ControlledPropertySnapshot = ControlledPropertySnapshot,
>(options: {
  scope: () => Pick<ControlledPanelContext, "taskId" | "itemId">;
  readOnly: () => boolean;
  emitChange: (change: ControlledPropertyChange) => void;
}) {
  const state: ShallowRef<S | null> = shallowRef(null);
  // 路由权限与宿主权限取严格者，宿主快照不能解除只读入口的限制。
  const disabled = computed(
    () => options.readOnly() || state.value?.readOnly !== false,
  );

  /** 拒绝其他样本和重复/迟到版本；空对象清空表单而不保留前一个对象的值。 */
  function acceptSnapshot(snapshot: S) {
    const scope = options.scope();
    if (
      snapshot.context.taskId !== scope.taskId ||
      snapshot.context.itemId !== scope.itemId ||
      (state.value && snapshot.context.revision <= state.value.context.revision)
    )
      return false;
    state.value = utils.cloneDeep({
      ...snapshot,
      values: snapshot.objectId === null ? null : snapshot.values,
    });
    return true;
  }

  /** 同时检查对象身份与帧版本，旧组件事件不能写到新的对象。 */
  function isCurrent(snapshot: S) {
    const scope = options.scope();
    return (
      snapshot.context.taskId === scope.taskId &&
      snapshot.context.itemId === scope.itemId &&
      snapshot.objectId === state.value?.objectId &&
      utils.isEqual(snapshot.context, state.value?.context)
    );
  }

  // 捕获渲染时的身份；字段输入不原地修改宿主快照，连续输入仍可使用同一版本。
  const change = computed(() => {
    const snapshot = state.value;
    return (values: Record<string, unknown>) => {
      if (
        !snapshot ||
        snapshot.objectId === null ||
        disabled.value ||
        !isCurrent(snapshot)
      )
        return;
      options.emitChange({
        context: utils.cloneDeep(snapshot.context),
        objectId: snapshot.objectId,
        values: utils.cloneDeep(values),
      });
    };
  });

  return { state, disabled, acceptSnapshot, isCurrent, change };
}
