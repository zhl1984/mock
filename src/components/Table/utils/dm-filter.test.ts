import { describe, expect, it } from "vitest";
import { matchesDmFilter } from "./dm-filter";

describe("matchesDmFilter", () => {
  it("matches text and enum values", () => {
    expect(matchesDmFilter("alpha", { type: "text" }, "alp")).toBe(true);
    expect(matchesDmFilter("active", { type: "enum" }, ["active"])).toBe(true);
  });

  it("supports strict and non-strict numeric ranges", () => {
    const config = { type: "number" as const };
    expect(matchesDmFilter(10, config, { min: 10, strict: true })).toBe(true);
    expect(matchesDmFilter(10, config, { min: 10, strict: false })).toBe(false);
  });

  it("supports date range boundaries", () => {
    const config = { type: "dateRange" as const };
    expect(
      matchesDmFilter("2026-01-10", config, {
        start: "2026-01-10",
        strict: true,
      }),
    ).toBe(true);
    expect(
      matchesDmFilter("2026-01-10", config, {
        start: "2026-01-10",
        strict: false,
      }),
    ).toBe(false);
  });
});
