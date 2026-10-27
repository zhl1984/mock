import { describe, expect, it, vi } from "vitest";
import {
  useControlledPropertyPanel,
  isControlledPropertySnapshot,
  type ControlledPropertySnapshot,
} from "./useControlledPropertyPanel";

// 只隔离工具入口的路由依赖，保留真实克隆和相等比较能力。
vi.mock("@/utils", async () => ({
  default: (await import("@/utils/lodash")).lodashUtils,
}));

/** 用独立属性快照验证公共状态，不建立标签树或工作台实例。 */
function snapshot(revision = 1): ControlledPropertySnapshot {
  return {
    context: { taskId: "task", itemId: "item", frameId: "frame", revision },
    objectId: "object",
    schema: [],
    values: { text: "a" },
    readOnly: false,
  };
}

describe("受控属性快照", () => {
  it("拒绝字段或枚举选项结构非法的输入，避免表单在渲染时崩溃", () => {
    expect(isControlledPropertySnapshot(snapshot())).toBe(true);
    expect(
      isControlledPropertySnapshot({ ...snapshot(), schema: [null] }),
    ).toBe(false);
    expect(
      isControlledPropertySnapshot({
        ...snapshot(),
        schema: [{ id: "f", type: "DROPDOWN", name: "字段", options: {} }],
      }),
    ).toBe(false);
    expect(
      isControlledPropertySnapshot({
        ...snapshot(),
        schema: [{ id: "f", type: "DROPDOWN", name: "字段", options: [null] }],
      }),
    ).toBe(false);
  });
  it("接受当前会话的新快照，编辑只发补丁且旧渲染回调不能串写", () => {
    const emit = vi.fn();
    const panel = useControlledPropertyPanel({
      scope: () => ({ taskId: "task", itemId: "item" }),
      readOnly: () => false,
      emitChange: emit,
    });
    expect(panel.acceptSnapshot(snapshot())).toBe(true);
    const previousChange = panel.change.value;
    previousChange({ text: "b" });
    expect(emit).toHaveBeenCalledWith({
      context: snapshot().context,
      objectId: "object",
      values: { text: "b" },
    });
    expect(panel.state.value?.values).toEqual({ text: "a" });
    expect(panel.acceptSnapshot(snapshot())).toBe(false);
    expect(panel.acceptSnapshot({ ...snapshot(2), objectId: "second" })).toBe(
      true,
    );
    previousChange({ text: "late" });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(
      panel.acceptSnapshot({
        ...snapshot(3),
        context: { ...snapshot(3).context, itemId: "wrong" },
      }),
    ).toBe(false);
  });

  it("路由与宿主只读取严格者，空对象清除属性并禁止编辑", () => {
    const emit = vi.fn();
    let routeReadOnly = true;
    const panel = useControlledPropertyPanel({
      scope: () => ({ taskId: "task", itemId: "item" }),
      readOnly: () => routeReadOnly,
      emitChange: emit,
    });
    panel.acceptSnapshot(snapshot());
    panel.change.value({ text: "blocked" });
    routeReadOnly = false;
    panel.acceptSnapshot({ ...snapshot(2), readOnly: true });
    panel.change.value({ text: "blocked" });
    panel.acceptSnapshot({
      ...snapshot(3),
      objectId: null,
      values: { text: "stale" },
    });
    expect(panel.state.value?.values).toBeNull();
    panel.change.value({ text: "blocked" });
    expect(emit).not.toHaveBeenCalled();
  });
});
