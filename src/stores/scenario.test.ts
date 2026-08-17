import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";

import type { Scenario } from "@/api/scenario";
import { useScenarioStore } from "@/stores/scenario";

describe("scenario store", () => {
  it("exposes scenarios with the mutable model type expected by table consumers", () => {
    setActivePinia(createPinia());
    const store = useScenarioStore();
    const acceptScenarioList = (scenarios: Scenario[]) => scenarios;

    expect(acceptScenarioList(store.scenarios)).toHaveLength(1);
  });
});
