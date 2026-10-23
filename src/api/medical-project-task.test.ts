import {
  useMockFileStorage,
  writeTestMockRecord,
  readTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { describe, expect, it } from "vitest";
import { MEDICAL_PROJECT_CODE } from "./project-design-seed";
import {
  createMedicalTaskDetail,
  getMedicalProjectTaskRows,
} from "./medical-project-task";
import { getProjectTaskDataStatisticsMock } from "./project-task-statistics";
import {
  claimProjectTaskMock,
  getProjectTaskMockDetailName,
  getProjectTaskMockRows,
} from "@/views/task-management/project-task-mock";

const key = `project-task-mocks:${MEDICAL_PROJECT_CODE}`;

describe("医学影像项目独立任务", () => {
  it("提供六个独立任务与样本编号，详情名称数量及统计与医疗项目一致", async () => {
    const rows = await getProjectTaskMockRows(MEDICAL_PROJECT_CODE);
    expect(rows).toHaveLength(6);
    expect(rows.every((row) => row.id.startsWith("medical-task-"))).toBe(true);
    expect(rows.map((row) => row.status)).toContain("pending");
    const allSampleIds = new Set<string>();
    for (const row of rows) {
      const detail = createMedicalTaskDetail(row);
      expect(detail.projectCode).toBe(MEDICAL_PROJECT_CODE);
      expect(detail.designerCode).toBe("CT_DESIGNER");
      expect(detail.samples).toHaveLength(row.sampleTotal);
      expect(
        detail.samples.filter((sample) => sample.status === "completed"),
      ).toHaveLength(row.processedSamples);
      expect(detail.samples[0]?.id).toBe(`${row.id}-sample-1`);
      expect(
        await getProjectTaskMockDetailName(
          MEDICAL_PROJECT_CODE,
          row.id,
          row.type,
        ),
      ).toBe(row.taskName);
      for (const sample of detail.samples) {
        expect(allSampleIds.has(sample.id)).toBe(false);
        allSampleIds.add(sample.id);
      }
    }
    const statistics = getProjectTaskDataStatisticsMock(MEDICAL_PROJECT_CODE);
    expect(
      Object.values(statistics).reduce((sum, value) => sum + value, 0),
    ).toBe(380);
    expect((await getProjectTaskMockRows("PJ202609230001"))[0]?.taskName).toBe(
      "城市道路2D标注任务",
    );
  });

  it("领取状态保存且不会污染道路项目，未知或类型不匹配的任务报错", async () => {
    const road = await getProjectTaskMockRows("PJ202609230001");
    await claimProjectTaskMock(MEDICAL_PROJECT_CODE, "medical-task-5");
    expect(
      (await getProjectTaskMockRows(MEDICAL_PROJECT_CODE))[4]?.status,
    ).toBe("running");
    expect(await readTestMockRecord(key)).toEqual(
      await getProjectTaskMockRows(MEDICAL_PROJECT_CODE),
    );
    expect(await getProjectTaskMockRows("PJ202609230001")).toEqual(road);
    await expect(
      getProjectTaskMockDetailName(
        MEDICAL_PROJECT_CODE,
        "project-task-1",
        "annotation",
      ),
    ).rejects.toThrow();
    await expect(
      getProjectTaskMockDetailName(
        MEDICAL_PROJECT_CODE,
        "medical-task-2",
        "annotation",
      ),
    ).rejects.toThrow();
  });

  it("尊重已保存空集合、自定义名称和进度，写入失败不提前修改任务", async () => {
    await writeTestMockRecord(key, []);
    expect(await getProjectTaskMockRows(MEDICAL_PROJECT_CODE)).toEqual([]);
    const rows = getMedicalProjectTaskRows();
    rows[4]!.taskName = "自定义医疗任务";
    await writeTestMockRecord(key, rows);
    expect(await getProjectTaskMockRows(MEDICAL_PROJECT_CODE)).toEqual(rows);
    failMockFileWrites();
    await expect(
      claimProjectTaskMock(MEDICAL_PROJECT_CODE, "medical-task-5"),
    ).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual(rows);
  });
});
