import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QualityPlanInput } from "./quality-plan";

type QualityPlanApi = typeof import("./quality-plan");

let qualityPlanApi: QualityPlanApi;

/** 创建可复用的页面提交模型，测试 API 边界转换而非后端字段。 */
const createInput = (index: number): QualityPlanInput => ({
  name: `测试质量方案 ${index}`,
  description: `用于测试分页的方案 ${index}`,
  levels: [
    {
      draftKey: `test-level-${index}`,
      name: `初检 ${index}`,
      levelOrder: 1,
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
    expect(result.list).toHaveLength(20);
    expect(result.total).toBe(25);
    expect(result.list[0]).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        name: expect.any(String),
        levelCount: expect.any(Number),
      }),
    );
  });

  it("provides a populated second page from the initial mock data", async () => {
    const result = await qualityPlanApi.getQualityPlanListApi({ page: 2 });

    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(20);
    expect(result.total).toBe(25);
    expect(result.list).toHaveLength(5);
    expect(result.list.map((item) => item.levelCount)).toEqual([1, 2, 3, 1, 2]);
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

  it("matches level names and rejects invalid query values", async () => {
    const result = await qualityPlanApi.getQualityPlanListApi({
      keyword: "复检",
    });

    expect(result.total).toBeGreaterThan(1);
    expect(result.list[0]?.name).toBe("甲状腺 B 超质量方案");
    await expect(
      qualityPlanApi.getQualityPlanListApi({ keyword: "a".repeat(101) }),
    ).rejects.toMatchObject({
      code: "100001",
      message: "质量方案关键字长度不能超过 100 个字符",
    });
    await expect(
      qualityPlanApi.getQualityPlanListApi({ page: 0 }),
    ).rejects.toThrow("页码必须为正整数");
  });
});

describe("quality plan DTO mapping and CRUD", () => {
  it("maps detail fields, normalizes full checks and preserves future values", async () => {
    const created = await qualityPlanApi.createQualityPlanApi({
      ...createInput(99),
      description: "   ",
      levels: [
        {
          ...createInput(99).levels[0]!,
          sampleRate: undefined,
          executionMode: "future-cross-check",
          assignmentMode: "future-group",
        },
      ],
    });

    expect(created).toMatchObject({
      id: expect.any(Number),
      description: "",
      levels: [
        {
          id: expect.any(Number),
          draftKey: expect.any(String),
          levelOrder: 1,
          sampleRate: 100,
          executionMode: "future-cross-check",
          assignmentMode: "future-group",
        },
      ],
    });
  });

  it("returns deep copies from detail APIs", async () => {
    const listResult = await qualityPlanApi.getQualityPlanListApi();
    const detail = await qualityPlanApi.getQualityPlanDetailApi(
      listResult.list[0]!.id,
    );

    detail.levels[0]!.name = "页面临时修改";

    const freshDetail = await qualityPlanApi.getQualityPlanDetailApi(detail.id);
    expect(freshDetail.levels[0]?.name).not.toBe("页面临时修改");
  });

  it("validates lengths, uniqueness, level names and integer sample rates", async () => {
    await expect(
      qualityPlanApi.createQualityPlanApi({ ...createInput(1), name: "   " }),
    ).rejects.toThrow("质量方案名称长度需为 1～50 个字符");
    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        description: "a".repeat(201),
      }),
    ).rejects.toThrow("质量方案描述长度不能超过 200 个字符");
    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        levels: [
          createInput(1).levels[0]!,
          { ...createInput(1).levels[0]!, draftKey: "duplicate-level" },
        ],
      }),
    ).rejects.toThrow("层级名称不能重复");
    await expect(
      qualityPlanApi.createQualityPlanApi({
        ...createInput(1),
        levels: [
          {
            ...createInput(1).levels[0]!,
            scope: "sample",
            sampleRate: 1.5,
          },
        ],
      }),
    ).rejects.toThrow("抽样比例需为 1～100 的整数");

    await qualityPlanApi.createQualityPlanApi(createInput(1));
    await expect(
      qualityPlanApi.createQualityPlanApi(createInput(1)),
    ).rejects.toMatchObject({ code: "160022", message: "质量方案名称已存在" });
  });

  it("renumbers levels and logically removes omitted levels on update", async () => {
    const detail = await qualityPlanApi.getQualityPlanDetailApi(1);
    const updated = await qualityPlanApi.updateQualityPlanApi(detail.id, {
      name: detail.name,
      description: detail.description,
      levels: [
        {
          ...detail.levels[1]!,
          levelOrder: 99,
        },
        {
          ...createInput(77).levels[0]!,
          draftKey: "new-level",
          name: "终检",
          levelOrder: 99,
        },
      ],
    });

    expect(updated.levels.map((level) => level.levelOrder)).toEqual([1, 2]);
    expect(updated.levels.map((level) => level.name)).toEqual(["复检", "终检"]);
    expect(updated.levels[1]?.id).toEqual(expect.any(Number));
  });

  it("logically deletes a scheme and returns the backend message for missing data", async () => {
    const created = await qualityPlanApi.createQualityPlanApi(createInput(88));

    await qualityPlanApi.deleteQualityPlanApi(created.id);

    const listResult = await qualityPlanApi.getQualityPlanListApi({
      keyword: created.name,
    });
    expect(listResult.total).toBe(0);
    await expect(
      qualityPlanApi.getQualityPlanDetailApi(created.id),
    ).rejects.toMatchObject({ code: "160023", message: "质量方案不存在" });
  });

  it("uses API messages only for module errors", () => {
    expect(
      qualityPlanApi.getQualityPlanErrorMessage(
        new qualityPlanApi.QualityPlanApiError("169999", "后端原始错误"),
        "页面兜底错误",
      ),
    ).toBe("后端原始错误");
    expect(
      qualityPlanApi.getQualityPlanErrorMessage(
        new Error("普通错误"),
        "页面兜底错误",
      ),
    ).toBe("页面兜底错误");
  });
});
