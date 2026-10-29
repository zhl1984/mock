import { useMockFileStorage } from "@/test/mock-file-storage";
useMockFileStorage();
import { describe, expect, it } from "vitest";
import { getLocalProjectDetail } from "./project-detail-mock";
import { fromProjectDetail, getProjectReviewerCount } from "./utils";
describe("项目详情表单快照", () => {
  it("映射类型、场景、日期、成员、模版及模型服务配置", async () => {
    const detail = (await getLocalProjectDetail("PJ202609230001"))!;
    const draft = fromProjectDetail(detail);
    expect(draft.basic).toMatchObject({
      projectName: "道路2D项目",
      sceneType: "医学影像",
      dateRange: ["2026-09-01", "2026-10-08"],
      projectTypeCategory: "image",
      projectType: "ct-medical-image",
    });
    expect(draft.members).toEqual({
      memberUserIds: [1001, 1002],
      annotatorUserId: 1001,
      reviewerUserIds: [1002],
    });
    expect(draft.labelTemplate.labelTemplateId).toBe("医学影像标签模版");
    expect(draft.iteration).toEqual({
      preAnnotationEnabled: true,
      iterationEnabled: true,
      iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
    });
    draft.iteration.iterationConfig.targetAccuracy = 1;
    expect(detail.iterationConfig?.targetAccuracy).toBe(90);
  });
  it("模版重命名后详情表单仍使用绑定ID回显", async () => {
    const detail = (await getLocalProjectDetail("PJ202609230001"))!;
    detail.labelTemplate = {
      id: "0001",
      name: "具身智能标签模版",
      modelMatch: "yes",
    };
    expect(fromProjectDetail(detail).labelTemplate.labelTemplateId).toBe(
      "0001",
    );
  });
  it("按业务审核层级而非对象顺序映射，保留空节点及全部角色成员", async () => {
    const detail = (await getLocalProjectDetail("PJ202609230002"))!;
    detail.qualityUserIds = { third: [1004], first: [1002, 1005] };
    expect(getProjectReviewerCount(detail)).toBe(3);
    expect(fromProjectDetail(detail).members).toEqual({
      memberUserIds: [1001, 1004, 1002, 1005],
      annotatorUserId: 1001,
      reviewerUserIds: [1002, undefined, 1004],
    });
    expect(fromProjectDetail(detail).basic.projectTypeCategory).toBe(
      "point-cloud",
    );
  });
  it("缺失起始日期不能误用截止日期，缺失配置不增加默认值", async () => {
    const detail = (await getLocalProjectDetail("PJ202609230001"))!;
    delete detail.startDate;
    delete detail.labelTemplate;
    delete detail.qualityPlan;
    detail.iterationConfig = null;
    const draft = fromProjectDetail(detail);
    expect(draft.basic.dateRange).toEqual([null, "2026-10-08"]);
    expect(draft.labelTemplate.labelTemplateId).toBeUndefined();
    expect(draft.qualityPlan.qualityPlanId).toBeUndefined();
    expect(draft.iteration.iterationConfig).toEqual({
      targetAccuracy: undefined,
      maxRounds: undefined,
    });
  });
});
