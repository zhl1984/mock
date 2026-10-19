import { parseAnnotationConfig } from "../annotationConfig";
import type { ClipAnnotation, FrameTable, TaskSnapshot } from "./model";
import { createClip } from "./clips";

export const config = parseAnnotationConfig({
  actionNames: ["pick"],
  targetClasses: ["cup"],
});
// 独立测试时间表用于规则校验，不充当真实媒体解码的验收证据。
export const table: FrameTable = {
  timescale: 1000,
  frames: Array.from({ length: 40 }, (_, i) => ({
    ptsTicks: i * 50,
    durationTicks: 50,
  })),
};

/** 提供可确认的多目标草稿，测试按需改变单一业务条件。 */
export function completeDraft(id = "clip-a"): ClipAnnotation {
  return {
    ...createClip(10, 30, table, id),
    keyframe: { index: 15, ptsTicks: 750 },
    actionValue: "pick",
    reasoning: "pick the cup",
    targetMode: "objects",
    targets: [1, 2, 3].map((i) => ({
      id: `${id}-target-${i}`,
      name: `cup ${i}`,
      classValue: "cup",
      bbox: [0.1, 0.2, 0.1, 0.1],
    })),
  };
}

/** 两 Episode 共享任务配置，明确不包含任何演示任务。 */
export function snapshot(): TaskSnapshot {
  return {
    task: {
      id: "task-a",
      name: "Task A",
      description: "Local task",
      config: structuredClone(config),
      configRevision: 0,
      episodeIds: ["episode-a", "episode-b"],
      revision: 0,
    },
    episodes: ["episode-a", "episode-b"].map((id) => ({
      id,
      taskId: "task-a",
      name: id,
      media: {
        fileName: "test.mp4",
        size: 100,
        lastModified: 0,
        fingerprintAlgorithm: "chunked-sha256-v1",
        fingerprint: "a".repeat(64),
        width: 640,
        height: 480,
        codec: "avc1.64001f",
        frameTable: structuredClone(table),
      },
      clips: [],
    })),
  };
}
