import { describe, expect, it } from "vitest";
import {
  copyLabelRuleBinding,
  isLabelRuleBindings,
  validEnabledBindings,
} from "./rule-bindings";
describe("模板规则稳定ID绑定", () => {
  it("结构、启用空项、失效ID及关闭保留值", () => {
    const rows = [{ labelId: "custom-1", enabled: false, ruleIds: [-1, 7] }];
    expect(isLabelRuleBindings(rows)).toBe(true);
    expect(isLabelRuleBindings([{ ...rows[0], ruleIds: [7, 7] }])).toBe(false);
    expect(validEnabledBindings(rows, [])).toBe(true);
    expect(validEnabledBindings([{ ...rows[0]!, enabled: true }], [])).toBe(
      false,
    );
    expect(
      validEnabledBindings([{ ...rows[0]!, enabled: true, ruleIds: [] }], []),
    ).toBe(false);
  });
  it("复制按新标签ID建立独立关联数组", () => {
    const original = [{ labelId: "custom-1", enabled: true, ruleIds: [7] }];
    const rows = copyLabelRuleBinding(original, "custom-1", "custom-2");
    rows[1]!.ruleIds.push(8);
    expect(rows[0]!.ruleIds).toEqual([7]);
    expect(rows[1]!.labelId).toBe("custom-2");
  });
});
