import {
  useMockFileStorage,
  failMockFileWrites,
  readTestMockRecord,
} from "@/test/mock-file-storage";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUploadTaskMockStore } from "./upload-task-mock";

useMockFileStorage();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  setActivePinia(createPinia());
});

describe("上传任务 mock 持久化", () => {
  it("取消和删除在重建 Store 后恢复", async () => {
    const store = useUploadTaskMockStore();
    await store.loadTasks();
    await store.cancelTask("mock-task-uploading");
    await store.deleteTask("mock-task-completed");
    setActivePinia(createPinia());
    const restored = useUploadTaskMockStore();
    await restored.loadTasks();
    expect(
      restored.tasks.find((task) => task.key === "mock-task-uploading")?.status,
    ).toBe("cancelled");
    expect(
      restored.tasks.some((task) => task.key === "mock-task-completed"),
    ).toBe(false);
  });

  it("删除全部记录后重开保持空列表", async () => {
    const store = useUploadTaskMockStore();
    await store.loadTasks();
    for (const task of [...store.tasks]) await store.deleteTask(task.key);
    sessionStorage.clear();
    setActivePinia(createPinia());
    const restored = useUploadTaskMockStore();
    await restored.loadTasks();
    expect(restored.tasks).toEqual([]);
    expect(await readTestMockRecord("upload-task-mock")).toEqual([]);
  });

  it("写入失败不改变当前状态", async () => {
    const store = useUploadTaskMockStore();
    await store.loadTasks();
    failMockFileWrites();
    await expect(store.cancelTask("mock-task-uploading")).rejects.toThrow();
    expect(
      store.tasks.find((task) => task.key === "mock-task-uploading")?.status,
    ).toBe("uploading");
    await expect(store.deleteTask("mock-task-completed")).rejects.toThrow();
    expect(store.tasks.some((task) => task.key === "mock-task-completed")).toBe(
      true,
    );
  });
});
