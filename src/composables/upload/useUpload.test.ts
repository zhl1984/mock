import { afterEach, expect, it, vi } from "vitest";
import { useUpload } from "./useUpload";
afterEach(() => vi.useRealTimers());
/** 模拟上传保留用户可见状态，不需要端点或浏览器持久化。 */
it("模拟进度可暂停、继续和取消", async () => {
  vi.useFakeTimers();
  const upload = useUpload();
  const id = upload.addFile(
    new File(["sample"], "sample.txt", { type: "text/plain" }),
  );
  expect(upload.unfinishedCount.value).toBeGreaterThan(0);
  await vi.advanceTimersByTimeAsync(300);
  upload.pauseResume(id);
  const percent = upload.tasks.value.find((task) => task.id === id)!.percent;
  await vi.advanceTimersByTimeAsync(1000);
  expect(upload.tasks.value.find((task) => task.id === id)!.percent).toBe(
    percent,
  );
  upload.pauseResume(id);
  await vi.advanceTimersByTimeAsync(2500);
  expect(upload.tasks.value.find((task) => task.id === id)!.status).toBe(
    "completed",
  );
  upload.cancel(id);
  expect(upload.tasks.value.some((task) => task.id === id)).toBe(false);
});
