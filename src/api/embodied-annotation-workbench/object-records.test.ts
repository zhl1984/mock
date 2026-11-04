import { describe, expect, it } from "vitest";
import { embodiedEpisodeMock } from "./seed";
import { isEpisodeSnapshot } from "./storage-validation";
import type { EpisodeSnapshot } from "./types";
import {
  associateObjectRecord,
  getObjectRecordFrames,
  removeObjectRecord,
} from "./object-records";

/** 两个片段共享身份，使用手工帧值验证单条记录不会误改其他帧。 */
function fixture() {
  const episode = structuredClone(embodiedEpisodeMock);
  const source = episode.targets[0]!;
  source.labelId = "product";
  source.keyframes = [10, 20, 40].map((frame) => ({
    frame,
    timeMs: (frame * 1000) / 30,
    box: { x: 10, y: 15, width: 20, height: 25 },
    visible: true,
  }));
  const destination = {
    ...structuredClone(source),
    id: "existing",
    trackId: "T02",
    name: "已有商品",
    attributes: { note: "原答案" },
    keyframes: [],
  };
  episode.targets.push(destination);
  const action = episode.actions[0]!;
  action.startMs = 0;
  action.endMs = 1000;
  episode.actions[1]!.startMs = 0;
  episode.actions[1]!.endMs = 2000;
  return { episode, source, destination, action };
}

describe("具身绘框单条记录", () => {
  it.each(["different", "missing"])(
    "%s标签不能通过同名或缺失ID关联，原标注保持不变",
    (kind) => {
      const { episode, source, destination, action } = fixture();
      if (kind === "different") destination.labelId = "other-product";
      else {
        delete source.labelId;
        delete destination.labelId;
      }
      destination.category = source.category;
      const before = structuredClone(episode);
      expect(
        associateObjectRecord(
          episode,
          action.id,
          source.id,
          10,
          destination.id,
        ),
      ).toBe("invalid");
      expect(episode).toEqual(before);
    },
  );
  it("单条记录删除状态可序列化恢复，损坏帧排除数据不能进入快照", () => {
    const { episode, source, action } = fixture();
    removeObjectRecord(episode, action.id, source.id, 10);
    const saved: EpisodeSnapshot = JSON.parse(
      JSON.stringify({ episode, savedAt: null }),
    );
    expect(isEpisodeSnapshot(saved)).toBe(true);
    const invalid = {
      ...saved,
      episode: {
        ...saved.episode,
        actions: saved.episode.actions.map((item) => ({
          ...item,
          targetFrameExclusions: { [source.id]: ["bad"] },
        })),
      },
    };
    expect(isEpisodeSnapshot(invalid)).toBe(false);
  });
  it("关联已有身份只转移当前记录，保留框、帧和目标属性，其他片段仍保留原框", () => {
    const { episode, source, destination, action } = fixture();
    const original = structuredClone(source.keyframes[0]!);
    expect(
      associateObjectRecord(episode, action.id, source.id, 10, destination.id),
    ).toBe("associated");
    expect(destination.keyframes).toEqual([{ ...original, associated: true }]);
    expect(destination.attributes).toEqual({ note: "原答案" });
    expect(action.targetIds).toContain(destination.id);
    expect(
      getObjectRecordFrames(action, source).map((frame) => frame.frame),
    ).toEqual([20]);
    expect(
      getObjectRecordFrames(episode.actions[1]!, source).map(
        (frame) => frame.frame,
      ),
    ).toEqual([10, 20, 40]);
  });

  it("同一目标同一帧已有框时拒绝覆盖，快照保持不变", () => {
    const { episode, source, destination, action } = fixture();
    destination.keyframes = [
      {
        ...structuredClone(source.keyframes[0]!),
        box: { x: 1, y: 2, width: 3, height: 4 },
      },
    ];
    const before = structuredClone(episode);
    expect(
      associateObjectRecord(episode, action.id, source.id, 10, destination.id),
    ).toBe("conflict");
    expect(episode).toEqual(before);
  });

  it("删除共享帧只隐藏当前片段记录，不影响其余帧或其他片段引用", () => {
    const { episode, source, action } = fixture();
    expect(removeObjectRecord(episode, action.id, source.id, 10)).toBe(true);
    expect(
      getObjectRecordFrames(action, source).map((frame) => frame.frame),
    ).toEqual([20]);
    expect(source.keyframes.map((frame) => frame.frame)).toEqual([10, 20, 40]);
    expect(removeObjectRecord(episode, action.id, source.id, 20)).toBe(true);
    expect(action.targetIds).not.toContain(source.id);
    expect(episode.actions[1]!.targetIds).toContain(source.id);
  });

  it("单独的绘框删除后清理空身份，失效参数不修改数据", () => {
    const { episode, source, destination, action } = fixture();
    source.keyframes = source.keyframes.slice(0, 1);
    episode.actions.slice(1).forEach((item) => {
      item.targetIds = [];
    });
    const before = structuredClone(episode);
    expect(
      associateObjectRecord(episode, action.id, source.id, 999, destination.id),
    ).toBe("invalid");
    expect(episode).toEqual(before);
    expect(removeObjectRecord(episode, action.id, source.id, 10)).toBe(true);
    expect(episode.targets.some((target) => target.id === source.id)).toBe(
      false,
    );
  });
});
