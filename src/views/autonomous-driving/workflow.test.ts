import { describe, it, expect } from "vitest";
import { initialConfig, validateConfig } from "./workflow";
import { useWorkflow } from "./useWorkflow";
import { createDemo, demo, matches } from "./store";

// 核心演示闭环：配置合法性、历史隔离与数据创建，不断言 DOM 或样式。
describe("工作流配置", () => {
  it("默认配置有效；拒绝越界、空必填、未知枚举和缺失节点", () => {
    const config = initialConfig();
    expect(validateConfig(config)).toBe(true);
    config["ai-prelabel"].confidence = 1.01;
    expect(validateConfig(config)).toBe(false);
    config["ai-prelabel"].confidence = 0;
    expect(validateConfig(config)).toBe(true);
    config["ai-prelabel"].classes = [];
    expect(validateConfig(config)).toBe(false);
    config["ai-prelabel"].classes = ["unknown"];
    expect(validateConfig(config)).toBe(false);
    config["ai-prelabel"].classes = ["Car"];
    config["ai-prelabel"].outputName = "  ";
    expect(validateConfig(config)).toBe(false);
    delete config["sensor-sync"];
    expect(validateConfig(config)).toBe(false);
  });
  it("修改节点互不串改，撤销/重做恢复值，新修改清空重做", () => {
    const state = useWorkflow();
    state.update("data-import", "channels", ["Camera"]);
    expect(state.config.value["sensor-sync"].channels).toEqual([
      "Camera",
      "LiDAR",
      "Radar",
    ]);
    state.restore();
    expect(state.config.value["data-import"].channels).toEqual([
      "Camera",
      "LiDAR",
      "Radar",
    ]);
    state.restore(true);
    expect(state.config.value["data-import"].channels).toEqual(["Camera"]);
    state.restore();
    state.update("ai-prelabel", "confidence", 0.6);
    expect(state.canRedo.value).toBe(false);
    expect(state.dirty.value).toBe(true);
  });
  it("历史最多保留50步，相同值不会占用历史", () => {
    const state = useWorkflow();
    state.update("ai-prelabel", "confidence", 0.72);
    expect(state.canUndo.value).toBe(false);
    for (let n = 0; n < 60; n++)
      state.update("ai-prelabel", "confidence", n / 100);
    for (let n = 0; n < 50; n++) state.restore();
    expect(state.canUndo.value).toBe(false);
    expect(state.config.value["ai-prelabel"].confidence).toBe(0.09);
  });
});
describe("本地资源演示", () => {
  it("创建后可搜索，原有记录不会被覆盖", () => {
    const count = demo.projects.length;
    createDemo("projects", {
      name: "武汉雨夜感知验证",
      solution: "3D目标检测",
      owner: "赵敏",
    });
    expect(demo.projects.length).toBe(count + 1);
    expect(demo.projects[0].progress).toBe(0);
    expect(matches(demo.projects[0], " 雨夜 ")).toBe(true);
    expect(matches(demo.projects[0], "不存在")).toBe(false);
    demo.projects.shift();
  });
});
