import { describe, expect, it, vi } from "vitest";
import type { LabelAttribute } from "@/api/label";
import type { Rule } from "@/api/rule";
import {
  reconcileRuleProperties,
  loadRuleProperties,
  toAttributeEditor,
  fromAttributeEditor,
} from "./generic-rule-form";
import {
  validGenericProperties,
  validGenericGroup,
} from "@/api/generic-rule-validation";
const requests = vi.hoisted(() => ({ detail: vi.fn() }));
vi.mock("@/api/label", () => ({ getLabelDetailApi: requests.detail }));

/** 六类属性复用同一完整结构，测试只改变类型相关值。 */
function property(
  type: LabelAttribute["config"]["valueType"] = "TEXT",
): LabelAttribute {
  return {
    id: 1,
    attributeName: "属性",
    sortOrder: 0,
    toolBindings: [],
    config: {
      valueType: type,
      readOnly: false,
      required: false,
      defaultValue: null,
      constraint:
        type === "ENUM" ? { options: [{ label: "通过", value: "pass" }] } : {},
    },
  };
}
describe("通用规则属性与条件", () => {
  it("规则数据仅做适配，共享枚举默认项、说明和ID往返不丢失", () => {
    const source = { ...property("ENUM"), optionsMultiple: true };
    source.config.constraint.options = [
      { value: "a", label: "选项A", description: "说明A" },
      { value: "b", label: "选项B", description: "说明B" },
    ];
    source.config.defaultValue = ["a", "b"];
    const editor = toAttributeEditor([source]);
    expect(editor[0]?.children.map((option) => option.isDefault)).toEqual([
      true,
      true,
    ]);
    const result = fromAttributeEditor(editor, [source]);
    expect(result[0]?.config.defaultValue).toEqual(["a", "b"]);
    expect(result[0]?.config.constraint.options?.[0]?.description).toBe(
      "说明A",
    );
    const ids = editor[0]!.children.map((option) => option.id);
    editor[0]!.children[0]!.value = "new-a";
    const changed = fromAttributeEditor(editor, [source]);
    expect(
      toAttributeEditor(changed)[0]?.children.map((option) => option.id),
    ).toEqual(ids);
  });
  it("默认值和约束按属性类型校验，0和false保持有效", () => {
    const number = property("NUMBER");
    number.config.defaultValue = 0;
    number.config.constraint = { min: 0, max: 10, unit: "mm" };
    expect(validGenericProperties([number])).toBe(true);
    number.config.defaultValue = 11;
    expect(validGenericProperties([number])).toBe(false);
    number.config.defaultValue = 0;
    number.config.constraint.min = 12;
    expect(validGenericProperties([number])).toBe(false);
    const bool = property("BOOLEAN");
    bool.config.defaultValue = false;
    expect(validGenericProperties([bool])).toBe(true);
    const text = property();
    text.config.defaultValue = "abcd";
    text.config.constraint.maxLength = 3;
    expect(validGenericProperties([text])).toBe(false);
    const date = property("DATE");
    date.config.defaultValue = "2026-10-28";
    date.config.constraint.minDate = "2026-10-29";
    expect(validGenericProperties([date])).toBe(false);
    const json = property("JSON");
    json.config.defaultValue = "{";
    expect(validGenericProperties([json])).toBe(false);
    const multi = { ...property("ENUM"), optionsMultiple: true };
    multi.config.defaultValue = ["pass"];
    expect(validGenericProperties([multi])).toBe(true);
    multi.optionsMultiple = false;
    expect(validGenericProperties([multi])).toBe(false);
  });
  it("枚举多选等值接受数组，开关切换保留单值但不擅自挑选多值", () => {
    const single = property("ENUM");
    const multiple = { ...single, optionsMultiple: true };
    const group = {
      logic: "AND" as const,
      conditions: [
        {
          labelAttributeId: 1,
          operator: "EQUALS" as const,
          valueModel: { kind: "enum" as const, value: "pass" },
        },
      ],
    };
    expect(
      reconcileRuleProperties(group, [single], [multiple]).conditions[0]
        ?.valueModel?.value,
    ).toEqual(["pass"]);
    const array = {
      ...group,
      conditions: [
        {
          ...group.conditions[0]!,
          valueModel: { kind: "enum" as const, value: ["pass", "other"] },
        },
      ],
    };
    expect(
      reconcileRuleProperties(array, [multiple], [single]).conditions[0]
        ?.valueModel?.value,
    ).toBeUndefined();
    const condition = {
      logic: "AND",
      conditions: [
        { labelAttributeId: 1, operator: "EQUALS", value: ["pass"] },
      ],
    };
    expect(validGenericGroup(condition, [multiple])).toBe(true);
    expect(validGenericGroup(condition, [single])).toBe(false);
  });
  it.each([
    ["NUMBER", 0, "0"],
    ["TEXT", "false", ""],
    ["BOOLEAN", false, "false"],
    ["DATE", "2026-10-28", "2026-02-30"],
    ["JSON", '{"ok":false}', "{"],
    ["ENUM", "pass", "deleted"],
  ] as const)(
    "%s条件类型验证保留正确原值，拒绝错误值",
    (type, valid, invalid) => {
      const p = property(type);
      const group = (value: unknown) => ({
        logic: "AND",
        conditions: [{ labelAttributeId: 1, operator: "EQUALS", value }],
      });
      expect(validGenericGroup(group(valid), [p])).toBe(true);
      expect(validGenericGroup(group(invalid), [p])).toBe(false);
    },
  );
  it("改名不影响条件、改类型清空值、删除只清空相关行", () => {
    const before = [property()];
    const group = {
      logic: "AND" as const,
      conditions: [
        {
          labelAttributeId: 1,
          operator: "EQUALS" as const,
          valueModel: { kind: "text" as const, value: "answer" },
        },
      ],
    };
    expect(
      reconcileRuleProperties(group, before, [
        { ...property(), attributeName: "新名称" },
      ]),
    ).toEqual(group);
    expect(
      reconcileRuleProperties(group, before, [property("NUMBER")]).conditions[0]
        ?.valueModel,
    ).toEqual({ kind: "number", value: undefined });
    const removed = reconcileRuleProperties(group, before, []);
    expect(removed.conditions).toHaveLength(1);
    expect(removed.conditions[0]?.labelAttributeId).toBeUndefined();
  });
  it("属性名及枚举标签/值不能为空或重复", () => {
    expect(validGenericProperties([property(), { ...property(), id: 2 }])).toBe(
      false,
    );
    expect(validGenericProperties([property("ENUM")])).toBe(true);
    const p = property("ENUM");
    p.config.constraint.options!.push({ label: "重复", value: "pass" });
    expect(validGenericProperties([p])).toBe(false);
  });
  it("旧标签属性缺失时失败而不是丢弃条件，通用规则不请求标签接口", async () => {
    const rule: Rule = {
      id: 7,
      ruleName: "旧规则",
      ruleType: "THEN",
      labelId: 1,
      ruleDescription: null,
      conditionSummary: "",
      ruleContent: {
        then: {
          logic: "AND",
          conditions: [
            { labelAttributeId: 99, operator: "EQUALS", value: "answer" },
          ],
        },
      },
    };
    requests.detail.mockResolvedValue({ attributes: [property()] });
    await expect(loadRuleProperties(rule)).rejects.toThrow();
    requests.detail.mockClear();
    const generic = {
      ...rule,
      genericProperties: [property()],
      ruleContent: {
        then: {
          logic: "AND" as const,
          conditions: [
            {
              labelAttributeId: 1,
              operator: "EQUALS" as const,
              value: "answer",
            },
          ],
        },
      },
    };
    expect(await loadRuleProperties(generic)).toEqual([property()]);
    expect(requests.detail).not.toHaveBeenCalled();
  });
});
