import { utils } from '@ohif/core';
import getDisplayUnit from './getDisplayUnit';

/** 统计项中文名 */
const KEY_LABELS = {
  max: '最大密度',
  min: '最小密度',
  mean: '平均密度',
  perimeter: '周长',
  stdDev: '标准差',
  area: '面积',
  length: '长度',
  width: '短径',
};

/**
 * 生成统计展示字符串，例如：最大密度: 61.0 HU
 */
export const getStatisticDisplayString = (numbers, unit, key) => {
  const label = KEY_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
  const unitText = getDisplayUnit(unit);

  if (Array.isArray(numbers) && numbers.length > 0) {
    const results = numbers.map(number => utils.roundNumber(number, 2));
    return `${label}: ${results.join(', ')} ${unitText}`.trim();
  }

  const result = utils.roundNumber(numbers, 2);
  return `${label}: ${result} ${unitText}`.trim();
};

/**
 * 序列/层号位置文案：序列241 · 第1层
 */
export function formatSeriesLocationText({
  SeriesNumber,
  InstanceNumber,
  frameNumber,
  isMultiFrame,
} = {}) {
  const parts = [];
  if (SeriesNumber != null && SeriesNumber !== '') {
    parts.push(`序列${SeriesNumber}`);
  }
  if (InstanceNumber != null && InstanceNumber !== '') {
    parts.push(`第${InstanceNumber}层`);
  }
  if (isMultiFrame && frameNumber != null) {
    parts.push(`帧${frameNumber}`);
  }
  return parts.join(' · ');
}
