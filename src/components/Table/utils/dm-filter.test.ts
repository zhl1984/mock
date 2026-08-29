import { describe, expect, it } from "vitest";
import { matchesDmFilter } from "./dm-filter";

describe("matchesDmFilter", () => {
  it("matches text and enum values according to selection mode", () => {
    expect(matchesDmFilter("alpha", { type: "text" }, "alp")).toBe(true);
    expect(
      matchesDmFilter("active", { type: "enum", multiple: false }, "active"),
    ).toBe(true);
    expect(
      matchesDmFilter("active", { type: "enum", multiple: true }, [
        "active",
        "paused",
      ]),
    ).toBe(true);
    expect(
      matchesDmFilter("active", { type: "enum", multiple: false }, ["active"]),
    ).toBe(false);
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

  it("matches dates on the same day and rejects time-only values", () => {
    expect(
      matchesDmFilter("2026-01-10T18:30:00", { type: "date" }, "2026-01-10"),
    ).toBe(true);
    expect(matchesDmFilter("18:30:00", { type: "date" }, "2026-01-10")).toBe(
      false,
    );
  });

  it("allows empty filters for every type", () => {
    expect(matchesDmFilter("alpha", { type: "text" }, "")).toBe(true);
    expect(
      matchesDmFilter("active", { type: "enum", multiple: true }, []),
    ).toBe(true);
    expect(matchesDmFilter(10, { type: "number" }, {})).toBe(true);
    expect(matchesDmFilter("2026-01-10", { type: "dateRange" }, {})).toBe(true);
  });
});
