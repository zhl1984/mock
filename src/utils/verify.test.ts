import { describe, expect, it } from "vitest";

import { isValidMobilePhone } from "@/utils/verify";

describe("isValidMobilePhone", () => {
  it("accepts an 11-digit number in a 3-digit prefix", () => {
    expect(isValidMobilePhone("13800138000")).toBe(true);
    expect(isValidMobilePhone("17012345678")).toBe(true);
  });

  it("accepts the 4-digit 1610 prefix", () => {
    expect(isValidMobilePhone("16101234567")).toBe(true);
  });

  it("rejects the wrong length, non-digits, and unknown prefixes", () => {
    expect(isValidMobilePhone("1380013800")).toBe(false);
    expect(isValidMobilePhone("138001380000")).toBe(false);
    expect(isValidMobilePhone("1380013800a")).toBe(false);
    expect(isValidMobilePhone("12345678901")).toBe(false);
    expect(isValidMobilePhone("16111234567")).toBe(false);
  });
});
