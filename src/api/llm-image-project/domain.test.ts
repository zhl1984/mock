import { describe, expect, it } from "vitest";
import {
  createProjectExecution,
  decideTask,
  generatePending,
  markSampleReviewed,
  reviseSample,
  updateConfiguration,
} from "./domain";
import {
  previewLlmResult,
  writeJsonPath,
  replaceMappedOutput,
} from "./mapping";

describe("修订与审核一致性回归", () => {
  it("标量属性往返不变，已驳回任务不会被其他任务的自动生成推进", () => {
    const cfg = config(1);
    cfg.mapping.attributesPath = "color";
    const value = {
      objects: [{ label: "car", bbox: [10, 20, 40, 60], color: "红色" }],
      tags: {},
      caption: "",
    };
    const mapped = previewLlmResult(value, cfg.mapping, 100, 100);
    expect(
      replaceMappedOutput(
        value,
        cfg.mapping,
        mapped.objects,
        mapped.tags,
        mapped.caption,
        100,
        100,
      ),
    ).toEqual(value);
    const p = createProjectExecution("P", "项目", 1, config(), 3);
    generatePending(p);
    approve(p);
    decideTask(p, p.tasks[0]!.reviewTaskIds[1]!, "reject", "修正目标框");
    generatePending(p);
    expect(p.tasks[0]!.status).toBe("rework");
  });
});

import { createDefaultLlmConfig } from "./defaults";
import type { LlmImageConfig, LlmInputSample } from "./types";

/** 稳定独立样本用于验证真实拆分，不依赖六条固定任务样例。 */
function config(count = 15): LlmImageConfig {
  const value = createDefaultLlmConfig();
  value.modelId = "design-model";
  value.modelName = "设计模拟服务";
  value.samples = Array.from(
    { length: count },
    (_, i): LlmInputSample => ({
      id: String(i + 1),
      name: String(i + 1),
      imageUrl: "/image.png",
      imageWidth: 100,
      imageHeight: 100,
    }),
  );
  value.levelCount = 2;
  value.trialCount = 10;
  return value;
}
/** 完成当前级全部应审样本，再提交任务级通过。 */
function approve(
  project: ReturnType<typeof createProjectExecution>,
  taskIndex = 0,
) {
  const task = project.tasks[taskIndex]!;
  const reviewId = task.reviewTaskIds[task.reviewLevel - 1]!;
  for (const sample of task.samples)
    markSampleReviewed(project, reviewId, sample.id, "pass");
  decideTask(project, reviewId, "pass");
}
describe("JSON映射", () => {
  it("按自定义路径解析且保留模板外类别与null自评", () => {
    const mapping = {
      ...createDefaultLlmConfig().mapping,
      objectsPath: "prediction.targets",
      tagsPath: "meta",
      captionPath: "description",
    };
    const result = previewLlmResult(
      {
        prediction: {
          targets: [{ label: "unknown", bbox: [10, 20, 40, 60], score: null }],
        },
        meta: { weather: "晴天" },
        description: "可见道路",
      },
      mapping,
      100,
      100,
    );
    expect(result.objects[0]).toMatchObject({
      label: "unknown",
      bbox: [10, 20, 40, 60],
      score: null,
    });
    expect(result.tags).toEqual({ weather: "晴天" });
  });
  it("拒绝缺失目标、非法坐标及不安全路径，合法空数组有效", () => {
    const m = createDefaultLlmConfig().mapping;
    expect(() =>
      previewLlmResult({ tags: {}, caption: "" }, m, 100, 100),
    ).toThrow();
    expect(() =>
      previewLlmResult(
        {
          objects: [{ label: "car", bbox: [80, 0, 20, 50], score: null }],
          tags: {},
          caption: "",
        },
        m,
        100,
        100,
      ),
    ).toThrow();
    expect(
      previewLlmResult({ objects: [], tags: {}, caption: "" }, m, 100, 100)
        .objects,
    ).toEqual([]);
    expect(() => writeJsonPath({}, "__proto__.polluted", "yes")).toThrow();
    expect({}).not.toHaveProperty("polluted");
  });
  it("归一化坐标明确换算，不猜测输入数值尺度", () => {
    const m = {
      ...createDefaultLlmConfig().mapping,
      coordinateSpace: "normalized" as const,
    };
    expect(
      previewLlmResult(
        {
          objects: [{ label: "car", bbox: [0.1, 0.2, 0.4, 0.6], score: 0.7 }],
          tags: {},
          caption: "",
        },
        m,
        200,
        100,
      ).objects[0]!.bbox,
    ).toEqual([20, 20, 80, 60]);
  });
});
describe("原项目任务流程", () => {
  it("试标取唯一前N个，普通任务排除试标，一级全审才放行", () => {
    const c = config();
    c.samples.push(c.samples[0]!);
    const p = createProjectExecution("PJ1", "道路", 1, c, 3);
    expect(p.tasks.map((x) => x.samples.length)).toEqual([10, 3, 2]);
    generatePending(p);
    expect(p.tasks.map((x) => x.status)).toEqual([
      "review",
      "waiting",
      "waiting",
    ]);
    expect(() =>
      decideTask(p, p.tasks[0]!.reviewTaskIds[0]!, "pass"),
    ).toThrow();
    approve(p);
    expect(p.gateOpen).toBe(true);
    expect(p.tasks[0]!.reviewLevel).toBe(2);
    generatePending(p);
    expect(p.tasks[1]!.status).toBe("review");
    expect(p.published).toHaveLength(0);
  });
  it("高级试标驳回暂停未启动任务，已运行结果进入核查而不删除", () => {
    const p = createProjectExecution("PJ1", "道路", 1, config(), 2);
    generatePending(p);
    approve(p);
    // 仅启动一批，用于区分在途内容与尚未启动的任务。
    generatePending(p, p.tasks[1]!.id);
    const result = p.tasks[1]!.samples[0]!.result;
    decideTask(p, p.tasks[0]!.reviewTaskIds[1]!, "reject", "框位置错误");
    expect(p.gateOpen).toBe(false);
    expect(p.tasks[2]!.generation).toBe("paused");
    expect(p.tasks[1]!.requiresInspection).toBe(true);
    expect(p.tasks[1]!.samples[0]!.result).toEqual(result);
  });
  it("最终级通过才发布，人工修改保留模型原始快照", () => {
    const p = createProjectExecution("PJ1", "道路", 1, config(1), 3);
    generatePending(p);
    const task = p.tasks[0]!,
      sample = task.samples[0]!;
    const raw = structuredClone(sample.result!.raw);
    reviseSample(
      p,
      task.reviewTaskIds[0]!,
      sample.id,
      { objects: [], tags: { weather: "雨天" }, caption: "修改后" },
      "质检员",
    );
    approve(p);
    expect(p.published).toHaveLength(0);
    approve(p);
    expect(p.published).toHaveLength(1);
    expect(p.published[0]!.result.raw).toEqual(raw);
    expect(p.published[0]!.result.history).toHaveLength(1);
    expect(() =>
      reviseSample(
        p,
        task.reviewTaskIds[1]!,
        sample.id,
        { objects: [], tags: {}, caption: "" },
        "质检员",
      ),
    ).toThrow();
  });
  it("未勾试标直接运行、数量不足不重复、失败重试保留成功项", () => {
    const c = config(2);
    c.trialEnabled = false;
    const p = createProjectExecution("PJ1", "道路", 1, c, 3);
    expect(p.tasks[0]!.isTrial).toBe(false);
    generatePending(p);
    const original = p.tasks[0]!.samples[0]!.result;
    p.tasks[0]!.samples[1]!.status = "failed";
    p.tasks[0]!.samples[1]!.result = undefined;
    p.tasks[0]!.generation = "failed";
    p.tasks[0]!.status = "waiting";
    generatePending(p);
    expect(p.tasks[0]!.samples[0]!.result).toEqual(original);
    expect(p.tasks[0]!.status).toBe("review");
  });
  it("修改生成配置必建新试标，旧发布版本保留，不混用配置", () => {
    const p = createProjectExecution("PJ1", "道路", 1, config(2), 2);
    generatePending(p);
    approve(p);
    approve(p);
    const published = structuredClone(p.published);
    updateConfiguration(p, { ...p.config, prompt: "新提示词" });
    expect(p.configVersion).toBe(2);
    expect(p.tasks[0]!.isTrial).toBe(true);
    expect(p.gateOpen).toBe(false);
    expect(p.published).toEqual(published);
  });
});
