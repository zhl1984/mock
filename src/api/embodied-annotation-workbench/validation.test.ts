import { describe, expect, it } from "vitest";
import { embodiedEpisodeMock } from "./seed";
import { validateEpisode } from "./validation";

/** 使用独立有效动作，避免历史种子问题干扰当前规则。 */
function episode() {
  const value = structuredClone(embodiedEpisodeMock);
  value.actions = [value.actions[0]!];
  value.actions[0]!.issues = [];
  return value;
}

describe("迁移后的样本校验", () => {
  it("无模板的旧置信度不再生成复核要求", () => {
    const value = episode();
    const legacyAction = { ...value.actions[0]!, confidence: 1 };
    value.actions = [legacyAction];
    expect(validateEpisode(value)).toEqual([]);
  });

  it("纯动作标注无需目标，但所有已建目标仍需要关键帧", () => {
    const value = episode();
    value.targets = [];
    value.actions[0]!.targetIds = [];
    expect(validateEpisode(value)).toEqual([]);
    value.targets = [structuredClone(embodiedEpisodeMock.targets[0]!)];
    value.targets[0]!.keyframes = [];
    expect(validateEpisode(value)).toContainEqual(
      expect.objectContaining({
        targetId: value.targets[0]!.id,
        field: "keyframes",
        level: "error",
      }),
    );
  });
  it("允许相邻动作间隔一毫秒，超过后可定位动作", () => {
    const value = episode();
    value.actions.push({
      ...structuredClone(value.actions[0]!),
      id: "second",
      startMs: 1151,
      endMs: 2000,
    });
    expect(validateEpisode(value)).toEqual([]);
    value.actions[1]!.startMs = 1152;
    expect(validateEpisode(value)).toContainEqual(
      expect.objectContaining({
        actionId: "second",
        field: "startMs",
        level: "warning",
      }),
    );
  });
  it("排除多模态和事件历史问题，保留可处理问题和导航信息", () => {
    const value = episode();
    value.actions[0]!.issues = [
      {
        id: "depth",
        type: "多模态",
        level: "error",
        message: "旧深度问题",
        resolved: false,
      },
      {
        id: "event-order",
        type: "动作语义",
        level: "warning",
        message: "旧事件顺序",
        field: "events",
        resolved: false,
      },
      {
        id: "issue-07",
        type: "动作语义",
        level: "warning",
        message: "历史事件先后顺序",
        resolved: false,
      },
      {
        id: "boundary",
        type: "时间边界",
        level: "error",
        message: "需确认边界",
        resolved: false,
      },
    ];
    expect(validateEpisode(value)).toEqual([
      expect.objectContaining({
        id: "boundary",
        actionId: value.actions[0]!.id,
      }),
    ]);
  });
});
