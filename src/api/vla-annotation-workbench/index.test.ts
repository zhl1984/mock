import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("DEV", false);
});
afterEach(() => vi.unstubAllEnvs());

describe("VLA 两场景40帧演示数据", () => {
  it("两条各40帧与五片段，初始进度100%和80%，完整保留真实来源", async () => {
    const { loadVlaTask } = await import("./index");
    const task = await loadVlaTask("PJLOCAL9009", "project-task-1");
    expect(task.samples).toHaveLength(2);
    expect(
      task.samples.map((s) => s.segments.filter((v) => v.confirmed).length),
    ).toEqual([5, 4]);
    for (const sample of task.samples) {
      expect(sample.source.annotationSource).toBe(
        "platform_demo_not_official_drivelm",
      );
      expect(sample.media.frames).toHaveLength(40);
      expect(sample.media.frames[0].cameras).toHaveLength(6);
      expect(sample.source.sceneToken).toHaveLength(32);
    }
    expect(task.samples.map((sample) => sample.durationMs)).toEqual([
      19401, 19600,
    ]);
    for (const sample of task.samples) {
      expect(sample.segments).toHaveLength(5);
      expect(
        new Set(sample.media.frames.map((frame) => frame.sampleToken)).size,
      ).toBe(40);
      for (const segment of sample.segments) {
        const frames = sample.media.frames.filter(
          (f) => f.offsetMs >= segment.start && f.offsetMs <= segment.end,
        );
        expect(frames).toHaveLength(8);
        if (segment.confirmed) {
          for (const frame of frames) {
            expect(
              segment.evidence.some(
                (e) => e.time === frame.offsetMs && e.object,
              ),
            ).toBe(true);
            expect(
              sample.objects.some(
                (o) =>
                  segment.objects.includes(o.id) &&
                  o.frames.some((box) => box.time === frame.offsetMs),
              ),
            ).toBe(true);
          }
        }
      }
      const instances = sample.objects.map((o) => o.instanceToken);
      expect(new Set(instances).size).toBe(instances.length);
    }
    const pending = task.samples[1].segments[4];
    expect(pending.objects).toEqual([]);
    expect(pending.evidence).toEqual([]);
    expect(pending.qa).toEqual([]);
    expect(Object.values(pending.values).every((value) => value === "")).toBe(
      true,
    );
    expect(
      task.samples[1].objects
        .flatMap((o) => o.frames)
        .every((box) => box.time < pending.start),
    ).toBe(true);
  });
  it("异步保存隔离样本及任务，已提交锁定，重载模块恢复部署样例", async () => {
    const api = await import("./index");
    const task = await api.loadVlaTask("PJLOCAL9009", "project-task-1");
    const sample = task.samples[1];
    sample.segments[4].values.observation = "会话草稿";
    await api.saveVlaSample("PJLOCAL9009", "project-task-1", sample);
    sample.segments[4].values.observation = "未保存修改";
    expect(
      (await api.loadVlaTask("PJLOCAL9009", "project-task-1")).samples[1]
        .segments[4].values.observation,
    ).toBe("会话草稿");
    expect(
      (await api.loadVlaTask("PJLOCAL9009", "project-task-3")).samples[1]
        .segments[4].values.observation,
    ).toBe("");
    const completed = task.samples[0];
    completed.submitted = true;
    await api.saveVlaSample("PJLOCAL9009", "project-task-1", completed);
    completed.submitted = false;
    await expect(
      api.saveVlaSample("PJLOCAL9009", "project-task-1", completed),
    ).rejects.toThrow();
    vi.resetModules();
    expect(
      (
        await (
          await import("./index")
        ).loadVlaTask("PJLOCAL9009", "project-task-1")
      ).samples[1].segments[4].values.observation,
    ).toBe("");
  });
  it("拒绝未知上下文、损坏数据与无效提交，不写浏览器持久化", async () => {
    const api = await import("./index");
    const storage = vi.spyOn(Storage.prototype, "setItem");
    await expect(
      api.loadVlaTask("unknown", "project-task-1"),
    ).rejects.toThrow();
    await expect(api.loadVlaTask("PJLOCAL9009", "unknown")).rejects.toThrow();
    const task = await api.loadVlaTask("PJLOCAL9009", "project-task-1");
    task.samples[1].submitted = true;
    await expect(
      api.saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[1]),
    ).rejects.toThrow();
    expect(api.isVlaTask({ samples: [] })).toBe(false);
    expect(storage).not.toHaveBeenCalled();
    storage.mockRestore();
  });
});

it("场景证据无对象引用时仍能保存", async () => {
  const api = await import("./index");
  const task = await api.loadVlaTask("PJLOCAL9009", "project-task-1");
  const sample = task.samples[1];
  sample.segments[0].evidence.push({
    id: "scene-evidence",
    camera: 1,
    time: sample.segments[0].start,
  });
  await expect(
    api.saveVlaSample("PJLOCAL9009", "project-task-1", sample),
  ).resolves.toEqual(sample);
});

it("同一任务并发保存不同样本不覆盖，提交与旧草稿竞态不能解除锁定", async () => {
  const api = await import("./index");
  const task = await api.loadVlaTask("PJLOCAL9009", "project-task-1");
  task.samples[1].segments[0].values.observation = "第二条并发保存";
  task.samples[0].segments[0].values.observation = "第一条并发保存";
  await Promise.all([
    api.saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[1]),
    api.saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[0]),
  ]);
  const saved = await api.loadVlaTask("PJLOCAL9009", "project-task-1");
  expect(saved.samples[1].segments[0].values.observation).toBe(
    "第二条并发保存",
  );
  expect(saved.samples[0].segments[0].values.observation).toBe(
    "第一条并发保存",
  );
  const completed = structuredClone(task.samples[0]);
  completed.submitted = true;
  const outcomes = await Promise.allSettled([
    api.saveVlaSample("PJLOCAL9009", "project-task-1", completed),
    api.saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[0]),
  ]);
  expect(outcomes[0].status).toBe("fulfilled");
  expect(outcomes[1].status).toBe("rejected");
  expect(
    (await api.loadVlaTask("PJLOCAL9009", "project-task-1")).samples[0]
      .submitted,
  ).toBe(true);
});
