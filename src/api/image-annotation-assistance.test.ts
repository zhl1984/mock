import { describe, expect, it } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import {
  runImageAnnotationAssistance,
  type ImageAnnotationAssistanceRequest,
} from "./image-annotation-assistance";
import {
  isMaskData,
  maskContains,
} from "@/views/image-annotation-workbench/mask";

useMockFileStorage();
const prompt: ImageAnnotationAssistanceRequest = {
  mode: "prompt",
  modelId: "sam-2",
  confidence: 0,
  label: "行人",
  prompt: { kind: "box", box: { x: 20, y: 20, width: 30, height: 40 } },
  imageWidth: 400,
  imageHeight: 300,
};
describe("AI 辅助标注配置", () => {
  it("框与单点提示生成可编辑掩膜或按标签颜色渲染的多边形", async () => {
    const [mask] = await runImageAnnotationAssistance(prompt);
    expect(mask).toMatchObject({
      shape: "mask",
      label: "行人",
      isAiSuggestion: true,
    });
    expect(isMaskData(mask?.mask)).toBe(true);
    expect(maskContains(mask!.mask!, { x: 35, y: 40 })).toBe(true);
    expect(maskContains(mask!.mask!, { x: 20, y: 20 })).toBe(false);
    const [polygon] = await runImageAnnotationAssistance({
      ...prompt,
      convertToPolygon: true,
    });
    expect(polygon).toMatchObject({
      shape: "polygon",
      x: 20,
      y: 20,
      width: 30,
      height: 40,
    });
    expect(polygon?.points).toHaveLength(8);
    expect(polygon?.mask).toBeUndefined();
    const [point] = await runImageAnnotationAssistance({
      ...prompt,
      prompt: { kind: "point", point: { x: 98, y: 98 } },
    });
    expect(point!.x + point!.width).toBeLessThanOrEqual(100);
    expect(point!.y + point!.height).toBeLessThanOrEqual(100);
  });
  it("模型标注按标注区域过滤，清除区域后恢复整图", async () => {
    const base: ImageAnnotationAssistanceRequest = {
      mode: "model",
      modelId: "general-detection",
      confidence: 0.5,
    };
    expect(
      await runImageAnnotationAssistance({
        ...base,
        region: { x: 18, y: 44, width: 24, height: 25 },
      }),
    ).toMatchObject([{ label: "小轿车", x: 18, width: 24 }]);
    expect(
      await runImageAnnotationAssistance({
        ...base,
        region: { x: 18, y: 44, width: 23, height: 25 },
      }),
    ).toEqual([]);
    expect(await runImageAnnotationAssistance(base)).toHaveLength(3);
  });
  it("空配置兼容原模型标注，自动标注根据映射、置信度与完整标注区域筛选", async () => {
    const base = { modelId: "general-detection", confidence: 0.5 };
    expect(await runImageAnnotationAssistance(base)).toHaveLength(3);
    const request: ImageAnnotationAssistanceRequest = {
      ...base,
      mode: "auto",
      mappings: [
        { sourceLabel: "小轿车", targetLabel: "卡车" },
        { sourceLabel: "行人", targetLabel: "行人" },
      ],
    };
    expect(await runImageAnnotationAssistance(request)).toMatchObject([
      { label: "卡车" },
      { label: "行人" },
    ]);
    expect(
      await runImageAnnotationAssistance({ ...request, confidence: 0.9 }),
    ).toHaveLength(1);
    expect(
      await runImageAnnotationAssistance({
        ...request,
        region: { x: 18, y: 44, width: 24, height: 25 },
      }),
    ).toMatchObject([{ label: "卡车", x: 18, width: 24 }]);
    expect(
      await runImageAnnotationAssistance({
        ...request,
        region: { x: 18, y: 44, width: 23, height: 25 },
      }),
    ).toEqual([]);
  });
  it("拒绝无效范围、提示、模型和映射，不生成越界结果", async () => {
    await expect(
      runImageAnnotationAssistance({
        ...prompt,
        region: { x: 20, y: 20, width: 10, height: 10 },
      }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({
        ...prompt,
        region: { x: 99, y: 0, width: 2, height: 10 },
      }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({ ...prompt, imageWidth: NaN }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({ ...prompt, modelId: "missing" }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({ ...prompt, label: "missing" }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({
        modelId: "general-detection",
        confidence: 0,
        mode: "auto",
        mappings: [],
      }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({
        modelId: "general-detection",
        confidence: 0,
        mode: "auto",
        mappings: [
          { sourceLabel: "行人", targetLabel: "行人" },
          { sourceLabel: "行人", targetLabel: "卡车" },
        ],
      }),
    ).rejects.toThrow();
  });
});
