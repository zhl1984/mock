import { describe, expect, it } from "vitest";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";
import {
  annotationObjectName,
  validateAnnotationObjectNames,
} from "./validation";
import type { ImageAnnotationShape } from "./types";

describe("对象名称必填规则", () => {
  it("旧对象使用默认名，显式空名称和空白名称均校验失败", () => {
    const result = createImageAnnotationTestResults()[0]!;
    expect(annotationObjectName(result)).toBe("车辆1");
    expect(validateAnnotationObjectNames([result])).toEqual([]);
    for (const labelName of ["", " ", "\t\n", "　"]) {
      expect(
        validateAnnotationObjectNames([{ ...result, labelName }]),
      ).toMatchObject([
        { resultId: result.id, objectName: "车辆1", type: "required" },
      ]);
    }
  });

  it("所有图元及全局标签适用，隐藏对象仍检查，跨帧去重", () => {
    const source = createImageAnnotationTestResults()[0]!;
    const shapes: ImageAnnotationShape[] = [
      "rectangle",
      "polygon",
      "mask",
      "skeleton",
      "point",
      "line",
      "cuboid",
    ];
    const objects = shapes.map((shape) => ({
      ...source,
      id: shape,
      shape,
      labelName: "",
      visible: false,
    }));
    const global = {
      ...source,
      id: "global-weather",
      label: "环境",
      isGlobalTag: true,
      labelName: "",
    };
    const issues = validateAnnotationObjectNames([
      ...objects,
      ...objects,
      global,
    ]);
    expect(issues).toHaveLength(8);
    expect(issues.at(-1)?.objectName).toBe("环境");
    expect(
      validateAnnotationObjectNames(
        objects.map((result) => ({ ...result, labelName: "名称" })),
      ),
    ).toEqual([]);
  });
});
