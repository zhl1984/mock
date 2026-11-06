import { describe, expect, it } from "vitest";
import { normalizeInheritance, summarizeInheritance } from "./inheritance";
import type { AnnotationSource, InheritanceInput } from "./types";
const empty: InheritanceInput = {
  enabled: true,
  templateId: "",
  projectIds: [],
  choices: {},
};
/** 仅构造结果身份和兼容状态，测试不代表真实服务已提供来源。 */
function source(
  id: string,
  sampleId: string,
  templateId = "T1",
): AnnotationSource {
  return {
    id,
    sampleId,
    templateId,
    projectId: `P-${id}`,
    projectName: id,
    status: "passed",
    compatible: true,
    labels: [],
  };
}
describe("候选标注继承决策", () => {
  it("唯一模版及来源自动带入，其他图片只汇总待标注数量", () => {
    const sources = [source("a", "one")];
    const selected = normalizeInheritance(["one", "two"], sources, empty);
    expect(selected).toMatchObject({ templateId: "T1", projectIds: ["P-a"] });
    expect(
      summarizeInheritance(["one", "two"], sources, selected),
    ).toMatchObject({ ready: 1, empty: 1, conflicts: 0 });
  });
  it("多模版不任意采用，明确选择模版后自动关联对应来源", () => {
    const sources = [source("a", "one"), source("b", "two", "T2")];
    expect(
      normalizeInheritance(["one", "two"], sources, empty).templateId,
    ).toBe("");
    expect(
      normalizeInheritance(["one", "two"], sources, {
        ...empty,
        templateId: "T2",
      }),
    ).toMatchObject({ templateId: "T2", projectIds: ["P-b"] });
  });
  it("同图冲突不算已可继承，选择失效后清除旧答案", () => {
    const sources = [source("a", "one"), source("b", "one")];
    const selected = normalizeInheritance(["one"], sources, empty);
    expect(summarizeInheritance(["one"], sources, selected)).toMatchObject({
      ready: 0,
      empty: 0,
      conflicts: 1,
    });
    expect(
      summarizeInheritance(["one"], sources, {
        ...selected,
        choices: { one: "b" },
      }),
    ).toMatchObject({ ready: 1, conflicts: 0 });
    expect(
      normalizeInheritance(["one"], [sources[0]!], {
        ...selected,
        choices: { one: "b" },
      }).choices,
    ).toEqual({});
  });
  it("未审核、不兼容或不属于本次图片的来源不参与自动选择", () => {
    const sources = [
      { ...source("a", "one"), compatible: false },
      { ...source("b", "one"), status: "pending" as const },
      source("c", "outside"),
    ];
    expect(normalizeInheritance(["one"], sources, empty)).toMatchObject({
      enabled: false,
      templateId: "",
      projectIds: [],
      choices: {},
    });
  });
});
