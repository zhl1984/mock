import { expect, it } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import { runSearch } from "./index";
import {
  startRerank,
  getRerankTask,
  pauseRerank,
  resumeRerank,
  updateRerankThreshold,
} from "./rerank";
useMockFileStorage();
/** 重排保留任务隔离、暂停继续、阈值修改和逐批进度。 */
it("本地重排任务闭环且禁止跨账号访问", async () => {
  const snapshot = await runSearch("1", {
    sceneId: 1,
    datasetIds: [910001, 910002],
    text: "道路",
    threshold: 0.3,
    suppress: false,
    candidate: "all",
  });
  const ids = snapshot.hits.slice(0, 20).map((hit) => hit.sampleId);
  const task = await startRerank("1", snapshot.id, ids, 0.6);
  expect((await pauseRerank("1", task.id)).status).toBe("paused");
  expect((await getRerankTask("1", task.id)).completed).toBe(0);
  await resumeRerank("1", task.id);
  await getRerankTask("1", task.id);
  const done = await getRerankTask("1", task.id);
  expect(done.status).toBe("done");
  expect(done.results).toHaveLength(ids.length);
  expect((await updateRerankThreshold("1", task.id, 0.8)).threshold).toBe(0.8);
  await expect(getRerankTask("2", task.id)).rejects.toThrow();
  await expect(updateRerankThreshold("1", task.id, 2)).rejects.toThrow();
});
