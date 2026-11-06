import { describe, expect, it } from "vitest";
import { readPanelUrl, readEvent } from "./panelValidation";

describe("面板验证输入边界", () => {
  it("拼接固定前缀并保留业务参数，拒绝完整地址和越界路径", () => {
    const base = "http://localhost:5080/scenario/";
    expect(readPanelUrl("embodied/1172/13572?layoutId=custom", base)).toBe(
      "http://localhost:5080/scenario-iframe/embodied/1172/13572?layoutId=custom",
    );
    for (const value of [
      "",
      "http://localhost:5173/panel",
      "javascript:alert(1)",
      "../login",
      "?layoutId=custom",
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
