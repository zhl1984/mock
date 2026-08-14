import { describe, expect, it } from "vitest";
import type { Rule } from "@/api/rule";
import { formatRuleSummary } from "./rule-summary";

const translate = (key: string) =>
  ({
    "ruleCenter.modal.conditionPanel.operators.EQUALS": "等于",
    "ruleCenter.modal.conditionPanel.operators.IN": "属于",
    "ruleCenter.modal.conditionPanel.boolean.true": "是",
    "ruleCenter.modal.conditionPanel.boolean.false": "否",
    "ruleCenter.conditionSummary.logic.AND": "且",
    "ruleCenter.conditionSummary.logic.OR": "或",
  })[key] ?? key;

describe("rule summary formatter", () => {
  it("formats while and then groups with label name and localized connectors", () => {
    const rule: Rule = {
      id: 1,
      name: "测试规则",
      type: "while",
      description: "测试",
      labelId: 1,
      while: {
        logic: "AND",
        conditions: [
          { labelAttributeId: 1001, operator: "EQUALS", value: true },
          { labelAttributeId: 1002, operator: "IN", value: ["A", "B"] },
        ],
      },
      then: {
        logic: "OR",
        conditions: [
          { labelAttributeId: 1003, operator: "EQUALS", value: "C" },
        ],
      },
    };

    expect(
      formatRuleSummary(
        rule,
        "肺结节",
        new Map([
          [1001, "是否实性"],
          [1002, "分级"],
          [1003, "结论"],
        ]),
        translate,
      ),
    ).toBe("肺结节 是否实性 等于 是 且 分级 属于 A、B → 结论 等于 C");
  });

  it("formats then-only rules without an arrow", () => {
    const rule: Rule = {
      id: 2,
      name: "通用规则",
      type: "then",
      description: "测试",
      labelId: 1,
      then: {
        logic: "AND",
        conditions: [
          { labelAttributeId: 1001, operator: "EQUALS", value: false },
        ],
      },
    };

    expect(
      formatRuleSummary(
        rule,
        "肺结节",
        new Map([[1001, "是否实性"]]),
        translate,
      ),
    ).toBe("肺结节 是否实性 等于 否");
  });
});
