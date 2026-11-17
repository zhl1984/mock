import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import {
  loadSearchState,
  runSearch,
  addCandidates,
  generateDataset,
  updateDataset,
  saveSettings,
  resolveAnnotations,
  exportCandidates,
  buildDatasetVectors,
} from "./index";
useMockFileStorage();
afterEach(() => vi.unstubAllEnvs());
const query = {
  sceneId: 1,
  datasetIds: [910001, 910002],
  text: "夜间道路",
  threshold: 0.5,
  suppress: false,
  candidate: "all" as const,
};
describe("语义搜图设计业务", () => {
  it("按范围和门槛固定结果，入池幂等且保留来源", async () => {
    const result = await runSearch("u1", query);
    expect(result.hits.length).toBeGreaterThan(0);
    expect(result.hits.every((hit) => hit.score >= 0.5)).toBe(true);
    await addCandidates(
      "u1",
      result.id,
      result.hits.map((hit) => hit.sampleId),
    );
    await addCandidates(
      "u1",
      result.id,
      result.hits.map((hit) => hit.sampleId),
    );
    const state = await loadSearchState();
    expect(state.candidates.length).toBe(result.hits.length);
    expect(state.candidates[0]?.contexts.length).toBe(1);
    expect(state.histories[0]?.hits).toEqual(result.hits);
  });
  it("生成独立成员、复用向量、保留候选，错误来源不能越界", async () => {
    const result = await runSearch("u1", query);
    const ids = result.hits.slice(0, 2).map((hit) => hit.sampleId);
    await expect(addCandidates("u2", result.id, ids)).rejects.toThrow();
    await addCandidates("u1", result.id, ids);
    const created = await generateDataset({
      sampleIds: ids,
      name: "夜间待标注",
      description: "",
      sceneIds: [1],
      enabled: false,
      templateId: "",
      projectIds: [],
      choices: {},
    });
    expect(created.vectorIds).toEqual(ids);
    expect(created.autoVector).toBe(false);
    const state = await loadSearchState();
    expect(state.candidates.length).toBe(2);
    expect(state.candidates[0]?.generatedIds).toContain(created.id);
    expect(created.inherited).toEqual({});
  });
  it("关闭策略不删除向量，非管理员不可更新服务配置", async () => {
    const before = await loadSearchState();
    await updateDataset(910001, { autoVector: false });
    expect((await loadSearchState()).datasets[0]?.vectorIds).toEqual(
      before.datasets[0]?.vectorIds,
    );
    await expect(saveSettings("R1", before.settings)).rejects.toThrow();
  });
  it("保存模型配置保留当前后端存储连接，不接受旧草稿覆盖", async () => {
    const before = (await loadSearchState()).settings;
    await saveSettings("R0", { ...before, connections: [] });
    expect((await loadSearchState()).settings.connections).toEqual(
      before.connections,
    );
  });
  it("已有运维授权的管理员按检索配置权限保存，不依赖R0角色编码", async () => {
    const settings = { ...(await loadSearchState()).settings, threshold: 0.7 };
    await saveSettings("R1", settings, ["search-settings"]);
    expect((await loadSearchState()).settings.threshold).toBe(0.7);
    vi.stubEnv("DEV", false);
    await expect(
      saveSettings("R1", settings, ["search-settings"]),
    ).rejects.toThrow();
    await expect(saveSettings("R0", settings)).resolves.toBeUndefined();
  });
  it("标注冲突须明确选择，仅继承同模板审核通过结果", () => {
    const input = {
      enabled: true,
      templateId: "0001",
      projectIds: ["search-demo-project-a", "search-demo-project-b"],
      choices: {},
    };
    expect(() => resolveAnnotations(["img-002"], input)).toThrow();
    expect(
      resolveAnnotations(["img-002", "img-030"], {
        ...input,
        choices: { "img-002": "annotation-1-b" },
      }),
    ).toEqual({ "img-002": "annotation-1-b" });
    expect(
      resolveAnnotations(["img-002"], { ...input, templateId: "0008" }),
    ).toEqual({});
  });
  it("文件写入失败不增加候选，模拟向量任务关闭策略后仍能完成", async () => {
    const result = await runSearch("u1", query);
    const original = await loadSearchState();
    failMockFileWrites();
    await expect(
      addCandidates("u1", result.id, [result.hits[0]!.sampleId]),
    ).rejects.toThrow();
    expect((await loadSearchState()).candidates).toEqual(original.candidates);
  });
  it("任务运行中关闭策略保留状态，完成后清单可导出但不带图片", async () => {
    await buildDatasetVectors(910003);
    await updateDataset(910003, { autoVector: false });
    expect(
      (await loadSearchState()).datasets.find((d) => d.id === 910003)
        ?.vectorState,
    ).toBe("running");
    await buildDatasetVectors(910003, true);
    const result = await runSearch("u1", query);
    const ids = result.hits.slice(0, 2).map((h) => h.sampleId);
    await addCandidates("u1", result.id, ids);
    const content = await exportCandidates(ids, "json", {
      enabled: false,
      templateId: "",
      projectIds: [],
      choices: {},
    });
    const output = JSON.parse(content);
    expect(output.samples).toHaveLength(2);
    expect(output.samples[0].annotation).toBeNull();
    expect(content).not.toContain("base64");
  });
  it("候选生成允许未关联场景，仍拒绝无效场景和失效候选", async () => {
    const result = await runSearch("u1", query);
    const ids = result.hits.slice(0, 2).map((hit) => hit.sampleId);
    await addCandidates("u1", result.id, ids);
    const input = {
      sampleIds: ids,
      name: "未关联场景",
      description: "",
      sceneIds: [],
      enabled: false,
      templateId: "",
      projectIds: [],
      choices: {},
    };
    const created = await generateDataset(input);
    expect(created.sceneIds).toEqual([]);
    expect(created.sampleIds).toEqual(ids);
    await expect(
      generateDataset({ ...input, sceneIds: [999999] }),
    ).rejects.toThrow();
    await expect(
      generateDataset({ ...input, sampleIds: ["missing"] }),
    ).rejects.toThrow();
  });
});
