import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";

import type { Scenario } from "@/api/scenario";
import { useScenarioStore } from "@/stores/scenario";

describe("scenario store", () => {
  it("loads scenarios with the mutable model type expected by table consumers", async () => {
    setActivePinia(createPinia());
    const store = useScenarioStore();
    const acceptScenarioList = (scenarios: Scenario[]) => scenarios;

    await store.initialize();
    expect(acceptScenarioList(store.scenarios).length).toBeGreaterThan(0);
  });
});
