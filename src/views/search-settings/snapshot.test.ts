import { describe, expect, it } from "vitest";
import { makeSnapshot, readSnapshot, writeSnapshot } from "./snapshot";

describe("检索配置即时回显", () => {
  it("首次显示默认值，保存后按商户回显且不缓存模型连接", () => {
    expect(readSnapshot(101).parameters).toEqual({
      historyDays: 30,
      threshold: 0.55,
      suppress: false,
      rerankThreshold: 0.6,
      rerankLimit: 20,
    });
    const saved = makeSnapshot(
      {
        endpoint: "/private",
        model: "model",
        connections: [],
        threshold: 0.7,
        historyDays: 60,
      },
      { enabled: true, templateId: "000007" },
    );
    writeSnapshot(101, saved);
    expect(readSnapshot(101)).toEqual(saved);
    expect(readSnapshot(102).parameters.historyDays).toBe(30);
    expect(
      localStorage.getItem("search-settings-display:v1:101"),
    ).not.toContain("/private");
  });

  it("保存切换后的模板名称供下次直接回显", () => {
    const saved = makeSnapshot(
      {
        endpoint: "",
        model: "",
        connections: [],
        threshold: 0.55,
        historyDays: 30,
      },
      { enabled: true, templateId: "000008" },
      "路口描述模板",
    );
    writeSnapshot(104, saved);
    expect(readSnapshot(104).annotation.templateId).toBe("000008");
    expect(readSnapshot(104).templateName).toBe("路口描述模板");
  });

  it("缓存无法解析时使用默认参数", () => {
    localStorage.setItem("search-settings-display:v1:103", "broken");
    expect(readSnapshot(103).parameters.historyDays).toBe(30);
  });
});
