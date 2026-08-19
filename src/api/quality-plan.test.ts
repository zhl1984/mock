import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QualityPlanInput } from "./quality-plan";

type QualityPlanApi = typeof import("./quality-plan");

let qualityPlanApi: QualityPlanApi;

const createInput = (index: number): QualityPlanInput => ({
  name: `测试质量方案 ${index}`,
  description: `用于测试分页的方案 ${index}`,
  levels: [
    {
      id: `test-level-${index}`,
      name: `初检 ${index}`,
      scope: "full",
      sampleRate: 20,
      executionMode: "single",
      assignmentMode: "automatic",
    },
  ],
});

beforeEach(async () => {
  // 每个测试重新加载模块，隔离模块内存 Mock 的增删改状态。
  vi.resetModules();
  qualityPlanApi = await import("./quality-plan");
});

describe("quality plan dictionary options", () => {
  it("exports component-consumable dictionary options", () => {
    expect(qualityPlanApi.QUALITY_PLAN_SCOPE_OPTIONS).toEqual([
      { value: "full", labelKey: "qualityPlan.scope.full" },
      { value: "sample", labelKey: "qualityPlan.scope.sample" },
    ]);
    expect(qualityPlanApi.QUALITY_EXECUTION_MODE_OPTIONS).toEqual([
      { value: "single", labelKey: "qualityPlan.executionMode.single" },
    ]);
    expect(qualityPlanApi.QUALITY_ASSIGNMENT_MODE_OPTIONS).toEqual([
      { value: "automatic", labelKey: "qualityPlan.assignmentMode.automatic" },
    ]);
  });
});

describe("getQualityPlanListApi", () => {
  it("uses page one and twenty records by default", async () => {
    const result = await qualityPlanApi.getQualityPlanListApi();

    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(20);
    expect(result.list.length).toBeLessThanOrEqual(20);
    expect(result.total).toBeGreaterThanOrEqual(result.list.length);
  });

  it("filters before slicing and preserves the total across pages", async () => {
    for (let index = 1; index <= 22; index += 1) {
      await qualityPlanApi.createQualityPlanApi(createInput(index));
    }

    const firstPage = await qualityPlanApi.getQualityPlanListApi({
      keyword: "测试质量方案",
      page: 1,
      pageSize: 20,
    });
    const secondPage = await qualityPlanApi.getQualityPlanListApi({
      keyword: "测试质量方案",
      page: 2,
      pageSize: 20,
    });

    expect(firstPage.list).toHaveLength(20);
    expect(secondPage.list).toHaveLength(2);
    expect(firstPage.total).toBe(22);
    expect(secondPage.total).toBe(22);
    expect(secondPage.page).toBe(2);
  });

  it("matches a keyword in a nested level name", async () => {
    const result = await qualityPlanApi.getQualityPlanListApi({
      keyword: "复检",
    });

    expect(result.total).toBe(1);
    expect(result.list[0]?.name).toBe("甲状腺 B 超两级质量方案");
  });

  it("rejects invalid pagination values", async () => {
    await expect(
      qualityPlanApi.getQualityPlanListApi({ page: 0 }),
    ).rejects.toThrow("Page must be a positive integer");
    await expect(
      qualityPlanApi.getQualityPlanListApi({ pageSize: 0 }),
    ).rejects.toThrow("Page size must be a positive integer");
  });
});

describe("quality plan CRUD", () => {
  it("returns deep copies from list and detail APIs", async () => {
    const listResult = await qualityPlanApi.getQualityPlanListApi();
    const firstPlan = listResult.list[0];

    expect(firstPlan).toBeDefined();
    firstPlan!.levels[0]!.name = "页面临时修改";

    const detail = await qualityPlanApi.getQualityPlanDetailApi(firstPlan!.id);

    expect(detail.levels[0]?.name).not.toBe("页面临时修改");
  });

  it("normalizes full checks and keeps future dictionary values untouched", async () => {
    const created = await qualityPlanApi.createQualityPlanApi({
      ...createInput(99),
      levels: [
        {
          ...createInput(99).levels[0]!,
          scope: "full",
          sampleRate: undefined,
          executionMode: "future-cross-check",
          assignmentMode: "future-group",
        },
      ],
    });

    expect(created.levels[0]).toMatchObject({
      sampleRate: 100,
      executionMode: "future-cross-check",
      assignmentMode: "future-group",
    });
  });

  it("validates names, level count and sample rate boundaries", async () => {
    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        name: "   ",
      }),
    ).rejects.toThrow("Quality plan name is required");

    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        levels: [],
      }),
    ).rejects.toThrow("at least one level");

    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        levels: [{ ...createInput(1).levels[0]!, name: "   " }],
      }),
    ).rejects.toThrow("Quality plan level name is required");

    for (const sampleRate of [0, 101, 1.5]) {
      await expect(
        qualityPlanApi.createQualityPlanApi({
          ...createInput(1),
          levels: [
            {
              ...createInput(1).levels[0]!,
              scope: "sample",
              sampleRate,
            },
          ],
        }),
      ).rejects.toThrow("between 1 and 100");
    }
  });

  it("creates, updates and deletes a quality plan", async () => {
    const created = await qualityPlanApi.createQualityPlanApi(createInput(1));
    const updated = await qualityPlanApi.updateQualityPlanApi(created.id, {
      ...createInput(2),
      name: "更新后的质量方案",
    });

    expect(updated.id).toBe(created.id);
    expect(updated.name).toBe("更新后的质量方案");

    await qualityPlanApi.deleteQualityPlanApi(created.id);
    await expect(
      qualityPlanApi.getQualityPlanDetailApi(created.id),
    ).rejects.toThrow(`Quality plan not found: ${created.id}`);
  });

  it("rejects CRUD operations for missing records", async () => {
    const missingId = "quality-plan-missing";

    await expect(
      qualityPlanApi.getQualityPlanDetailApi(missingId),
    ).rejects.toThrow(`Quality plan not found: ${missingId}`);
    await expect(
      qualityPlanApi.updateQualityPlanApi(missingId, createInput(1)),
    ).rejects.toThrow(`Quality plan not found: ${missingId}`);
    await expect(
      qualityPlanApi.deleteQualityPlanApi(missingId),
    ).rejects.toThrow(`Quality plan not found: ${missingId}`);
  });
});
