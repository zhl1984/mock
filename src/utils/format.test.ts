import { describe, expect, it } from "vitest";

import { formatDate } from "@/utils/format";

describe("formatDate", () => {
  it("formats valid values without time", () => {
    expect(formatDate("2026-08-08T10:30:00")).toBe("2026/08/08");
  });

  it("returns the placeholder for invalid values", () => {
    expect(formatDate("invalid-date")).toBe("--");
  });
});
