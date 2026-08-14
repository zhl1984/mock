import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RuleInput } from "./rule";

type RuleApi = typeof import("./rule");
let api: RuleApi;

const input: RuleInput = {
  name: "测试规则",
  type: "while",
  description: "测试规则描述",
  labelId: 1,
  while: {
    logic: "AND",
    conditions: [
      { labelAttributeId: 1001, operator: "EQUALS", value: "SOLID" },
    ],
  },
  then: {
    logic: "AND",
    conditions: [{ labelAttributeId: 1002, operator: "LESS_THAN", value: 6 }],
  },
};

beforeEach(async () => {
  vi.resetModules();
  api = await import("./rule");
});

describe("rule CRUD API", () => {
  it("lists paginated rules and searches nested values", async () => {
    const result = await api.getRuleListApi({
      keyword: "测试",
      page: 1,
      pageSize: 10,
    });
    expect(result.total).toBe(0);
    const created = await api.createRuleApi(input);
    const searched = await api.getRuleListApi({ keyword: "测试" });
    expect(searched.total).toBe(1);
    expect(searched.list[0]?.id).toBe(created.id);
  });

  it("returns deep copies and supports update/delete", async () => {
    const created = await api.createRuleApi(input);
    const detail = await api.getRuleDetailApi(created.id);
    detail.then.conditions[0]!.value = 99;
    expect(
      (await api.getRuleDetailApi(created.id)).then.conditions[0]!.value,
    ).toBe(6);

    const updated = await api.updateRuleApi(created.id, {
      ...input,
      name: "更新规则",
    });
    expect(updated.name).toBe("更新规则");
    await api.deleteRuleApi(created.id);
    await expect(api.getRuleDetailApi(created.id)).rejects.toThrow(
      `Rule not found: ${created.id}`,
    );
  });

  it("rejects invalid pagination and missing records", async () => {
    await expect(api.getRuleListApi({ page: 0 })).rejects.toThrow(
      "Page must be a positive integer",
    );
    await expect(api.getRuleDetailApi(99999)).rejects.toThrow(
      "Rule not found: 99999",
    );
  });
});
