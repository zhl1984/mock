import { describe, expect, it } from "vitest";
import { createEmptyProjectDraft } from "./utils";

describe("项目创建草稿", () => {
  it("不同会话的数组和嵌套配置不共享", () => {
    const first = createEmptyProjectDraft();
    first.members.annotatorUserIds.push(5);
    first.dataSource.iterationConfig.maxRounds = 3;
    expect(createEmptyProjectDraft().members.annotatorUserIds).toEqual([]);
    expect(
      createEmptyProjectDraft().dataSource.iterationConfig.maxRounds,
    ).toBeUndefined();
  });
});
