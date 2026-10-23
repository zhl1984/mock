export const occlusionOptions = [
  "无遮挡",
  "部分遮挡",
  "大部分遮挡",
  "完全遮挡",
] as const;
export const openDoorOptions = [
  "右前门",
  "右后门",
  "后备箱",
  "左前门",
  "左后门",
] as const;
export const maskOptions = ["否", "是"] as const;
export const helmetOptions = ["是", "否"] as const;

/** 全局环境字段使用固定枚举，界面、默认值与暂存校验共用。 */
export const environmentAttributeOptions = {
  weather: ["晴天", "雨天", "雪天", "雾天"],
  timeOfDay: ["白天", "黑夜", "黄昏", "黎明"],
  lighting: ["强光", "弱光", "逆光"],
  roadCondition: ["干燥", "湿滑", "积雪"],
} as const;
export const environmentAttributeKeys = [
  "weather",
  "timeOfDay",
  "lighting",
  "roadCondition",
] as const;
export type ImageAnnotationEnvironmentKey =
  (typeof environmentAttributeKeys)[number];
export type ImageAnnotationEnvironmentAttributes = {
  [Key in ImageAnnotationEnvironmentKey]: (typeof environmentAttributeOptions)[Key][number];
};

/** 每组环境单选默认第一项，读取旧数据时只补齐缺失值。 */
export function createDefaultEnvironmentAttributes(
  attributes: Partial<ImageAnnotationEnvironmentAttributes> = {},
): ImageAnnotationEnvironmentAttributes {
  return {
    weather: attributes.weather ?? environmentAttributeOptions.weather[0],
    timeOfDay: attributes.timeOfDay ?? environmentAttributeOptions.timeOfDay[0],
    lighting: attributes.lighting ?? environmentAttributeOptions.lighting[0],
    roadCondition:
      attributes.roadCondition ?? environmentAttributeOptions.roadCondition[0],
  };
}

export type ImageAnnotationOcclusion = (typeof occlusionOptions)[number];

/** 道路条件属于样本级单选，与环境条件独立保存。 */
export const roadAttributeOptions = {
  roadType: ["高速", "城区", "乡村", "隧道", "桥梁", "停车场"],
  trafficFlow: ["稀疏", "正常", "密集", "拥堵"],
  sceneComplexity: ["简单", "中等", "复杂"],
  intersectionType: ["十字", "丁字", "环岛"],
} as const;
export const roadAttributeKeys = [
  "roadType",
  "trafficFlow",
  "sceneComplexity",
  "intersectionType",
] as const;
export type ImageAnnotationRoadKey = (typeof roadAttributeKeys)[number];
export type ImageAnnotationRoadAttributes = {
  [Key in ImageAnnotationRoadKey]: (typeof roadAttributeOptions)[Key][number];
} & { laneCount?: number };

/** 道路单选默认首项；车道数未填写时保持空白。 */
export function createDefaultRoadAttributes(
  attributes: Partial<ImageAnnotationRoadAttributes> = {},
): ImageAnnotationRoadAttributes {
  return {
    roadType: attributes.roadType ?? roadAttributeOptions.roadType[0],
    trafficFlow: attributes.trafficFlow ?? roadAttributeOptions.trafficFlow[0],
    sceneComplexity:
      attributes.sceneComplexity ?? roadAttributeOptions.sceneComplexity[0],
    intersectionType:
      attributes.intersectionType ?? roadAttributeOptions.intersectionType[0],
    laneCount: attributes.laneCount,
  };
}
export type ImageAnnotationOpenDoor = (typeof openDoorOptions)[number];

export interface ImageAnnotationAttributeDefaults {
  occlusion: ImageAnnotationOcclusion;
  licensePlate?: string;
  openDoors?: ImageAnnotationOpenDoor[];
  wearsMask?: ImageAnnotationMask;
  wearsHelmet?: ImageAnnotationHelmet;
}

/** 为标签类型提供确定的单选默认值和空白可编辑属性。 */
export function createDefaultAnnotationAttributes(
  label: string,
): ImageAnnotationAttributeDefaults {
  return {
    occlusion: occlusionOptions[0],
    ...(label === "小轿车" ? { licensePlate: "", openDoors: [] } : {}),
    ...(label === "行人" ? { wearsMask: maskOptions[0] } : {}),
    ...(label === "摩托车" ? { wearsHelmet: helmetOptions[0] } : {}),
  };
}
export type ImageAnnotationMask = (typeof maskOptions)[number];
export type ImageAnnotationHelmet = (typeof helmetOptions)[number];
