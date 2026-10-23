import { getChestMeta, listNoduleSummaries, summarizeObjectBindings } from './noduleObject';
import { getShellAttrs, listShells } from './activeNoduleStore';
import { getLabelDef, validateChestCt } from '../panels/chestCtSchema';

/**
 * 导出胸部CT标注样本包（JSON）。
 * 含空壳（仅属性、尚无几何）与已绑定测量的结节。
 */
export function buildExportPackage({
  measurementService,
  displaySetService,
  segmentationService,
  viewportGridService,
}: {
  measurementService: any;
  displaySetService?: any;
  segmentationService?: any;
  viewportGridService?: any;
}) {
  const measurements = measurementService?.getMeasurements?.() ?? [];
  const displaySets = displaySetService?.getActiveDisplaySets?.() ?? [];
  const activeVp = viewportGridService?.getActiveViewportId?.();
  const activeDsUid =
    viewportGridService?.getDisplaySetsUIDsForViewport?.(activeVp)?.[0] ||
    displaySets[0]?.displaySetInstanceUID;

  const activeDs =
    displaySets.find((d: any) => d.displaySetInstanceUID === activeDsUid) || displaySets[0];

  const studyInstanceUID =
    activeDs?.StudyInstanceUID || activeDs?.studyInstanceUID || measurements[0]?.referenceStudyUID;
  const seriesInstanceUID =
    activeDs?.SeriesInstanceUID ||
    activeDs?.seriesInstanceUID ||
    measurements[0]?.referenceSeriesUID;

  const summaries = listNoduleSummaries(measurementService);
  const objectMap = new Map<string, any[]>();
  for (const m of measurements) {
    const meta = getChestMeta(m);
    const key = meta.objectId || `orphan-${m.uid}`;
    if (!objectMap.has(key)) objectMap.set(key, []);
    objectMap.get(key)!.push(m);
  }

  // 确保空壳也在
  for (const s of listShells()) {
    if (!objectMap.has(s.objectId)) objectMap.set(s.objectId, []);
  }
  for (const n of summaries) {
    if (!objectMap.has(n.objectId)) objectMap.set(n.objectId, []);
  }

  const nodules = [...objectMap.entries()].map(([objectId, members]) => {
    const shellAttrs = objectId.startsWith('orphan-') ? {} : getShellAttrs(objectId);
    const meta: any = { ...shellAttrs };
    for (const m of members) {
      Object.assign(meta, getChestMeta(m));
    }
    const summary = summarizeObjectBindings(members, meta.labelId);
    const merged = {
      ...meta,
      hasBbox: summary.hasBbox || !!meta.hasBbox,
      hasRecist: summary.hasRecist || !!meta.hasRecist,
      hasMask: summary.hasMask || !!meta.hasMask,
    };
    const reasons = validateChestCt(merged, members[0]?.toolName);
    const label = getLabelDef(meta.labelId);

    return {
      objectId: meta.objectId || objectId,
      labelId: meta.labelId || 'L01',
      labelName: label.name,
      attributes: {
        densityType: meta.densityType,
        longMm: meta.longMm,
        shortMm: meta.shortMm,
        volumeCm3: meta.volumeCm3,
        meanHu: meta.meanHu,
        maxHu: meta.maxHu,
        minHu: meta.minHu,
        lungRads: meta.lungRads,
        lobe: meta.lobe,
        segment: meta.segment,
        morphSigns: meta.morphSigns || [],
        solidPct: meta.solidPct,
        station: meta.station,
        calcMorph: meta.calcMorph,
        sliceStart: meta.sliceStart,
        sliceEnd: meta.sliceEnd,
        remark: meta.remark,
      },
      geometry: {
        hasBbox: merged.hasBbox,
        hasRecist: merged.hasRecist,
        hasMask: merged.hasMask,
        tools: summary.links,
        segmentationId: meta.segmentationId,
        segmentIndex: meta.segmentIndex,
        measurements: members.map((m: any) => ({
          uid: m.uid,
          toolName: m.toolName,
          label: m.label,
          referencedImageId: m.referencedImageId,
          data: sanitizeMeasurementData(m),
        })),
      },
      qc: {
        submitStatus: reasons.length ? 'blocked' : 'ready',
        blockReasons: reasons,
      },
    };
  });

  const segs = (segmentationService?.getSegmentations?.() || []).map((s: any) => ({
    segmentationId: s.segmentationId || s.id,
    label: s.label,
    segmentCount: Object.keys(s.segments || {}).filter(k => Number(k) > 0).length,
  }));

  const manifest = {
    format: 'chest-ct-structured-json-debug',
    version: '1.2.0',
    exportedAt: new Date().toISOString(),
    includesRawDicom: false,
    study: {
      StudyInstanceUID: studyInstanceUID,
      SeriesInstanceUID: seriesInstanceUID,
      Modality: activeDs?.Modality || 'CT',
      SeriesDescription: activeDs?.SeriesDescription,
      numInstances: activeDs?.numInstances || activeDs?.instances?.length,
      spacing: {
        pixelSpacing: activeDs?.instance?.PixelSpacing || activeDs?.PixelSpacing || null,
        sliceThickness: activeDs?.instance?.SliceThickness || activeDs?.SliceThickness || null,
        spacingBetweenSlices:
          activeDs?.instance?.SpacingBetweenSlices || activeDs?.SpacingBetweenSlices || null,
      },
    },
    counts: {
      nodules: nodules.length,
      measurements: measurements.length,
      segmentations: segs.length,
      ready: nodules.filter(n => n.qc.submitStatus === 'ready').length,
      blocked: nodules.filter(n => n.qc.submitStatus === 'blocked').length,
    },
  };

  return {
    manifest,
    annotations: {
      nodules,
      segmentations: segs,
    },
  };
}

function sanitizeMeasurementData(m: any) {
  const data = m.data || {};
  return {
    length: data.length ?? m.length,
    longestDiameter: data.longestDiameter ?? m.longestDiameter,
    shortestDiameter: data.shortestDiameter ?? m.shortestDiameter,
    area: data.area ?? m.area,
    mean: data.mean,
    cachedStats: data.cachedStats
      ? {
          mean: data.cachedStats.mean,
          max: data.cachedStats.max,
          min: data.cachedStats.min,
          area: data.cachedStats.area,
        }
      : undefined,
  };
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportChestCtPackage(services: any) {
  const pkg = buildExportPackage(services);
  const uid = (pkg.manifest.study.StudyInstanceUID || 'study').toString().slice(-12);
  const filename = `chest-ct-export_${uid}_${Date.now()}.json`;
  downloadJson(filename, pkg);
  return { filename, counts: pkg.manifest.counts };
}
