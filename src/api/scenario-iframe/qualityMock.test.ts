import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QualitySession } from "@/views/scenario-iframe/layouts/common/qualitySession";
import { createQualityMockDataSource } from "./qualityMock";

const session: QualitySession = {
  sessionId: "test-session",
  taskId: "task-a",
  qualityTaskId: "mock-quality-a",
  itemId: "sample-a",
  itemName: "调试样本",
  dataSource: "mock",
  canCreate: true,
  target: {
    scope: "OBJECT",
    objectId: "runtime-a",
    objectName: "汽车",
    annotationIds: ["runtime-a"],
  },
  location: {
    itemId: "sample-a",
    frameId: "frame-a",
    runtimeObjectId: "runtime-a",
  },
};

describe("质检 Mock 的新增与历史共享", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  // 独立 Mock 保存也须覆盖 HTTP 环境，避免只修宿主通信后在写记录时再次报错。
  it.each([undefined, {}])(
    "缺少原生 UUID 时仍能生成记录并回读：%s",
    async (crypto) => {
      vi.stubGlobal("crypto", crypto);
      const api = createQualityMockDataSource();
      const saved = await api.save(session, {
        content: "意见",
        severity: "MUST_FIX",
      });
      expect(saved.qcId).toMatch(/^mock-qc-.+/);
      expect((await api.list(session, 1, 10)).records).toEqual([saved]);
    },
  );

  it("独立数据源实例回读同一目标快照，不要求伪造 backId", async () => {
    const writer = createQualityMockDataSource();
    const saved = await writer.save(session, {
      content: " 边界需要调整 ",
      severity: "MUST_FIX",
    });
    const reader = createQualityMockDataSource();
    const page = await reader.list(session, 1, 10);
    expect(saved.qcId).toMatch(/^mock-qc-/);
    expect(page.records[0]).toEqual(saved);
    expect(saved.content).toBe("边界需要调整");
    expect(saved.location?.runtimeObjectId).toBe("runtime-a");
    expect(saved.location?.annotationObjectId).toBeUndefined();
    saved.target = { scope: "SAMPLE", itemId: "other" };
    expect((await reader.list(session, 1, 10)).records[0]?.target.scope).toBe(
      "OBJECT",
    );
  });

  it("同任务跨样本分页且隔离任务与质检任务", async () => {
    const api = createQualityMockDataSource();
    for (let index = 0; index < 12; index += 1) {
      await api.save(
        {
          ...session,
          itemId: `sample-${index}`,
          target: { scope: "SAMPLE", itemId: `sample-${index}` },
          location: undefined,
        },
        { content: `意见${index}`, severity: "SUGGESTION" },
      );
    }
    expect((await api.list(session, 1, 10)).records).toHaveLength(10);
    expect((await api.list(session, 2, 10)).records).toHaveLength(2);
    expect((await api.list(session, 1, 10)).total).toBe(12);
    expect(
      (await api.list({ ...session, qualityTaskId: "other" }, 1, 10)).total,
    ).toBe(0);
    expect((await api.list({ ...session, taskId: "other" }, 1, 10)).total).toBe(
      0,
    );
  });

  it("校验失败、无权限和宿主拒绝均不产生记录", async () => {
    const api = createQualityMockDataSource();
    await expect(
      api.save(session, { content: " ", severity: "MUST_FIX" }),
    ).rejects.toThrow();
    await expect(
      api.save(
        { ...session, canCreate: false },
        { content: "意见", severity: "MUST_FIX" },
      ),
    ).rejects.toThrow();
    const guarded = createQualityMockDataSource({
      beforeSave: async () => {
        throw new Error("对象已失效");
      },
    });
    await expect(
      guarded.save(session, { content: "意见", severity: "MUST_FIX" }),
    ).rejects.toThrow("对象已失效");
    expect((await api.list(session, 1, 10)).total).toBe(0);
  });

  it("显式故障不回退真实请求，不把查询失败伪装为空列表", async () => {
    const api = createQualityMockDataSource({ failure: "save" });
    await expect(
      api.save(session, { content: "意见", severity: "MUST_FIX" }),
    ).rejects.toThrow();
    await expect(
      createQualityMockDataSource({ failure: "list" }).list(session, 1, 10),
    ).rejects.toThrow();
    expect(
      (await createQualityMockDataSource().list(session, 1, 10)).total,
    ).toBe(0);
  });
});
