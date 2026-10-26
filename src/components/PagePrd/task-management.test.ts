import { describe, expect, it } from "vitest";
import { hasPagePrd } from "./routes";

describe("任务管理原地址PRD绑定", () => {
  it("五个既有业务页面均可展示，未知路径不借用其他功能说明", () => {
    for (const path of [
      "/task-management",
      "/task-management/P1/tasks",
      "/task-management/P1/tasks/T1/annotation",
      "/task-management/P1/tasks/T1/review",
      "/task-management/P1/tasks/T1/review-records",
    ])
      expect(hasPagePrd(path), path).toBe(true);
    expect(hasPagePrd("/task-management/P1/tasks/T1/unknown")).toBe(false);
  });
});
