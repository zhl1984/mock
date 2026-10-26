import { describe, expect, it } from "vitest";
import { hasPagePrd } from "./routes";

describe("原有多级页面PRD绑定完整", () => {
  it("恢复项目管理及团队/数据集/商户动态页，不新增业务地址", () => {
    for (const path of [
      "/project-management/PJ202609230001",
      "/project-management/PJ202609230001/tasks",
      "/project-management/PJ202609230001/tasks/T1/annotation",
      "/project-management/PJ202609230001/tasks/T1/review",
      "/project-management/PJ202609230001/tasks/T1/review-records",
      "/project-management/PJ202609230001/salt-records",
      "/project-management/PJ202609230001/salt-visualization",
      "/dataset-management/D1",
      "/member-management/1/edit",
      "/group-management/1/edit",
      "/role-management/1/edit",
      "/merchant-management/1",
      "/merchant-management/1/edit",
    ])
      expect(hasPagePrd(path), path).toBe(true);
    expect(hasPagePrd("/project-management/A/tasks/T1/unknown")).toBe(false);
    expect(hasPagePrd("/member-management/A/unknown")).toBe(false);
  });
});
