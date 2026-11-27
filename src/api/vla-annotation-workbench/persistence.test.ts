import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  useMockFileStorage,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import seed from "@/mock/fixtures/vla-annotation-PJLOCAL9009-project-task-1-8332b849.json";
import { loadVlaTask, saveVlaSample } from "./index";

useMockFileStorage();
beforeEach(async () => {
  vi.stubEnv("DEV", true);
  await writeTestMockRecord("vla-annotation:PJLOCAL9009:project-task-1", seed);
});
afterEach(() => vi.unstubAllEnvs());

it("文件服务串行比较写入，两个页面的不同样本结果都保留", async () => {
  const [left, right] = await Promise.all([
    loadVlaTask("PJLOCAL9009", "project-task-1"),
    loadVlaTask("PJLOCAL9009", "project-task-1"),
  ]);
  left.samples[1].segments[0].values.observation = "页面A第二条";
  right.samples[0].segments[0].values.observation = "页面B第一条";
  await Promise.all([
    saveVlaSample("PJLOCAL9009", "project-task-1", left.samples[1]),
    saveVlaSample("PJLOCAL9009", "project-task-1", right.samples[0]),
  ]);
  const result = await loadVlaTask("PJLOCAL9009", "project-task-1");
  expect(result.samples[1].segments[0].values.observation).toBe("页面A第二条");
  expect(result.samples[0].segments[0].values.observation).toBe("页面B第一条");
});

it("文件保存与提交并发时不会把已提交样本恢复为草稿", async () => {
  const task = await loadVlaTask("PJLOCAL9009", "project-task-1");
  const committed = structuredClone(task.samples[0]);
  committed.submitted = true;
  const results = await Promise.allSettled([
    saveVlaSample("PJLOCAL9009", "project-task-1", committed),
    saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[0]),
  ]);
  expect(results[0].status).toBe("fulfilled");
  // 文件IO可能先完成原样草稿，再完成提交；允许此顺序，但最终锁定不可回退。
  expect(results.some((result) => result.status === "fulfilled")).toBe(true);
  expect(
    (await loadVlaTask("PJLOCAL9009", "project-task-1")).samples[0].submitted,
  ).toBe(true);
  await expect(
    saveVlaSample("PJLOCAL9009", "project-task-1", task.samples[0]),
  ).rejects.toThrow("已提交锁定");
});

it("文件拒绝写入后保留旧快照与调用方草稿", async () => {
  const task = await loadVlaTask("PJLOCAL9009", "project-task-1");
  const sample = task.samples[1];
  sample.segments[4].values.observation = "待重试的输入";
  failMockFileWrites();
  await expect(
    saveVlaSample("PJLOCAL9009", "project-task-1", sample),
  ).rejects.toThrow("file storage unavailable");
  expect(sample.segments[4].values.observation).toBe("待重试的输入");
  expect(
    (await loadVlaTask("PJLOCAL9009", "project-task-1")).samples[1].segments[4]
      .values.observation,
  ).toBe("");
});
