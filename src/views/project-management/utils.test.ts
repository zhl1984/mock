import { describe, expect, it } from "vitest";
import { fromProjectDetail, toCreateProjectParams } from "./utils";
import type { ProjectDetail } from "@/api/project";

describe("project form conversion", () => {
  it("splits project detail into four step forms with safe defaults", () => {
    const draft = fromProjectDetail({
      projectName: "项目1",
      projectDesc: "描述",
      ownerUserId: 2,
      deadline: "2026-08-23",
      annotationTypeId: 1,
      sceneId: 3,
      datasetId: 1,
      dataType: "KITTI",
      batchSize: 2,
      iterationEnabled: true,
      iterationConfig: undefined,
    } as ProjectDetail);

    expect(draft.basic).toEqual({
      projectName: "项目1",
      projectDesc: "描述",
      ownerUserId: 2,
      deadline: "2026-08-23",
    });
    expect(draft.members).toEqual({ annotatorUserIds: [], qualityUserIds: {} });
    expect(draft.dataSource.iterationConfig).toEqual({
      targetAccuracy: 90,
      maxRounds: 0,
    });
  });

  it("merges four step forms into create params", () => {
    const params = toCreateProjectParams({
      basic: {
        projectName: "项目1",
        projectDesc: "描述",
        ownerUserId: 2,
        deadline: "2026-08-23",
      },
      scene: { annotationTypeId: 1, sceneId: 3 },
      members: { annotatorUserIds: [3], qualityUserIds: { "1": [4] } },
      dataSource: {
        datasetId: 1,
        dataType: "KITTI",
        batchSize: 2,
        iterationEnabled: true,
        iterationConfig: { targetAccuracy: 90, maxRounds: 4 },
      },
    });

    expect(params).toEqual({
      projectName: "项目1",
      projectDesc: "描述",
      ownerUserId: 2,
      deadline: "2026-08-23",
      annotationTypeId: 1,
      sceneId: 3,
      datasetId: 1,
      dataType: "KITTI",
      batchSize: 2,
      annotatorUserIds: [3],
      qualityUserIds: { "1": [4] },
      iterationEnabled: true,
      iterationConfig: { targetAccuracy: 90, maxRounds: 4 },
    });
  });

  it("narrows a validated draft without changing submitted values", () => {
    const draft = fromProjectDetail({
      projectName: "项目1",
      projectDesc: "",
      ownerUserId: 2,
      deadline: "2026-08-23",
      annotationTypeId: 1,
      sceneId: 3,
      datasetId: 1,
      dataType: "KITTI",
      batchSize: 2,
      iterationEnabled: false,
      iterationConfig: { targetAccuracy: 90, maxRounds: 0 },
    } as ProjectDetail);
    expect(toCreateProjectParams(draft)).toMatchObject({
      ownerUserId: 2,
      sceneId: 3,
      datasetId: 1,
    });
  });
});
