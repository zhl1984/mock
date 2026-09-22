import { describe, expect, it } from "vitest";
import { createEmptyProjectDraft, toCreateProjectParams } from "./utils";

/** 创建有效业务草稿，测试数据只在测试文件使用。 */
function validDraft() {
  const draft = createEmptyProjectDraft();
  draft.basic = {
    projectName: "测试项目",
    projectDesc: "",
    ownerUserId: 9,
    deadline: "2099-01-01",
  };
  draft.scene = { annotationTypeId: 1, sceneId: 2 };
  draft.members = { annotatorUserIds: [3], qualityUserIds: { "1": [4] } };
  Object.assign(draft.dataSource, {
    datasetId: 5,
    dataType: "IMAGE",
    batchSize: 10,
  });
  return draft;
}

describe("项目创建参数", () => {
  it("不同会话的数组和嵌套配置不共享", () => {
    const first = createEmptyProjectDraft();
    first.members.annotatorUserIds.push(5);
    first.dataSource.iterationConfig.maxRounds = 3;
    expect(createEmptyProjectDraft().members.annotatorUserIds).toEqual([]);
    expect(
      createEmptyProjectDraft().dataSource.iterationConfig.maxRounds,
    ).toBeUndefined();
  });

  it("关闭迭代允许未填写配置，输出保留现有协议且隔离草稿", () => {
    const draft = validDraft();
    const result = toCreateProjectParams(draft);
    expect(result).toMatchObject({
      ownerUserId: 9,
      sceneId: 2,
      datasetId: 5,
      iterationEnabled: false,
    });
    expect(result.iterationConfig.targetAccuracy).toBeUndefined();
    result.qualityUserIds["1"].push(10);
    expect(draft.members.qualityUserIds["1"]).toEqual([4]);
  });

  it("拒绝缺少负责人、层级人员或非法批次的草稿", () => {
    const draft = validDraft();
    draft.basic.ownerUserId = undefined;
    expect(() => toCreateProjectParams(draft)).toThrow();
    draft.basic.ownerUserId = 9;
    draft.members.qualityUserIds["1"] = [];
    expect(() => toCreateProjectParams(draft)).toThrow();
    draft.members.qualityUserIds["1"] = [4];
    draft.dataSource.batchSize = 1.5;
    expect(() => toCreateProjectParams(draft)).toThrow();
  });

  it("开启迭代准确度仅接受1至99整数，关闭不擅自清空配置", () => {
    const draft = validDraft();
    draft.dataSource.iterationEnabled = true;
    draft.dataSource.iterationConfig = { targetAccuracy: 99, maxRounds: 1 };
    expect(toCreateProjectParams(draft).iterationConfig.targetAccuracy).toBe(
      99,
    );
    draft.dataSource.iterationConfig.targetAccuracy = 100;
    expect(() => toCreateProjectParams(draft)).toThrow();
    draft.dataSource.iterationConfig = { targetAccuracy: 90, maxRounds: 0 };
    expect(() => toCreateProjectParams(draft)).toThrow();
    draft.dataSource.iterationEnabled = false;
    expect(toCreateProjectParams(draft).iterationConfig).toEqual({
      targetAccuracy: 90,
      maxRounds: 0,
    });
  });
});
