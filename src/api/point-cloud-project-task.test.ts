import { describe, expect, it } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import {
  createPointCloudTaskDetail,
  POINT_CLOUD_PROJECT_CODE,
} from "./point-cloud-project-task";
import { getProjectTaskDataStatisticsMock } from "./project-task-statistics";
import {
  getProjectTaskMockRows,
  getProjectTaskMockDetailName,
  reassignProjectTaskMock,
} from "@/views/task-management/project-task-mock";

useMockFileStorage();
const key = `project-task-mocks:${POINT_CLOUD_PROJECT_CODE}`;

describe("城市点云项目任务", () => {
  it("列表、详情、样本和统计属于点云项目，医学影像任务保持原样", async () => {
    const rows = await getProjectTaskMockRows(POINT_CLOUD_PROJECT_CODE);
    expect(rows).toHaveLength(6);
    expect(rows.every((row) => row.taskName.includes("点云"))).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(6);
    for (const row of rows) {
      const detail = createPointCloudTaskDetail(row);
      expect(detail.projectCode).toBe(POINT_CLOUD_PROJECT_CODE);
      expect(detail.displayName).toBe(row.taskName);
      expect(detail.sampleCount).toBe(row.sampleTotal);
      expect(detail.samples).toHaveLength(row.sampleTotal);
      expect(
        detail.samples.filter((sample) => sample.status === "completed"),
      ).toHaveLength(row.processedSamples);
      expect(detail.samples[0]?.id).toBe(`${row.id}-sample-1`);
      expect(detail.samples[0]?.name).toContain("点云");
      expect(detail.designerCode).toBe("3D_DY");
    }
    const medical = await getProjectTaskMockRows("PJ202609230001");
    expect(medical[0]?.taskName).toBe("城市道路2D标注任务");
    expect(
      rows.some((row) => medical.some((other) => row.id === other.id)),
    ).toBe(false);
    const stats = getProjectTaskDataStatisticsMock(POINT_CLOUD_PROJECT_CODE);
    expect(Object.values(stats).reduce((sum, count) => sum + count, 0)).toBe(
      860,
    );
  });

  it("指派结果刷新后保留且不影响医学影像项目，未知任务或类型错误不回填", async () => {
    await reassignProjectTaskMock(
      POINT_CLOUD_PROJECT_CODE,
      "point-cloud-task-3",
      "周衡",
    );
    const rows = await getProjectTaskMockRows(POINT_CLOUD_PROJECT_CODE);
    expect(createPointCloudTaskDetail(rows[2]!).assigneeName).toBe("周衡");
    expect(await readTestMockRecord(key)).toEqual(rows);
    expect(
      (await getProjectTaskMockRows("PJ202609230001"))[2]?.assigneeName,
    ).not.toBe("周衡");
    await expect(
      getProjectTaskMockDetailName(
        POINT_CLOUD_PROJECT_CODE,
        "missing",
        "annotation",
      ),
    ).rejects.toThrow();
    await expect(
      getProjectTaskMockDetailName(
        POINT_CLOUD_PROJECT_CODE,
        "point-cloud-task-2",
        "annotation",
      ),
    ).rejects.toThrow();
  });

  it("迁移旧点云文件的影像默认任务，保留顺序、进度、指派和有效空集合", async () => {
    const legacy = (await getProjectTaskMockRows("PJ202609230001")).reverse();
    legacy[0]!.assigneeName = "周衡";
    await writeTestMockRecord(key, legacy);
    const migrated = await getProjectTaskMockRows(POINT_CLOUD_PROJECT_CODE);
    expect(migrated[0]?.id).toBe("point-cloud-task-6");
    expect(migrated[0]?.taskName).toBe("行人点云审核任务");
    expect(migrated[0]?.assigneeName).toBe("周衡");
    expect(migrated.map((row) => row.processedSamples)).toEqual(
      legacy.map((row) => row.processedSamples),
    );
    expect(await readTestMockRecord(key)).toEqual(migrated);
    await writeTestMockRecord(key, []);
    expect(await getProjectTaskMockRows(POINT_CLOUD_PROJECT_CODE)).toEqual([]);
  });

  it("迁移写入失败时保留原文件并报错", async () => {
    const legacy = await getProjectTaskMockRows("PJ202609230001");
    await writeTestMockRecord(key, legacy);
    failMockFileWrites();
    await expect(
      getProjectTaskMockRows(POINT_CLOUD_PROJECT_CODE),
    ).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual(legacy);
  });
});
