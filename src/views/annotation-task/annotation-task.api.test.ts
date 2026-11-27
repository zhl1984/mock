import { expect, it } from "vitest";
import {
  getAnnotationTaskListApi,
  getAnnotationTaskDetailApi,
  getAnnotationTaskSampleStatisticsApi,
  assignAnnotationTaskApi,
} from "@/api/annotation-task";
/** 页面 API 继续提供完整原始任务模型，使用真实的本地业务模块验证。 */
it("标注任务有跨页数据且统计覆盖全部样本", async () => {
  const first = await getAnnotationTaskListApi({ page: 1, pageSize: 10 });
  const second = await getAnnotationTaskListApi({ page: 2, pageSize: 10 });
  expect(first.total).toBeGreaterThan(10);
  expect(second.list.length).toBeGreaterThan(0);
  expect((await getAnnotationTaskSampleStatisticsApi()).total).toBeGreaterThan(
    first.list.reduce((total, row) => total + row.sampleCount, 0),
  );
  expect(
    (await getAnnotationTaskDetailApi(first.list[0]!.id)).samples.length,
  ).toBeGreaterThan(0);
});
/** 非法成员不能导致任务成为无法回显的无效关联。 */
it("任务指派校验当前会话成员", async () => {
  const list = await getAnnotationTaskListApi({ status: "annotating" });
  await expect(
    assignAnnotationTaskApi(list.list[0]!.id, 999999),
  ).rejects.toThrow();
});
