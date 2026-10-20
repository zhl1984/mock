import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useUploadTaskMockStore } from "./upload-task-mock";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  setActivePinia(createPinia());
});

describe("上传任务 mock 持久化", () => {
  it("取消和删除在重建 Store 后恢复", () => {
    const store = useUploadTaskMockStore();
    store.cancelTask("mock-task-uploading");
    store.deleteTask("mock-task-completed");
    setActivePinia(createPinia());
    const restored = useUploadTaskMockStore();
    expect(
      restored.tasks.find((task) => task.key === "mock-task-uploading")?.status,
    ).toBe("cancelled");
    expect(
      restored.tasks.some((task) => task.key === "mock-task-completed"),
    ).toBe(false);
  });

  it("删除全部记录后重开保持空列表", () => {
    const store = useUploadTaskMockStore();
    store.tasks.forEach((task) => store.deleteTask(task.key));
    sessionStorage.clear();
    setActivePinia(createPinia());
    expect(useUploadTaskMockStore().tasks).toEqual([]);
  });

  it("写入失败不改变当前状态", () => {
    const store = useUploadTaskMockStore();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(() => store.cancelTask("mock-task-uploading")).toThrow();
    expect(
      store.tasks.find((task) => task.key === "mock-task-uploading")?.status,
    ).toBe("uploading");
    expect(() => store.deleteTask("mock-task-completed")).toThrow();
    expect(store.tasks.some((task) => task.key === "mock-task-completed")).toBe(
      true,
    );
  });
});
