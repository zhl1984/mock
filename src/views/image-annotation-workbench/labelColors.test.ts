import { describe, expect, it } from "vitest";
import { getImageAnnotationLabelColor } from "./labelColors";

describe("模型类别沿用2D工作台配色", () => {
  it("模型车辆类别与既有小轿车使用同一个蓝色", () => {
    expect(getImageAnnotationLabelColor("car")).toBe(
      getImageAnnotationLabelColor("小轿车"),
    );
  });
});
