import { describe, expect, it, vi } from "vitest";
import {
  assignAnnotationsToObjects,
  normalizeObjectRelations,
} from "./objectRelations";
import { useControlledLabelPanel } from "./useControlledLabelPanel";
import type { ControlledPanelSnapshot } from "../types";
import type { ScenarioLabelPanelObject } from "../../../type";

vi.mock("@/utils", async () => {
  const { lodashUtils } = await import("@/utils/lodash");
  return { default: lodashUtils };
});

/** 构造带真实关系的快照，避免测试依赖工作台专属协议。 */
function snapshot(revision = 1): ControlledPanelSnapshot {
  return {
    context: { taskId: "task", itemId: "item", frameId: "frame", revision },
    labels: [{ id: 1, label: "车辆", schema: [] }],
    objects: [
      {
        id: "object",
        label: "保留名称",
        labelKey: 1,
        annotations: ["a"],
        form: { count: 0 },
      },
    ],
    labelId: 1,
    objectId: "object",
    annotationId: "a",
    readOnly: false,
  };
}

/** 新标注的命名和身份仍由调用方提供，公共策略只管理归属。 */
function createObject(annotationId: string | number): ScenarioLabelPanelObject {
  return {
    id: `object-${annotationId}`,
    label: String(annotationId),
    labelKey: 1,
    annotations: [annotationId],
    form: {},
  };
}

describe("受控面板公共关系与命令确认", () => {
  it("多标注追加当前同标签可见对象，重复新增不重复归属", () => {
    const input = snapshot();
    const result = assignAnnotationsToObjects({
      objects: input.objects,
      annotationIds: ["a", "b", "b"],
      labelId: 1,
      objectId: "object",
      allowMultipleAnnotationsPerObject: true,
      createObject,
    });
    expect(result.objects).toHaveLength(1);
    expect(result.objects[0]?.annotations).toEqual(["a", "b"]);
    expect(result.objectId).toBe("object");
    expect(input.objects[0]?.annotations).toEqual(["a"]);
  });

  it("单标注每项新建对象，切换策略不拆分历史关系", () => {
    const input = snapshot();
    input.objects[0]!.annotations.push("historical");
    const result = assignAnnotationsToObjects({
      objects: input.objects,
      annotationIds: ["b", "c"],
      labelId: 1,
      objectId: "object",
      allowMultipleAnnotationsPerObject: false,
      createObject,
    });
    expect(result.objects.map((object) => object.annotations)).toEqual([
      ["a", "historical"],
      ["b"],
      ["c"],
    ]);
  });

  it.each([{ labelKey: 2 }, { visible: false }])(
    "不向其他标签或隐藏的当前对象追加",
    (patch) => {
      const objects = snapshot().objects.map((object) => ({
        ...object,
        ...patch,
      }));
      const result = assignAnnotationsToObjects({
        objects,
        annotationIds: ["b"],
        labelId: 1,
        objectId: "object",
        allowMultipleAnnotationsPerObject: true,
        createObject,
      });
      expect(result.objects).toHaveLength(2);
      expect(result.objectId).toBe("object-b");
    },
  );

  it("快照去重保留第一次明确归属、名称和属性，不按当前选择重新分配", () => {
    const input = snapshot().objects;
    const result = normalizeObjectRelations([
      ...input,
      { ...input[0]!, id: "second", annotations: ["a", "b", "b"] },
      input[0]!,
    ]);
    expect(result).toHaveLength(2);
    expect(result.map((object) => object.annotations)).toEqual([["a"], ["b"]]);
    expect(result[0]).toMatchObject({ label: "保留名称", form: { count: 0 } });
  });

  it("重复对象保留首次字段并合并未重复的明确关联", () => {
    const object = snapshot().objects[0]!;
    const result = normalizeObjectRelations([
      object,
      { ...object, label: "晚到名称", annotations: ["a", "b"] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      label: "保留名称",
      annotations: ["a", "b"],
    });
  });

  it("只接受当前会话更新快照，删除改名等待确认且旧渲染事件失效", () => {
    const dispatch = vi.fn();
    const panel = useControlledLabelPanel({
      scope: () => ({ taskId: "task", itemId: "item" }),
      dispatch,
      allowMultipleAnnotationsPerObject: () => false,
    });
    expect(panel.acceptSnapshot(snapshot())).toBe(true);
    const stale = panel.objectEvents.value.rename;
    panel.objectEvents.value.delete({ id: "object", label: "保留名称" });
    expect(panel.state.value?.objects).toHaveLength(1);
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      { type: "delete-object", objectId: "object" },
      snapshot().context,
    );
    expect(panel.acceptSnapshot(snapshot())).toBe(false);
    expect(
      panel.acceptSnapshot({
        ...snapshot(2),
        context: { ...snapshot(2).context, itemId: "other" },
      }),
    ).toBe(false);
    expect(panel.acceptSnapshot(snapshot(2))).toBe(true);
    dispatch.mockClear();
    stale({ objectId: "object", label: "过期名称" });
    expect(dispatch).not.toHaveBeenCalled();
    expect(panel.labels.value[0]?.objectCount).toBe(1);
    expect(panel.showAnnotationHierarchy.value).toBe(false);
  });
});
