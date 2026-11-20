import { describe, expect, it } from "vitest";
import { useMockFileStorage } from "@/test/mock-file-storage";
import { getImageAnnotationPromptModels } from "./image-annotation-ai";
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
  it("分割目录固定三个版本，仅3.0应用映射，置信度控制模拟结果", async () => {
    expect(
      (await getImageAnnotationPromptModels()).map((model) => model.name),
    ).toEqual([
      "Segment Anything 1.0",
      "Segment Anything 2.0",
      "Segment Anything 3.0",
    ]);
    const request = {
      ...prompt,
      modelId: "sam-3",
      confidence: 0.5,
      convertToPolygon: true,
      mappings: [{ sourceLabel: "小轿车", targetLabel: "公交车" }],
    };
    expect(await runImageAnnotationAssistance(request)).toMatchObject([
      { label: "公交车", shape: "polygon" },
    ]);
    expect(
      await runImageAnnotationAssistance({ ...request, modelId: "sam-2" }),
    ).toMatchObject([{ label: "行人" }]);
    expect(
      await runImageAnnotationAssistance({ ...request, confidence: 1 }),
    ).toEqual([]);
    await expect(
      runImageAnnotationAssistance({ ...request, mappings: [] }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({
        ...request,
        mappings: [{ sourceLabel: "missing", targetLabel: "行人" }],
      }),
    ).rejects.toThrow();
    await expect(
      runImageAnnotationAssistance({ ...request, confidence: NaN }),
    ).rejects.toThrow();
  });
  it("项目模型仅接受两个示例标签，在任意选区内生成两个AI对象", async () => {
    for (const projectLabelIds of [["road-car"], ["road-car", "road-bus"]]) {
      const region = { x: 67, y: 72, width: 3, height: 4 };
      const result = await runImageAnnotationAssistance({
        mode: "model",
        modelId: "project",
        confidence: 0,
        projectLabelIds,
        region,
      });
      expect(result).toHaveLength(2);
      expect(result.map((item) => item.label)).toEqual(
        projectLabelIds.length === 1
          ? ["小轿车", "小轿车"]
          : ["小轿车", "公交车"],
      );
      for (const item of result) {
        expect(item).toMatchObject({
          shape: "rectangle",
          visible: true,
          isAiSuggestion: true,
        });
        expect(item.x).toBeGreaterThanOrEqual(region.x);
        expect(item.y).toBeGreaterThanOrEqual(region.y);
        expect(item.x + item.width).toBeLessThanOrEqual(
          region.x + region.width,
        );
        expect(item.y + item.height).toBeLessThanOrEqual(
          region.y + region.height,
        );
      }
    }
    for (const projectLabelIds of [[], ["missing"], ["road-car", "missing"]]) {
      await expect(
        runImageAnnotationAssistance({
          mode: "model",
          modelId: "project",
          confidence: 0,
          projectLabelIds,
        }),
      ).rejects.toThrow("Invalid project labels");
    }
  });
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
