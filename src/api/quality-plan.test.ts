import { describe, expect, it } from "vitest";
import {
  createQualityPlanApi,
  deleteQualityPlanApi,
  getQualityPlanDetailApi,
  getQualityPlanListApi,
  updateQualityPlanApi,
  type QualityPlanInput,
} from "./quality-plan";

const input: QualityPlanInput = {
  name: "测试分级质检方案",
  description: "样例",
  levels: [
    {
      draftKey: "draft",
      name: "初检",
      levelOrder: 1,
      scope: "sample",
      sampleRate: 80,
      executionMode: "single",
      assignmentMode: "automatic",
    },
  ],
};

describe("质量方案本地 API", () => {
  it("保存有稳定 ID 的层级，并同步列表、详情和删除结果", async () => {
    const plan = await createQualityPlanApi(input);
    expect((await getQualityPlanListApi({ keyword: input.name })).list).toEqual(
      [{ id: plan.id, name: input.name, description: "样例", levelCount: 1 }],
    );
    const updated = await updateQualityPlanApi(plan.id, {
      ...plan,
      levels: [{ ...plan.levels[0]!, scope: "full" }],
    });
    expect(updated.levels[0]).toMatchObject({
      id: plan.levels[0]!.id,
      sampleRate: 100,
    });
    expect(await getQualityPlanDetailApi(plan.id)).toEqual(updated);
    await deleteQualityPlanApi(plan.id);
    await expect(getQualityPlanDetailApi(plan.id)).rejects.toThrow();
  });

  it("拒绝无效抽检比率并保留业务错误码", async () => {
    await expect(
      createQualityPlanApi({
        ...input,
        levels: [{ ...input.levels[0]!, sampleRate: 0 }],
      }),
    ).rejects.toMatchObject({ code: "160025" });
    expect((await getQualityPlanListApi({ keyword: input.name })).total).toBe(
      0,
    );
  });
});
