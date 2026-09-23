import { describe, expect, it } from "vitest";

import {
  getPasswordFormatResult,
  isValidMobilePhone,
} from "@/utils/verify";

describe("getPasswordFormatResult", () => {
  it("checks length, character mix, and repeated characters", () => {
    expect(getPasswordFormatResult("Ab1")).toBe("length");
    expect(getPasswordFormatResult("Ab1".repeat(11))).toBe("length");
    expect(getPasswordFormatResult("abcdefgh")).toBe("categories");
    expect(getPasswordFormatResult("ABCDEFGH")).toBe("categories");
    expect(getPasswordFormatResult("12345678")).toBe("categories");
    expect(getPasswordFormatResult("Aaaa1234")).toBe("repeat");
    expect(getPasswordFormatResult("Aa111234")).toBe("repeat");
    expect(getPasswordFormatResult("Abcdefgh")).toBeNull();
    expect(getPasswordFormatResult("abcdefg1")).toBeNull();
    expect(getPasswordFormatResult("ABCDEFG1")).toBeNull();
    expect(getPasswordFormatResult("abc123456")).toBeNull();
  });
});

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
