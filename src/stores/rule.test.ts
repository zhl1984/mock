import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

import type { RuleInput } from "@/api/rule";

const input: RuleInput = {
  name: "Store 测试规则",
  type: "then",
  description: "Store 测试",
  labelId: 1,
  then: {
    logic: "AND",
    conditions: [{ labelAttributeId: 1001, operator: "EQUALS", value: "A" }],
  },
};

describe("rule store", () => {
  beforeEach(() => {
    vi.resetModules();
    setActivePinia(createPinia());
  });

  it("loads once on first access and reuses the initialized data", async () => {
    const api = await import("@/api/rule");
    await api.createRuleApi(input);
    const storeModule = await import("./rule");
    const store = storeModule.useRuleStore();
    await store.initialize();
    const firstResult = store.rules;
    await store.initialize();
    expect(store.status).toBe("initialized");
    expect(store.rules).toBe(firstResult);
  });

  it("refreshes the list after the store has initialized", async () => {
    const api = await import("@/api/rule");
    const storeModule = await import("./rule");
    const store = storeModule.useRuleStore();
    await store.initialize();
    await api.createRuleApi(input);
    await store.refresh();
    expect(store.rules.some((rule) => rule.name === input.name)).toBe(true);
  });

  it("loads the complete rule collection without exposing page state", async () => {
    const api = await import("@/api/rule");
    const storeModule = await import("./rule");

    for (let index = 0; index < 12; index += 1) {
      await api.createRuleApi({
        ...input,
        name: `分页规则-${index}`,
      });
    }

    const store = storeModule.useRuleStore();
    await store.refresh();

    expect(
      store.rules.filter((rule) => rule.name.startsWith("分页规则")),
    ).toHaveLength(12);
    expect(store).not.toHaveProperty("page");
    expect(store).not.toHaveProperty("pageSize");
    expect(store).not.toHaveProperty("keyword");
    expect(store).not.toHaveProperty("total");
  });
});
