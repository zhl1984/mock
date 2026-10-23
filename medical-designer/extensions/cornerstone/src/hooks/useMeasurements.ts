import { useState, useEffect } from 'react';
import debounce from 'lodash.debounce';
import { useSystem } from '@ohif/core';
import i18n from '@ohif/i18n';

/** 工具名 → 中文默认标签（未命名时用） */
const TOOL_LABELS: Record<string, string> = {
  Length: '长度',
  Bidirectional: '双向测量',
  RectangleROI: '矩形ROI',
  EllipticalROI: '椭圆ROI',
  CircleROI: '圆形ROI',
  ArrowAnnotate: '箭头标注',
  PlanarFreehandROI: '自由勾画',
  SplineROI: '样条ROI',
  LivewireContour: '磁套索',
  Angle: '角度',
  CobbAngle: 'Cobb角',
  Probe: '密度探针',
  DragProbe: '拖拽探针',
  CalibrationLine: '校准线',
  WindowLevelRegion: '区域窗宽',
  SegmentBidirectional: '分割双向径',
};

/**
 * 把测量面板上的英文缩写改成可读中文说明
 * 例：280 mm² → 面积 280 mm²；Max: 61 HU → 最大密度: 61 HU；S: 241 I: 1 → 序列241 · 第1层
 */
function localizeDisplayLine(text: string): string {
  if (!text || typeof text !== 'string') {
    return text;
  }
  let s = text.trim();

  // 位置：S: 241 I: 1 / S: 241 I: 1 F: 2
  s = s.replace(
    /^S:\s*([^\s]+)(?:\s*I:\s*([^\s]+))?(?:\s*F:\s*([^\s]+))?$/i,
    (_m, series, inst, frame) => {
      const parts = [`序列${series}`];
      if (inst) parts.push(`第${inst}层`);
      if (frame) parts.push(`帧${frame}`);
      return parts.join(' · ');
    }
  );

  // 统计前缀
  s = s
    .replace(/^Max:\s*/i, '最大密度: ')
    .replace(/^Min:\s*/i, '最小密度: ')
    .replace(/^Mean:\s*/i, '平均密度: ')
    .replace(/^Perimeter:\s*/i, '周长: ')
    .replace(/^StdDev:\s*/i, '标准差: ');

  // 纯数值+单位
  if (/^\d+(\.\d+)?\s*mm²$/i.test(s) || /^\d+(\.\d+)?\s*mm2$/i.test(s)) {
    s = `面积 ${s.replace(/mm2/i, 'mm²')}`;
  } else if (/^\d+(\.\d+)?\s*mm$/i.test(s)) {
    s = `长度 ${s}`;
  } else if (/^-?\d+(\.\d+)?\s*HU$/i.test(s)) {
    s = `密度 ${s}`;
  } else if (/^\d+(\.\d+)?\s*cm³$/i.test(s) || /^\d+(\.\d+)?\s*cm3$/i.test(s)) {
    s = `体积 ${s.replace(/cm3/i, 'cm³')}`;
  } else if (/^L:\s*/i.test(s)) {
    s = s.replace(/^L:\s*/i, '长径: ');
  } else if (/^W:\s*/i.test(s)) {
    s = s.replace(/^W:\s*/i, '短径: ');
  }

  return s;
}

function localizeDisplayText(displayText: { primary?: string[]; secondary?: string[] }) {
  if (!displayText) {
    return { primary: [], secondary: [] };
  }
  return {
    primary: (displayText.primary || []).map(localizeDisplayLine),
    secondary: (displayText.secondary || []).map(localizeDisplayLine),
  };
}

function mapMeasurementToDisplay(measurement, displaySetService) {
  const { referenceSeriesUID } = measurement;

  const displaySets = displaySetService.getDisplaySetsForSeries(referenceSeriesUID);

  if (!displaySets[0]?.instances) {
    throw new Error('The tracked measurements panel should only be tracking "stack" displaySets.');
  }

  const { findingSites, finding, label: baseLabel, displayText: baseDisplayText, toolName } =
    measurement;

  const firstSite = findingSites?.[0];
  const emptyLabel = i18n.t('MeasurementTable:empty', '（未命名）');
  const toolFallback = TOOL_LABELS[toolName] || toolName || emptyLabel;
  // cornerstone 常把未命名写成字面量 "empty"
  const rawLabel = [baseLabel, finding?.text, firstSite?.text].find(
    v => v && !/^\(?empty\)?$/i.test(String(v).trim()) && String(v).trim() !== '（未命名）'
  );
  const label = rawLabel || toolFallback || emptyLabel;

  // Initialize displayText with the structure used in Length.ts and CobbAngle.ts
  const displayText = {
    primary: [] as string[],
    secondary: baseDisplayText?.secondary || [],
  };

  // Add baseDisplayText to primary if it exists
  if (baseDisplayText) {
    displayText.primary.push(...(baseDisplayText.primary || []));
  }

  // Add finding sites to primary
  if (findingSites) {
    findingSites.forEach(site => {
      if (site?.text && site.text !== label) {
        displayText.primary.push(site.text);
      }
    });
  }

  // Add finding to primary if it's different from the label
  if (finding && finding.text && finding.text !== label) {
    displayText.primary.push(finding.text);
  }

  return {
    ...measurement,
    displayText: localizeDisplayText(displayText),
    label,
  };
}

/**
 * A custom hook that provides mapped measurements based on the given services and filters.
 */
export function useMeasurements({ measurementFilter } = { measurementFilter: () => true }) {
  const { servicesManager } = useSystem();
  const { measurementService, displaySetService } = servicesManager.services;
  const [displayMeasurements, setDisplayMeasurements] = useState([]);

  useEffect(() => {
    const updateDisplayMeasurements = () => {
      const measurements = measurementService.getMeasurements(measurementFilter);
      const mappedMeasurements = measurements.map(m =>
        mapMeasurementToDisplay(m, displaySetService)
      );
      setDisplayMeasurements(prevMeasurements => {
        if (JSON.stringify(prevMeasurements) !== JSON.stringify(mappedMeasurements)) {
          return mappedMeasurements;
        }
        return prevMeasurements;
      });
    };

    const debouncedUpdate = debounce(updateDisplayMeasurements, 100);

    updateDisplayMeasurements();

    const events = [
      measurementService.EVENTS.MEASUREMENT_ADDED,
      measurementService.EVENTS.RAW_MEASUREMENT_ADDED,
      measurementService.EVENTS.MEASUREMENT_UPDATED,
      measurementService.EVENTS.MEASUREMENT_REMOVED,
      measurementService.EVENTS.MEASUREMENTS_CLEARED,
    ];

    const subscriptions = events.map(
      evt => measurementService.subscribe(evt, debouncedUpdate).unsubscribe
    );

    return () => {
      subscriptions.forEach(unsub => unsub());
      debouncedUpdate.cancel();
    };
  }, [measurementService, measurementFilter, displaySetService]);

  return displayMeasurements;
}
