import { expect, it } from "vitest";
import {
  getQualityTaskListApi,
  getQualityTaskDetailApi,
  getQualityTaskSampleStatisticsApi,
  submitQualityTaskStatusApi,
} from "./quality-task";
/** 本地列表、详情与样本统计共用同一会话，覆盖第二页。 */
it("质检任务分页与状态筛选有效，返回独立副本", async () => {
  const list = await getQualityTaskListApi({ page: 2, pageSize: 10 });
  expect(list.total).toBeGreaterThan(10);
  expect(list.list.length).toBeGreaterThan(0);
  const detail = await getQualityTaskDetailApi(list.list[0]!.id);
  const title = detail.displayName;
  detail.displayName = "未保存";
  expect((await getQualityTaskDetailApi(detail.id)).displayName).toBe(title);
  expect((await getQualityTaskSampleStatisticsApi()).total).toBeGreaterThan(0);
});
/** 审核结论驱动当前会话任务状态，不再断言已退役的 HTTP 协议。 */
it("审核通过后详情和列表同步为完成", async () => {
  const list = await getQualityTaskListApi({
    status: "qualityChecking",
    pageSize: 100,
  });
  const task = list.list[0]!;
  await submitQualityTaskStatusApi(task.id, "pass");
  expect((await getQualityTaskDetailApi(task.id)).status).toBe("completed");
  expect(
    (
      await getQualityTaskListApi({ status: "completed", pageSize: 100 })
    ).list.some((row) => row.id === task.id),
  ).toBe(true);
});
