import { describe, expect, it } from "vitest";

import { createRoadMockHost } from "./roadMock";
import type {
  RoadAction,
  RoadMockHost,
} from "@/views/scenario-iframe/layouts/road/types";

/** 每次使用宿主最新版本，只有测试过期事件时才保留旧上下文。 */
function dispatch(host: RoadMockHost, action: RoadAction) {
  return host.dispatch({ context: host.snapshot().context, action });
}

describe("道路 Mock 宿主边界", () => {
  it("显式打开属性定位对象且不标脏，只读也可查看", () => {
    const host = createRoadMockHost("task", "item", true);
    const state = dispatch(host, {
      type: "open-object-properties",
      objectId: "car-2",
    });
    expect(state.objectId).toBe("car-2");
    expect(state.dirty).toBe(false);
    const unchanged = dispatch(host, {
      type: "open-object-properties",
      objectId: "missing",
    });
    expect(unchanged.context.revision).toBe(state.context.revision);
    expect(unchanged.objectId).toBe("car-2");
  });

  it("默认值保留 0、false、数组，快照不能通过引用篡改宿主", () => {
    const host = createRoadMockHost("task", "item", false);
    const state = host.snapshot();
    expect(state.objects[0]?.form).toMatchObject({
      speed: 0,
      parked: false,
      features: ["normal"],
    });
    state.objects[0]!.form.speed = 99;
    (state.objects[0]!.form.features as string[]).push("large");
    expect(host.snapshot().objects[0]?.form).toMatchObject({
      speed: 0,
      features: ["normal"],
    });
    expect(state.labels.map((label) => label.objectCount)).toEqual([2, 1]);
  });

  it("跨对象、帧和任务的延迟修改不会串写", () => {
    const host = createRoadMockHost("task", "item", false);
    const selected = dispatch(host, {
      type: "select-object",
      objectId: "car-1",
    });
    dispatch(host, { type: "select-object", objectId: "car-2" });
    host.dispatch({
      context: selected.context,
      action: {
        type: "update-values",
        objectId: "car-1",
        values: { speed: 99 },
      },
    });
    dispatch(host, {
      type: "update-values",
      objectId: "car-1",
      values: { speed: 99 },
    });
    dispatch(host, {
      type: "update-values",
      objectId: "car-2",
      values: { speed: 25 },
    });
    expect(
      host.snapshot().objects.find((object) => object.id === "car-1")?.form
        .speed,
    ).toBe(0);
    const oldFrame = host.snapshot();
    host.switchFrame("frame-2");
    host.dispatch({
      context: oldFrame.context,
      action: { type: "delete-object", objectId: "car-2" },
    });
    const current = host.snapshot();
    host.dispatch({
      context: { ...current.context, taskId: "other-task" },
      action: { type: "delete-object", objectId: "car-3" },
    });
    host.dispatch({
      context: { ...current.context, itemId: "other-item" },
      action: { type: "delete-object", objectId: "car-3" },
    });
    expect(host.snapshot().objects).toHaveLength(2);
    expect(host.snapshot().objectId).toBeNull();
    expect(
      host
        .switchFrame("frame-1")
        .objects.find((object) => object.id === "car-2")?.form.speed,
    ).toBe(25);
  });

  it("只读允许选择显隐，拒绝持久化修改与保存", async () => {
    const host = createRoadMockHost("task", "item", true);
    dispatch(host, { type: "select-object", objectId: "car-1" });
    dispatch(host, {
      type: "object-visibility",
      objectId: "car-1",
      visible: false,
    });
    dispatch(host, {
      type: "rename-object",
      objectId: "car-1",
      name: "不得写入",
    });
    dispatch(host, { type: "delete-object", objectId: "car-1" });
    dispatch(host, { type: "delete-label-objects", labelId: 1 });
    dispatch(host, {
      type: "update-values",
      objectId: "car-1",
      values: { speed: 99 },
    });
    const state = host.snapshot();
    expect(state.objectId).toBe("car-1");
    expect(state.objects[0]).toMatchObject({
      label: "车辆 1",
      visible: false,
      form: { speed: 0 },
    });
    expect(state.dirty).toBe(false);
    expect(state.objects).toHaveLength(3);
    await expect(host.save()).rejects.toThrow();
  });

  it("过滤未知和只读字段，显隐与选择不会标脏", () => {
    const host = createRoadMockHost("task", "item", false);
    dispatch(host, { type: "select-label", labelId: 1 });
    dispatch(host, { type: "label-visibility", labelId: 1, visible: false });
    dispatch(host, { type: "select-object", objectId: "car-1" });
    expect(host.snapshot().dirty).toBe(false);
    dispatch(host, {
      type: "update-values",
      objectId: "car-1",
      values: { source: "覆盖只读", unknown: "未知", speed: 35 },
    });
    const state = host.snapshot();
    expect(state.objects[0]?.form).toMatchObject({
      source: "Mock 模拟宿主",
      speed: 35,
    });
    expect(state.objects[0]?.form).not.toHaveProperty("unknown");
    expect(state.labels[0]?.visible).toBe(false);
    expect(state.dirty).toBe(true);
  });

  it("保存失败保留草稿与旧保存数据，重试和回读保持多帧结果一致", async () => {
    const host = createRoadMockHost("task", "item", false);
    dispatch(host, { type: "select-object", objectId: "car-1" });
    dispatch(host, {
      type: "update-values",
      objectId: "car-1",
      values: { speed: 45 },
    });
    await expect(host.save(true)).rejects.toThrow();
    expect(host.snapshot().dirty).toBe(true);
    expect(host.snapshot().objects[0]?.form.speed).toBe(45);
    expect(host.reload().objects[0]?.form.speed).toBe(0);
    dispatch(host, {
      type: "update-values",
      objectId: "car-1",
      values: { speed: 45 },
    });
    host.switchFrame("frame-2");
    dispatch(host, {
      type: "rename-object",
      objectId: "car-3",
      name: "第二帧改名",
    });
    await host.save();
    dispatch(host, { type: "delete-object", objectId: "car-3" });
    expect(host.reload().objects[0]?.label).toBe("第二帧改名");
    expect(host.switchFrame("frame-1").objects[0]?.form.speed).toBe(45);
    expect(host.snapshot().dirty).toBe(false);
    // 新宿主实例没有共享前一预览会话的保存区。
    expect(
      createRoadMockHost("task", "item", false).snapshot().objects[0]?.form
        .speed,
    ).toBe(0);
  });

  it("删除标注及对象后清理选择和分组数量，重复删除无额外变更", () => {
    const host = createRoadMockHost("task", "item", false);
    dispatch(host, {
      type: "select-annotation",
      objectId: "car-1",
      annotationId: "car-1-annotation",
    });
    dispatch(host, {
      type: "delete-annotation",
      objectId: "car-1",
      annotationId: "car-1-annotation",
    });
    expect(host.snapshot().annotationId).toBeNull();
    expect(host.snapshot().objects[0]?.annotations).toEqual([]);
    dispatch(host, { type: "delete-object", objectId: "car-1" });
    const state = host.snapshot();
    expect(state.objectId).toBeNull();
    expect(state.labels[0]?.objectCount).toBe(1);
    expect(
      dispatch(host, { type: "delete-object", objectId: "car-1" }),
    ).toEqual(state);
    dispatch(host, { type: "delete-label-objects", labelId: 1 });
    expect(host.snapshot().labels[0]?.objectCount).toBe(0);
    expect(host.snapshot().objects.map((object) => object.labelKey)).toEqual([
      2,
    ]);
  });

  it("校验逐帧定位非法对象，不改变已保存数据", () => {
    const host = createRoadMockHost("task", "item", false);
    host.switchFrame("frame-2");
    dispatch(host, { type: "select-object", objectId: "car-3" });
    dispatch(host, {
      type: "update-values",
      objectId: "car-3",
      values: { note: "", speed: -1 },
    });
    host.switchFrame("frame-1");
    const result = host.validate();
    expect(result.errors.map((error) => error.field)).toEqual([
      "note",
      "speed",
    ]);
    expect(result.snapshot).toMatchObject({
      context: { frameId: "frame-2" },
      labelId: 1,
      objectId: "car-3",
      dirty: true,
    });
    host.reload();
    expect(host.validate().errors).toEqual([]);
  });
});
