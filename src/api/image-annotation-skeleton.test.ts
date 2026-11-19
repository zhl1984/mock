import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { describe, it, expect } from "vitest";
import {
  getImageAnnotationSkeletonLabels,
  getImageAnnotationTemplateColors,
} from "./image-annotation-skeleton";
const name = "2D道路脸人机非模板";
/** 每个用例通过真实Mock文件接口写独立模板，验证过滤和重新读取。 */
async function seed(labels: unknown[]) {
  await writeTestMockRecord("label-template-mocks", [
    { id: "skeleton-panel-test", name },
    { id: "other", name: "其他模板" },
  ]);
  await writeTestMockRecord("label-template-editor:skeleton-panel-test", {
    name,
    labels,
    globalLabels: [{ id: "global", tool: "skeleton" }],
  });
}
describe("2D骨骼工具模板", () => {
  it("配色目录涵盖普通及骨骼标签，跳过损坏记录并重新读取编辑后的颜色", async () => {
    const car = {
      id: "car",
      displayName: "小轿车",
      color: "#123456",
      tool: "rectangle",
    };
    const body = {
      id: "body",
      displayName: "人体",
      color: "#ff0000",
      tool: "skeleton",
    };
    await seed([car, body, null, { id: "bad", displayName: "bad", color: "" }]);
    expect(await getImageAnnotationTemplateColors()).toEqual([
      { id: "car", label: "小轿车", color: "#123456" },
      { id: "body", label: "人体", color: "#ff0000" },
    ]);
    await seed([{ ...car, color: "#abcdef" }]);
    expect(await getImageAnnotationTemplateColors()).toEqual([
      { id: "car", label: "小轿车", color: "#abcdef" },
    ]);
  });
  it("保留点顺序和连接配置，拒绝损坏拓扑", async () => {
    const skeleton = {
      showNames: true,
      points: [
        { id: "head", name: "头", x: 100, y: 30, color: "#ff0000" },
        { id: "foot", name: "脚", x: 150, y: 300, color: "#0000ff" },
      ],
      edges: [{ id: "edge", startId: "head", endId: "foot", color: "#ffaa00" }],
    };
    const label = {
      id: "body",
      displayName: "人体",
      color: "#662af5",
      tool: "skeleton",
      skeleton,
    };
    await seed([label]);
    expect((await getImageAnnotationSkeletonLabels())[0].skeleton).toEqual(
      skeleton,
    );
    await seed([
      {
        ...label,
        skeleton: {
          ...skeleton,
          edges: [{ ...skeleton.edges[0], endId: "missing" }],
        },
      },
    ]);
    await expect(getImageAnnotationSkeletonLabels()).rejects.toThrow(
      "骨骼点或连线配置不完整",
    );
  });
  it("按目标模板读取骨骼标签并保留名称颜色，忽略其他类型及全局标签", async () => {
    await seed([
      { id: "body", displayName: "人体", color: "#662af5", tool: "skeleton" },
      { id: "car", displayName: "车", color: "#1677ff", tool: "rectangle" },
    ]);
    expect(await getImageAnnotationSkeletonLabels()).toEqual([
      {
        id: "body",
        label: "人体",
        color: "#662af5",
        skeleton: { points: [], edges: [], showNames: true },
      },
    ]);
    await seed([
      { id: "face", displayName: "面部", color: "#ee0000", tool: "skeleton" },
    ]);
    expect(await getImageAnnotationSkeletonLabels()).toEqual([
      {
        id: "face",
        label: "面部",
        color: "#ee0000",
        skeleton: { points: [], edges: [], showNames: true },
      },
    ]);
  });
  it("没有骨骼标签时返回空列表", async () => {
    await seed([{ id: "car", tool: "rectangle" }]);
    expect(await getImageAnnotationSkeletonLabels()).toEqual([]);
  });
  it("目标模板缺失时不回退其他模板", async () => {
    await writeTestMockRecord("label-template-mocks", [
      { id: "other", name: "其他模板" },
    ]);
    await expect(getImageAnnotationSkeletonLabels()).rejects.toThrow(
      "未找到标签模板",
    );
  });
  it("损坏骨骼配置明确报错", async () => {
    await seed([{ id: "bad", tool: "skeleton" }]);
    await expect(getImageAnnotationSkeletonLabels()).rejects.toThrow(
      "骨骼点标签配置不完整",
    );
  });
});
