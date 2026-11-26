import { describe, expect, it } from "vitest";
import { parseQualitySession } from "./qualitySession";

const sample = {
  sessionId: "s1",
  taskId: "task",
  itemId: "item",
  itemName: "样本",
  qualityTaskId: "mock-q",
  dataSource: "mock",
  canCreate: true,
  target: { scope: "SAMPLE", itemId: "item" },
};
describe("road 质检会话边界", () => {
  it("仅真实只读历史允许空质检 ID", () => {
    const history = {
      ...sample,
      taskId: "610",
      qualityTaskId: "",
      dataSource: "real",
      canCreate: false,
    };
    expect(parseQualitySession(history, true)?.qualityTaskId).toBe("");
    expect(parseQualitySession(history)).toBeNull();
    expect(
      parseQualitySession({ ...history, canCreate: true }, true),
    ).toBeNull();
    expect(
      parseQualitySession({ ...history, dataSource: "mock" }, true),
    ).toBeNull();
  });
  it("接受样本及无正式后端主键的对象，不把非法对象降级样本", () => {
    expect(parseQualitySession(sample)?.target?.scope).toBe("SAMPLE");
    expect(
      parseQualitySession({
        ...sample,
        target: {
          scope: "OBJECT",
          objectId: "uuid",
          objectName: "汽车",
          annotationIds: ["uuid"],
        },
      })?.target?.scope,
    ).toBe("OBJECT");
    expect(
      parseQualitySession({ ...sample, target: { scope: "OBJECT" } }),
    ).toBeNull();
  });
  it("拒绝伪权限、错误来源、跨样本目标和非法定位数据", () => {
    expect(parseQualitySession({ ...sample, canCreate: "false" })).toBeNull();
    expect(
      parseQualitySession({ ...sample, dataSource: "unknown" }),
    ).toBeNull();
    expect(
      parseQualitySession({ ...sample, dataSource: "real" })?.dataSource,
    ).toBe("real");
    expect(
      parseQualitySession({
        ...sample,
        target: { scope: "SAMPLE", itemId: "else" },
      }),
    ).toBeNull();
    expect(
      parseQualitySession({ ...sample, location: { itemId: "else" } }),
    ).toBeNull();
  });
  it("历史允许空目标并复制冻结快照", () => {
    expect(
      parseQualitySession({ ...sample, target: null, canCreate: false })
        ?.target,
    ).toBeNull();
    const value = parseQualitySession(sample);
    sample.target.itemId = "changed";
    expect(value?.target).toEqual({ scope: "SAMPLE", itemId: "item" });
    sample.target.itemId = "item";
  });
});
