import { describe, expect, it } from "vitest";
import { IMAGE_ANNOTATION_LABELS } from "@/components/annotation/labelColors";
import {
  extractPromptVariables,
  isSystemPromptVariable,
  resolvePromptSystemVariables,
  splitPromptHighlightSegments,
  WORKBENCH_2D_RESULT_SCHEMA,
} from "./prompt-variables";

describe("2D 工作台提示词系统变量与 Schema", () => {
  it("从现有 2D 工作台标签与属性标准派生完整 Schema", () => {
    expect(
      WORKBENCH_2D_RESULT_SCHEMA.properties.objects.items.properties.label.enum,
    ).toEqual([...IMAGE_ANNOTATION_LABELS]);
    expect(WORKBENCH_2D_RESULT_SCHEMA.properties.tags.required).toEqual([
      "weather",
      "timeOfDay",
      "lighting",
      "roadCondition",
      "roadType",
      "trafficFlow",
      "sceneComplexity",
      "intersectionType",
      "laneCount",
    ]);
  });

  it("按顺序提取去重变量并区分系统变量与自定义变量", () => {
    const prompt =
      "图像 {image}，尺寸 {image_width}×{image_height}，格式 {schema}，补充 {image} 和 {custom_var}";
    expect(extractPromptVariables(prompt)).toEqual([
      "image",
      "image_width",
      "image_height",
      "schema",
      "custom_var",
    ]);
    expect(isSystemPromptVariable("schema")).toBe(true);
    expect(isSystemPromptVariable("custom_var")).toBe(false);

    const segments = splitPromptHighlightSegments("分析 {image} 返回 {custom}");
    expect(segments).toEqual([
      { text: "分析 " },
      { text: "{image}", variable: "system" },
      { text: " 返回 " },
      { text: "{custom}", variable: "custom" },
    ]);
  });

  it("在调用时注入实际样本尺寸与标准 Schema，并在缺失尺寸时保留原占位", () => {
    const raw = "图:{image};宽:{image_width};高:{image_height};模式:{schema}";
    const resolved = resolvePromptSystemVariables(raw, {
      imageName: "road.jpg",
      width: 768,
      height: 432,
    });
    expect(resolved).toContain("图:road.jpg;宽:768;高:432;模式:");
    expect(resolved).toContain('"occlusion"');

    const fallback = resolvePromptSystemVariables(raw, {
      imageName: "",
      width: 0,
      height: 0,
    });
    expect(fallback).toContain(
      "图:{image};宽:{image_width};高:{image_height};模式:",
    );
    expect(fallback).toContain('"laneCount"');
  });
});
