import { describe, expect, it } from "vitest";
import {
  formatLabelDisplay,
  cloneLabelDisplaySelection,
  getLabelDisplayItems,
} from "./labelDisplay";
import type { ImageAnnotationResult } from "./types";
import { createAnnotationDisplaySettings } from "./displaySettings";

const result: ImageAnnotationResult = {
  id: "car-1",
  label: "小轿车",
  labelName: "车辆一",
  order: 1,
  x: 10,
  y: 10,
  width: 20,
  height: 20,
  visible: true,
  isAiSuggestion: false,
  openDoors: ["右前门", "左后门"],
};

describe("画布标签字段", () => {
  it("独立字段保留顺序、字段身份及值里的连字符，支持空值和多选", () => {
    expect(
      getLabelDisplayItems(
        { ...result, labelName: "车辆-一", licensePlate: "京A-12345" },
        { 小轿车: ["openDoors", "licensePlate", "occlusion"] },
        (field) => field,
        false,
        ["labelName"],
      ),
    ).toEqual([
      { field: "labelName", text: "车辆-一" },
      { field: "occlusion", text: "-" },
      { field: "licensePlate", text: "京A-12345" },
      { field: "openDoors", text: "右前门、左后门" },
    ]);
    expect(
      getLabelDisplayItems(result, { 小轿车: [] }, (field) => field, false, []),
    ).toEqual([]);
  });
  it("工作台默认只显示对象名，不显示属性名或标签类型，各实例配置独立", () => {
    const settings = createAnnotationDisplaySettings();
    expect(settings.showAttributeNames).toBe(false);
    expect(settings.commonLabelFields).toEqual(["labelName"]);
    expect(
      formatLabelDisplay(
        result,
        settings.labelFields,
        (key) => key,
        settings.showAttributeNames,
        settings.commonLabelFields,
      ),
    ).toBe("车辆一");
    settings.commonLabelFields?.push("label");
    expect(createAnnotationDisplaySettings().commonLabelFields).toEqual([
      "labelName",
    ]);
  });
  it("通用关闭属性名后各类别仅保留值，标签类型和对象名称及原对象不变", () => {
    expect(
      formatLabelDisplay(
        result,
        { 小轿车: ["label", "labelName", "licensePlate", "openDoors"] },
        (key) => key,
        false,
      ),
    ).toBe("小轿车-车辆一---右前门、左后门");
    const pedestrian = { ...result, label: "行人", wearsMask: "是" };
    expect(
      formatLabelDisplay(
        pedestrian,
        { 行人: ["wearsMask"] },
        (key) => key,
        false,
        [],
      ),
    ).toBe("是");
    expect(
      formatLabelDisplay(
        pedestrian,
        { 行人: ["wearsMask"] },
        (key) => key,
        true,
        [],
      ),
    ).toBe("wearsMask：是");
    expect(result.openDoors).toEqual(["右前门", "左后门"]);
  });
  it("默认显示全部所选字段名称，按类别配置显示多选值和空值且不改变对象", () => {
    expect(formatLabelDisplay(result, undefined, (key) => key)).toBe(
      "label：小轿车-labelName：车辆一",
    );
    expect(
      formatLabelDisplay(
        result,
        { 小轿车: ["openDoors", "licensePlate"] },
        (key) => key,
        true,
        [],
      ),
    ).toBe("licensePlate：--openDoors：右前门、左后门");
    expect(
      formatLabelDisplay(result, { 小轿车: [] }, (key) => key, true, []),
    ).toBe("");
    expect(result.labelName).toBe("车辆一");
  });

  it("通用字段跨类别统一，旧类别字段不能覆盖通用勾选", () => {
    const selection = {
      小轿车: ["label", "labelName", "licensePlate"] as const,
    };
    for (const label of ["小轿车", "公交车", "行人", "摩托车"]) {
      const item = { ...result, label };
      expect(
        formatLabelDisplay(item, undefined, (key) => key, true, ["labelName"]),
      ).toBe("labelName：车辆一");
      expect(
        formatLabelDisplay(item, undefined, (key) => key, true, ["label"]),
      ).toBe(`label：${label}`);
    }
    expect(
      formatLabelDisplay(
        result,
        { 小轿车: [...selection.小轿车] },
        (key) => key,
        false,
        [],
      ),
    ).toBe("-");
  });

  it("通用字段显示中文属性名，关闭后仅显示值，未命名对象仍使用自动名称", () => {
    const fieldName = (field: string) =>
      field === "label" ? "标签类型" : "对象名称";
    expect(formatLabelDisplay(result, undefined, fieldName, true)).toBe(
      "标签类型：小轿车-对象名称：车辆一",
    );
    expect(formatLabelDisplay(result, undefined, fieldName, false)).toBe(
      "小轿车-车辆一",
    );
    expect(
      formatLabelDisplay(
        { ...result, labelName: undefined },
        undefined,
        fieldName,
        true,
      ),
    ).toBe("标签类型：小轿车-对象名称：小轿车1");
    expect(formatLabelDisplay(result, undefined, fieldName, true, [])).toBe("");
  });

  it("复制草稿后修改各类别不影响已确认配置", () => {
    const saved = { 小轿车: ["label" as const] };
    const draft = cloneLabelDisplaySelection(saved);
    draft.小轿车.push("licensePlate");
    expect(saved.小轿车).toEqual(["label"]);
  });
});
