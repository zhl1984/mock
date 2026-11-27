import { expect, it } from "vitest";
import {
  getProjectListApi,
  getProjectStatisticsApi,
  getProjectSampleStatisticsApi,
  getProjectDetailApi,
  deleteProjectApi,
} from "./project";
import {
  getAnnotationTaskListApi,
  getAnnotationTaskDetailApi,
} from "./annotation-task";
/** 项目分页和统计按原业务字段工作，不能只统计当前页。 */
it("本地项目分页、详情与统计同源", async () => {
  const page = await getProjectListApi({ pageNo: 2, pageSize: 20 });
  expect(page.total).toBeGreaterThan(20);
  expect(page.list.length).toBeGreaterThan(0);
  expect((await getProjectStatisticsApi()).total).toBe(page.total);
  expect((await getProjectSampleStatisticsApi()).total).toBeGreaterThan(0);
  expect(
    (await getProjectDetailApi(page.list[0]!.projectCode)).projectCode,
  ).toBe(page.list[0]!.projectCode);
});
/** 删除项目成功后，关联标注和质检不能再作为有效任务读取。 */
it("删除项目清理关联任务，已删除详情明确失败", async () => {
  const tasks = await getAnnotationTaskListApi({ pageSize: 1 });
  const task = tasks.list[0]!;
  const detail = await getAnnotationTaskDetailApi(task.id);
  expect(await deleteProjectApi(detail.projectCode)).toBe(true);
  expect(
    (await getAnnotationTaskListApi({ projectCode: detail.projectCode })).total,
  ).toBe(0);
  await expect(getAnnotationTaskDetailApi(task.id)).rejects.toThrow();
  await expect(getProjectDetailApi(detail.projectCode)).rejects.toThrow();
});
