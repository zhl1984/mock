import { describe, expect, it } from "vitest";
import type { ScenarioIframeAnnotationObject } from "@/api/scenario-iframe";
import { decodeRoadPcObject, encodeRoadPcObject } from "./objectCodec";

/** 测试载荷仅复现现有 PC 几何字段，不代表已经确认真实后端 PC 几何契约。 */
function objectFixture(): ScenarioIframeAnnotationObject {
  return {
    id: 104,
    name: "车辆 A",
    labelId: 23,
    labelAttributes: { speed: 0, parked: false, tags: ["a"], extra: { x: 1 } },
    source: "HUMAN",
    originObjectId: 56,
    trackId: "track-1",
    reviewAction: "MODIFY",
    classAttributes: {
      frontObject: {
        id: "front-104",
        type: "3D_BOX",
        contour: {
          center3D: { x: 12, y: -4, z: 2 },
          size3D: { x: 4.2, y: 1.8, z: 1.6 },
          rotation3D: { x: 0, y: 0, z: 0.3 },
        },
        meta: { sourceType: "MODEL", classId: "wrong" },
      },
      modelObject: null,
    },
    confidence: 0,
    createdBy: 7,
    createdByName: "标注员",
    createdAt: "2026-10-28T01:00:00Z",
    updatedAt: "2026-10-28T02:00:00Z",
  };
}

describe("encodeRoadPcObject", () => {
  it("使用稳定前端身份包装纯几何，更新模型几何并保留原模型附加字段", () => {
    const geometry = {
      type: "3D_BOX",
      center3D: { x: 12, y: -4, z: 2 },
      size3D: { x: 4.2, y: 1.8, z: 1.6 },
      rotation3D: { x: 0, y: 0, z: 0.3 },
    };
    const originalModel = {
      type: "3D_BOX",
      geometry: { obsolete: 1 },
      score: 0.8,
    };
    const result = encodeRoadPcObject(geometry, "front-104", originalModel);
    expect(result).toEqual({
      frontObject: { ...geometry, id: "front-104" },
      modelObject: {
        type: "3D_BOX",
        score: 0.8,
        geometry: {
          center3D: geometry.center3D,
          size3D: geometry.size3D,
          rotation3D: geometry.rotation3D,
        },
      },
    });
    expect(
      decodeRoadPcObject({ ...objectFixture(), classAttributes: result }),
    ).toMatchObject({
      frontId: "front-104",
      center3D: geometry.center3D,
      size3D: geometry.size3D,
    });
    expect(originalModel.geometry).toEqual({ obsolete: 1 });
  });

  it("相机索引和点顺序可往返，不制造模型类别；缺身份及坏几何拒绝保存", () => {
    const geometry = {
      type: "2D_RECT",
      viewIndex: 1,
      points: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
    };
    const result = encodeRoadPcObject(geometry, "camera-1");
    expect(result.modelObject).not.toHaveProperty("modelClass");
    expect(
      decodeRoadPcObject({ ...objectFixture(), classAttributes: result }),
    ).toMatchObject({
      frontId: "camera-1",
      points: geometry.points,
      viewIndex: 1,
    });
    expect(() => encodeRoadPcObject(geometry, "")).toThrow(/frontId/);
    expect(() => encodeRoadPcObject({ type: "3D_BOX" }, "broken")).toThrow(
      /center3D/,
    );
  });
});

describe("decodeRoadPcObject", () => {
  it("恢复真实接口沿用的平铺 PC 几何，并保留原始几何供后续保存", () => {
    const flat = {
      type: "3D_BOX",
      center3D: { x: 12, y: -4, z: 2 },
      size3D: { x: 5.361017930575927, y: 4.242194189450885, z: 2.03 },
      rotation3D: { x: 0, y: 0, z: 0.3 },
    };
    const source = { ...objectFixture(), id: 12614, classAttributes: flat };
    const result = decodeRoadPcObject(source);
    expect(result).toMatchObject({
      backId: "12614",
      frontId: "12614",
      uuid: "12614",
      objType: "3D_BOX",
      center3D: flat.center3D,
      size3D: flat.size3D,
      rotation3D: flat.rotation3D,
      classAttributes: flat,
    });
    expect(result.classAttributes).not.toBe(flat);
  });

  it("平铺相机几何保留相机索引，非法尺寸仍明确失败", () => {
    const source = {
      ...objectFixture(),
      classAttributes: {
        type: "2D_RECT",
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
        viewIndex: 2,
      },
    };
    expect(decodeRoadPcObject(source)).toMatchObject({
      objType: "2D_RECT",
      points: source.classAttributes.points,
      viewIndex: 2,
    });
    expect(() =>
      decodeRoadPcObject({
        ...source,
        classAttributes: {
          type: "3D_BOX",
          center3D: { x: 1, y: 2, z: 3 },
          rotation3D: { x: 0, y: 0, z: 0 },
          size3D: { x: 0, y: 2, z: 3 },
        },
      }),
    ).toThrow(/size3D/);
  });

  it("恢复三维几何与真实业务身份，零值和嵌套属性不丢失", () => {
    const source = objectFixture();
    const decoded = decodeRoadPcObject(source);
    expect(decoded).toMatchObject({
      id: "104",
      backId: "104",
      frontId: "front-104",
      uuid: "front-104",
      classId: "23",
      labelId: "23",
      sourceType: "HUMAN",
      source: "HUMAN",
      originObjectId: "56",
      trackId: "track-1",
      reviewAction: "MODIFY",
      name: "车辆 A",
      confidence: 0,
      center3D: { x: 12, y: -4, z: 2 },
      size3D: { x: 4.2, y: 1.8, z: 1.6 },
      attrs: source.labelAttributes,
    });
    decoded.attrs.speed = 99;
    expect(source.labelAttributes).toHaveProperty("speed", 0);
    expect(decoded.classAttributes).not.toBe(source.classAttributes);
  });

  it("MODEL-only 按 geometry 恢复，未提供轨迹时不伪造业务轨迹", () => {
    const source = objectFixture();
    source.source = "MODEL";
    source.trackId = null;
    source.originObjectId = null;
    source.reviewAction = null;
    source.classAttributes = {
      frontObject: null,
      modelObject: {
        type: "3d",
        geometry: {
          center3D: { x: -1, y: 2, z: 3 },
          size3D: { x: 2, y: 3, z: 4 },
          rotation3D: { x: 0, y: 0.2, z: 1 },
        },
      },
    };
    expect(decodeRoadPcObject(source)).toMatchObject({
      frontId: "104",
      sourceType: "MODEL",
      trackId: null,
      originObjectId: null,
      objType: "3D_BOX",
      rotation3D: { x: 0, y: 0.2, z: 1 },
    });
  });

  it.each(["2D_RECT", "rect", "2D_BOX", "box2d"])(
    "恢复 %s 相机与点顺序",
    (type) => {
      const source = objectFixture();
      const points = Array.from(
        { length: type.toLowerCase().includes("box") ? 8 : 4 },
        (_, index) => ({ x: index * 10, y: index % 2 ? 40 : 20 }),
      );
      source.classAttributes = {
        modelObject: null,
        frontObject: { id: "image-1", type, points, viewIndex: 2 },
      };
      const result = decodeRoadPcObject(source);
      expect(result.points).toEqual(points);
      expect(result.viewIndex).toBe(2);
      expect(result.frontId).toBe("image-1");
      expect(result.center3D).toBeUndefined();
    },
  );

  it("缺失、非有限或非正尺寸三维数据报错，不制造单位框", () => {
    const source = objectFixture();
    source.classAttributes = {
      modelObject: null,
      frontObject: { type: "3D_BOX" },
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/104.*center3D/);
    source.classAttributes.frontObject = {
      type: "3D_BOX",
      center3D: { x: 1, y: 2, z: 3 },
      rotation3D: { x: 0, y: 0, z: 0 },
      size3D: { x: 0, y: 1, z: 1 },
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/size3D/);
    source.classAttributes.frontObject = {
      type: "3D_BOX",
      center3D: { x: Infinity, y: 2, z: 3 },
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/center3D/);
  });

  it("二维缺相机、八点框缺点、未知类型均明确失败", () => {
    const source = objectFixture();
    source.classAttributes = {
      modelObject: null,
      frontObject: {
        type: "2D_RECT",
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
      },
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/viewIndex/);
    source.classAttributes.frontObject = {
      type: "2D_BOX",
      viewIndex: 0,
      points: [],
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/points/);
    source.classAttributes.frontObject = { type: "POLYGON", viewIndex: 0 };
    expect(() => decodeRoadPcObject(source)).toThrow(/POLYGON/);
  });

  it("已有 frontObject 损坏时不偷偷回退模型；删除墓碑不能当成渲染对象", () => {
    const source = objectFixture();
    source.classAttributes = {
      frontObject: "broken",
      modelObject: { type: "3D_BOX" },
    };
    expect(() => decodeRoadPcObject(source)).toThrow(/frontObject/);
    source.reviewAction = "DELETE";
    expect(() => decodeRoadPcObject(source)).toThrow(/DELETE/);
  });
});
