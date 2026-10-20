import { useMockFileStorage } from "@/test/mock-file-storage";
import { beforeEach, describe, expect, it } from "vitest";
import { getProjectTaskDataStatisticsMock } from "@/api/project-task-statistics";
import {
  applyProjectTaskReviewDecision,
  claimProjectTaskMock,
  getProjectTaskMockRows,
  submitProjectAnnotationTask,
} from "../project-task-mock";
import {
  countProjectTaskStates,
  getProjectDataDistribution,
} from "./statistics";

useMockFileStorage();

beforeEach(() => sessionStorage.clear());

describe("project task statistics", () => {
  it("待开始纳入总数，每个任务只归入一个状态", async () => {
    const rows = await getProjectTaskMockRows("PJ202609220001");
    const counts = countProjectTaskStates(rows);
    expect(counts).toEqual({
      running: 2,
      completed: 2,
      pending: 2,
    });
    expect(Object.values(counts).reduce((sum, value) => sum + value, 0)).toBe(
      rows.length,
    );
  });
  it("领取、驳回及重新提交同步更新统计且不重复计数", async () => {
    const code = "PJ202609220001";
    expect(
      countProjectTaskStates(
        await claimProjectTaskMock(code, "project-task-4"),
      ),
    ).toEqual({
      running: 3,
      completed: 2,
      pending: 1,
    });
    expect(
      countProjectTaskStates(
        await applyProjectTaskReviewDecision(code, "project-task-2", "reject"),
      ),
    ).toEqual({
      running: 4,
      completed: 1,
      pending: 1,
    });
    expect(
      countProjectTaskStates(
        await submitProjectAnnotationTask(code, "project-task-1"),
      ),
    ).toEqual({
      running: 3,
      completed: 2,
      pending: 1,
    });
  });
  it("空任务列表保留三个列表状态的零值", () => {
    expect(countProjectTaskStates([])).toEqual({
      running: 0,
      completed: 0,
      pending: 0,
    });
  });
  it("数据首位为待开始，五项Mock均在100–1000范围且占比总和为100%", () => {
    const distribution = getProjectDataDistribution(
      getProjectTaskDataStatisticsMock(),
    );
    expect(distribution.total).toBe(2140);
    expect(distribution.segments.map((segment) => segment.value)).toEqual([
      240, 760, 320, 180, 640,
    ]);
    for (const segment of distribution.segments) {
      expect(Number.isInteger(segment.value)).toBe(true);
      expect(segment.value).toBeGreaterThanOrEqual(100);
      expect(segment.value).toBeLessThanOrEqual(1000);
    }
    expect(
      distribution.segments.reduce((sum, segment) => sum + segment.percent, 0),
    ).toBeCloseTo(1);
    expect(distribution.segments.map((segment) => segment.key)).toEqual([
      "pending",
      "annotation",
      "review",
      "rework",
      "completed",
    ]);
    expect(distribution.segments[0]?.percent).toBeCloseTo(240 / 2140);
    expect(distribution.segments[1]?.percent).toBeCloseTo(760 / 2140);
  });
  it("待开始非零时参与总量和占比计算", () => {
    const distribution = getProjectDataDistribution({
      ...getProjectTaskDataStatisticsMock(),
      pending: 1000,
    });
    expect(distribution.total).toBe(2900);
    expect(distribution.segments[0]?.percent).toBeCloseTo(1000 / 2900);
  });
  it("零数据保留五项，百分比不出现NaN", () => {
    const distribution = getProjectDataDistribution({
      pending: 0,
      annotation: 0,
      review: 0,
      rework: 0,
      completed: 0,
    });
    expect(distribution.total).toBe(0);
    expect(distribution.segments.map((segment) => segment.percent)).toEqual([
      0, 0, 0, 0, 0,
    ]);
  });
});
