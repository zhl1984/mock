import { beforeEach, describe, expect, it, vi } from "vitest";

/** 检索、连接测试与推理入口禁止任何远端请求。 */
describe("纯本地语义服务", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        throw new Error("Network forbidden");
      }),
    );
  });
  it("不启用远端模式，连接测试返回明确的演示身份", async () => {
    const service = await import("./remote");
    expect(service.liveSearchEnabled).toBe(false);
    expect(await service.testVectorConnection("mock://vector")).toMatchObject({
      ok: true,
      model: expect.stringContaining("mock"),
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("推荐词和场景模板可直接使用", async () => {
    const service = await import("./remote");
    const query = {
      sceneId: 1,
      datasetIds: [],
      text: "路口",
      threshold: 0.6,
      suppress: false,
      candidate: "all" as const,
    };
    expect(
      (await service.getRecommendations("1", query, "道路")).phrases.length,
    ).toBeGreaterThan(0);
    const { getMultimodalPromptTemplate } = await import("./scene-prompts");
    expect((await getMultimodalPromptTemplate()).prompt.length).toBeGreaterThan(
      0,
    );
  });
});
