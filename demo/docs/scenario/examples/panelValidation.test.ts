import { describe, expect, it } from "vitest";
import { readPanelUrl, readEvent } from "./panelValidation";

describe("面板验证输入边界", () => {
  it("保留同源 URL 的业务参数并拒绝跨端口和非 HTTP 地址", () => {
    const base = "http://localhost:5080/scenario/";
    expect(
      readPanelUrl("/panel?scenario=embodied&layout=global-label-panel", base),
    ).toBe(
      "http://localhost:5080/panel?scenario=embodied&layout=global-label-panel",
    );
    for (const value of [
      "",
      "http://localhost:5173/panel",
      "javascript:alert(1)",
    ]) {
      expect(() => readPanelUrl(value, base)).toThrow();
    }
  });
  it("拒绝空事件、非法 JSON 和伪造收集回执，保留自定义载荷", () => {
    expect(readEvent(" CUSTOM_EVENT ", '{"value":1}')).toEqual({
      type: "CUSTOM_EVENT",
      payload: { value: 1 },
    });
    expect(() => readEvent(" ", "{}")).toThrow();
    expect(() => readEvent("CUSTOM_EVENT", "{")).toThrow();
    expect(() => readEvent("RECEIPT_RESULT", "{}")).toThrow();
    expect(() => readEvent("COLLECT_DATA", '{"purpose":" "}')).toThrow();
    expect(
      readEvent("COLLECT_DATA", '{"purpose":"custom-check"}').payload,
    ).toEqual({ purpose: "custom-check" });
  });
});
