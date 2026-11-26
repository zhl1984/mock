import { describe, expect, it } from "vitest";
import {
  failMockFileWrites,
  readTestMockRecord,
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
import { useMedicalAnnotations } from "./useMedicalAnnotations";
import {
  createMedicalGlobalTags,
  isMedicalSnapshot,
} from "@/api/medical-annotation-mock";
import type { MedicalAnnotation, MedicalContext } from "./types";

useMockFileStorage();
const context: MedicalContext = {
  projectId: "PJ202610210001",
  taskId: "medical-task-3",
  itemId: "medical-task-3-sample-1",
};
const globals = createMedicalGlobalTags();
const rectangle: MedicalAnnotation = {
  id: "medical-object-1",
  order: 1,
  slice: 8,
  label: "肺结节",
  labelName: "肺结节 1",
  x: 25,
  y: 30,
  width: 10,
  height: 15,
  visible: true,
  isAiSuggestion: false,
  shape: "rectangle",
};

/** 与正式API使用同一身份编码，仅用于检查文件隔离和失败后内容。 */
function key(value: MedicalContext): string {
  return `medical-annotation:${JSON.stringify([value.projectId, value.taskId, value.itemId])}`;
}

describe("医疗标注样本状态", () => {
  it("肺结节属性随对象撤回、恢复、保存和清空，兼容旧备注", async () => {
    const state = useMedicalAnnotations();
    await state.load(context);
    state.change([{ ...rectangle, customText1: "旧备注" }]);
    const attributes = {
      meanCtValue: -71.2,
      lungLobe: "rightMiddle",
      imagingSigns: ["lobulation", "shortSpiculation"],
    } as const;
    state.update(rectangle.id, {
      ...attributes,
      imagingSigns: [...attributes.imagingSigns],
    });
    state.undo();
    expect(state.annotations.value[0]?.meanCtValue).toBeUndefined();
    state.redo();
    await state.save();
    await state.load(context);
    expect(state.annotations.value[0]).toMatchObject({
      ...attributes,
      customText1: "旧备注",
      slice: rectangle.slice,
    });
    const cleared = { meanCtValue: null, lungLobe: null, imagingSigns: [] };
    state.update(rectangle.id, cleared);
    await state.save();
    await state.load(context);
    expect(state.annotations.value[0]).toMatchObject(cleared);
  });

  it("旧快照补齐全局标签，备注可撤回恢复、保存刷新且样本隔离", async () => {
    await writeTestMockRecord(key(context), {
      status: "saved",
      annotations: [rectangle],
    });
    const state = useMedicalAnnotations();
    await state.load(context);
    expect(state.annotations.value).toEqual([rectangle, ...globals]);
    expect(state.isSaved.value).toBe(true);
    const tag = globals[0]!;
    state.update(tag.id, { customText1: "待复核影像区域" });
    state.undo();
    expect(
      state.annotations.value.find((item) => item.id === tag.id)?.customText1,
    ).toBe("");
    state.redo();
    await state.save();
    await state.load({ ...context, itemId: "medical-task-3-sample-2" });
    expect(state.annotations.value).toEqual(globals);
    await state.load(context);
    expect(
      state.annotations.value.find((item) => item.id === tag.id)?.customText1,
    ).toBe("待复核影像区域");
    // 对象级删除不能移除全局入口，重新加载也不能覆盖原备注。
    state.change([]);
    expect(
      state.annotations.value.filter((item) => item.isGlobalTag),
    ).toHaveLength(2);
    expect(
      state.annotations.value.find((item) => item.id === tag.id)?.customText1,
    ).toBe("待复核影像区域");
  });

  it("全局属性独立校验，不能借全局标记绕过矩形层号约束", () => {
    expect(isMedicalSnapshot({ status: "saved", annotations: globals })).toBe(
      true,
    );
    for (const patch of [
      { slice: 8 },
      { id: rectangle.id },
      { customText1: 123 },
      { isGlobalTag: "true" },
    ]) {
      expect(
        isMedicalSnapshot({
          status: "saved",
          annotations: [{ ...globals[0], ...patch }],
        }),
      ).toBe(false);
    }
  });

  it("保存到文件后重新加载，按任务和样本隔离矩形及提交状态", async () => {
    const state = useMedicalAnnotations();
    await state.load(context);
    expect(state.isSaved.value).toBe(true);
    state.change([rectangle]);
    expect(state.isSaved.value).toBe(false);
    await state.save("submitted");
    expect(state.isSaved.value).toBe(true);
    expect(await readTestMockRecord(key(context))).toEqual({
      annotations: [rectangle, ...globals],
      status: "submitted",
    });
    const reloaded = useMedicalAnnotations();
    await reloaded.load(context);
    expect(reloaded.annotations.value).toEqual([rectangle, ...globals]);
    await reloaded.load({ ...context, itemId: "medical-task-3-sample-2" });
    expect(reloaded.annotations.value).toEqual(globals);
    await reloaded.load({ ...context, taskId: "medical-task-5" });
    expect(reloaded.annotations.value).toEqual(globals);
  });

  it("跨层修改、删除和撤销恢复保留原层号及保存基线", async () => {
    const state = useMedicalAnnotations();
    await state.load(context);
    state.change([rectangle]);
    await state.save();
    state.change([
      ...state.annotations.value,
      { ...rectangle, id: "medical-object-2", order: 2, slice: 19 },
    ]);
    state.update(rectangle.id, { x: 40, labelName: "复查区域" });
    expect(state.annotations.value[0]?.slice).toBe(8);
    state.undo();
    expect(state.annotations.value[0]?.x).toBe(25);
    state.undo();
    expect(state.annotations.value).toEqual([rectangle, ...globals]);
    expect(state.isSaved.value).toBe(true);
    state.redo();
    expect(
      state.annotations.value.find((item) => item.id === "medical-object-2")
        ?.slice,
    ).toBe(19);
    state.change([]);
    state.undo();
    expect(
      state.annotations.value.filter((item) => !item.isGlobalTag),
    ).toHaveLength(2);
    state.update(rectangle.id, { visible: false });
    expect(state.future.value).toHaveLength(0);
  });

  it("保存失败保留编辑、旧文件及未保存状态", async () => {
    const state = useMedicalAnnotations();
    await state.load(context);
    state.change([rectangle]);
    await state.save();
    state.update(rectangle.id, { width: 20 });
    failMockFileWrites();
    await expect(state.save()).rejects.toThrow();
    expect(state.isSaved.value).toBe(false);
    expect(state.busy.value).toBe(false);
    expect(state.annotations.value[0]?.width).toBe(20);
    expect(await readTestMockRecord(key(context))).toEqual({
      annotations: [rectangle, ...globals],
      status: "saved",
    });
  });

  it("目标样本读取失败时原样本仍可编辑和保存，首次损坏禁止覆盖", async () => {
    const target = { ...context, itemId: "medical-task-3-sample-2" };
    await writeTestMockRecord(key(target), {
      status: "saved",
      annotations: "bad",
    });
    const state = useMedicalAnnotations();
    await state.load(context);
    state.change([rectangle]);
    await expect(state.load(target)).rejects.toThrow();
    expect(state.loadFailed.value).toBe(false);
    expect(state.annotations.value).toEqual([rectangle, ...globals]);
    state.update(rectangle.id, { labelName: "保留的编辑" });
    await state.save();
    expect(state.isSaved.value).toBe(true);
    expect(await readTestMockRecord(key(target))).toEqual({
      status: "saved",
      annotations: "bad",
    });
    const fresh = useMedicalAnnotations();
    await expect(fresh.load(target)).rejects.toThrow();
    expect(fresh.loadFailed.value).toBe(true);
    await expect(fresh.save()).rejects.toThrow();
  });

  it("拒绝层号越界、无效矩形和重复ID，允许空标注", () => {
    expect(isMedicalSnapshot({ status: "saved", annotations: [] })).toBe(true);
    for (const patch of [
      { slice: 0 },
      { slice: 114 },
      { slice: 1.5 },
      { x: -1 },
      { width: 0 },
      { x: 98, width: 10 },
      { height: Number.NaN },
    ]) {
      expect(
        isMedicalSnapshot({
          status: "saved",
          annotations: [{ ...rectangle, ...patch }],
        }),
      ).toBe(false);
    }
    expect(
      isMedicalSnapshot({
        status: "saved",
        annotations: [rectangle, rectangle],
      }),
    ).toBe(false);
  });
});
it("关联的测量随所属对象删除及撤回，旧测量继续独立显示", async () => {
  const state = useMedicalAnnotations();
  await state.load(context);
  state.change([rectangle]);
  const legacy = {
    id: "legacy-length",
    slice: 8,
    visible: true,
    measurement: {
      tool: "length" as const,
      points: [
        { x: 25, y: 30 },
        { x: 25, y: 40 },
      ],
    },
  };
  const linked = {
    ...legacy,
    id: "linked-length",
    annotationId: rectangle.id,
  };
  state.changeMeasurements([legacy, linked]);
  await state.save();
  await state.load(context);
  expect(state.measurements.value).toEqual([legacy, linked]);
  state.change([]);
  expect(state.measurements.value).toEqual([legacy]);
  state.undo();
  expect(state.annotations.value).toContainEqual(rectangle);
  expect(state.measurements.value).toEqual([legacy, linked]);
  state.redo();
  expect(state.measurements.value).toEqual([legacy]);
});

it("测量独立保存、撤回恢复且不产生标注对象", async () => {
  const state = useMedicalAnnotations();
  await state.load(context);
  const measured = {
    id: "measurement-1",
    slice: 8,
    visible: true,
    measurement: {
      tool: "length" as const,
      points: [
        { x: 25, y: 30 },
        { x: 25, y: 40 },
      ],
    },
  };
  state.changeMeasurements([measured]);
  measured.measurement.points[0]!.y = 99;
  expect(state.measurements.value[0]!.measurement.points[0]!.y).toBe(30);
  expect(state.annotations.value).toEqual(globals);
  state.changeMeasurements([
    {
      ...state.measurements.value[0]!,
      measurement: {
        tool: "length",
        points: [
          { x: 25, y: 35 },
          { x: 25, y: 40 },
        ],
      },
    },
  ]);
  state.undo();
  expect(state.measurements.value[0]!.measurement.points[0]!.y).toBe(30);
  state.redo();
  const entry = state.measurements.value[0]!;
  state.changeMeasurements([
    {
      ...entry,
      measurement: { ...entry.measurement, labelPosition: { x: 65, y: 45 } },
    },
  ]);
  state.undo();
  expect(
    state.measurements.value[0]!.measurement.labelPosition,
  ).toBeUndefined();
  state.redo();
  await state.save();
  const stored = await readTestMockRecord(key(context));
  expect(stored).toMatchObject({
    annotations: globals,
    measurements: [{ id: measured.id }],
  });
  await state.load({ ...context, itemId: "medical-task-3-sample-2" });
  expect(state.measurements.value).toEqual([]);
  await state.load(context);
  expect(state.measurements.value[0]!.measurement.points[0]!.y).toBe(35);
  expect(state.measurements.value[0]!.measurement.labelPosition).toEqual({
    x: 65,
    y: 45,
  });
  expect(state.annotations.value).toEqual(globals);
  expect(state.isSaved.value).toBe(true);
  state.change([rectangle]);
  expect(state.annotations.value[0]!.order).toBe(1);
});

it("旧测量从对象集合迁移，保存后不会再次作为标注对象出现", async () => {
  await writeTestMockRecord(key(context), {
    status: "saved",
    annotations: [
      rectangle,
      {
        ...rectangle,
        id: "legacy-measurement",
        measurement: {
          tool: "length",
          points: [
            { x: 25, y: 30 },
            { x: 25, y: 40 },
          ],
        },
      },
    ],
  });
  const state = useMedicalAnnotations();
  await state.load(context);
  expect(state.annotations.value).toEqual([rectangle, ...globals]);
  expect(state.measurements.value).toHaveLength(1);
  expect(state.measurements.value[0]!.id).toBe("legacy-measurement");
  await state.save();
  expect(await readTestMockRecord(key(context))).toMatchObject({
    annotations: [rectangle, ...globals],
    measurements: [{ id: "legacy-measurement" }],
  });
});

it("医疗批注与样本一起保存恢复，失败保留草稿且不混入其他样本", async () => {
  const state = useMedicalAnnotations();
  await state.load(context);
  const comment = {
    id: "review-comment-1",
    order: 1,
    labelName: "肺结节 1",
    reason: "检查病灶边界",
    type: "must-fix" as const,
    review: {
      id: "review-round-1",
      createdAt: "2026-11-20T01:00:00.000Z",
      reviewer: "审核员",
    },
  };
  state.changeComments([comment]);
  expect(state.isSaved.value).toBe(false);
  await state.save();
  const restored = useMedicalAnnotations();
  await restored.load(context);
  expect(restored.comments.value).toEqual([comment]);
  await restored.load({ ...context, itemId: "another-medical-sample" });
  expect(restored.comments.value).toEqual([]);
  restored.changeComments([comment]);
  failMockFileWrites();
  await expect(restored.save()).rejects.toThrow();
  expect(restored.comments.value).toEqual([comment]);
  expect(restored.isSaved.value).toBe(false);
});

it("删除标注不删除审核记录，损坏的批注快照不能覆盖已有文件", async () => {
  const comment = {
    id: "old-review",
    order: 1,
    labelName: "肺结节 1",
    reason: "请核对其他层",
    type: "suggestion" as const,
  };
  await writeTestMockRecord(key(context), {
    status: "saved",
    annotations: [rectangle],
    comments: [comment],
  });
  const state = useMedicalAnnotations();
  await state.load(context);
  state.change([]);
  state.changeMeasurements([]);
  expect(state.comments.value).toEqual([comment]);
  await state.save();
  expect(await readTestMockRecord(key(context))).toMatchObject({
    comments: [comment],
  });
  expect(
    isMedicalSnapshot({
      status: "saved",
      annotations: [],
      comments: [{ id: "invalid" }],
    }),
  ).toBe(false);
});
