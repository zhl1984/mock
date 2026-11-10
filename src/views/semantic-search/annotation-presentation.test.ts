import { expect, it } from "vitest";
import { getAnnotationTagDisplay } from "./annotation-presentation";

it("renders multiple explicit enum values as capsules while preserving narrative text", () => {
  expect(
    getAnnotationTagDisplay("weather", " 晴天、阴天；晴天 / 雨天 ").values,
  ).toEqual(["晴天", "阴天", "雨天"]);
  expect(
    getAnnotationTagDisplay("trafficLights", "可见信号灯（红灯/绿灯）").values,
  ).toEqual(["可见信号灯（红灯/绿灯）"]);
  expect(getAnnotationTagDisplay("lighting", "白天|强光\n阴影").values).toEqual(
    ["白天", "强光", "阴影"],
  );
  expect(getAnnotationTagDisplay("roadType", undefined).text).toBe("--");
  expect(getAnnotationTagDisplay("weather", "不确定").values).toEqual([
    "不确定",
  ]);
  const description = "前方道路可通行，左侧有护栏；远处不确定。";
  expect(getAnnotationTagDisplay("drivableArea", description)).toEqual({
    text: description,
    values: [],
    narrative: true,
  });
});
