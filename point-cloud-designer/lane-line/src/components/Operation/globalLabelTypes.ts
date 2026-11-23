import type { en } from '../Instance/lang/en';

/** 样本级字段与2D当前环境、道路配置保持一致。 */
export type GlobalFieldKey =
    | 'weather'
    | 'timeOfDay'
    | 'lighting'
    | 'roadCondition'
    | 'roadType'
    | 'trafficFlow'
    | 'sceneComplexity'
    | 'laneCount'
    | 'intersectionType';
export type GlobalField = {
    key: GlobalFieldKey;
    title: keyof typeof en;
    options?: { value: string; label: string }[];
};
