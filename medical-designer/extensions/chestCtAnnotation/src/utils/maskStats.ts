/**
 * 从当前活动分割段安全计算体积 / CT 值。
 * 大 volume 上 getStatistics 可能 OOM，必须 try/catch，且仅在用户点击时触发。
 */

export type MaskStatsResult = {
  volumeCm3?: number;
  meanHu?: number;
  maxHu?: number;
  minHu?: number;
  voxelCount?: number;
  segmentationId?: string;
  segmentIndex?: number;
  error?: string;
};

function num(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : undefined;
}

function pickStat(array: any[] | undefined, names: string[]): number | undefined {
  if (!Array.isArray(array)) return undefined;
  for (const name of names) {
    const hit = array.find(s => s?.name === name || s?.name === name.toLowerCase());
    if (hit && hit.value != null) return num(hit.value);
  }
  return undefined;
}

export async function computeMaskStats({
  segmentationService,
  viewportGridService,
}: {
  segmentationService: any;
  viewportGridService?: any;
}): Promise<MaskStatsResult> {
  if (!segmentationService) {
    return { error: '无分割服务' };
  }

  const viewportId = viewportGridService?.getActiveViewportId?.();
  let segmentation =
    (viewportId && segmentationService.getActiveSegmentation?.(viewportId)) ||
    segmentationService.getSegmentations?.()?.[0];

  if (!segmentation) {
    return { error: '请先创建并激活一个分割（标签图）' };
  }

  const segmentationId = segmentation.segmentationId || segmentation.id;
  const segment =
    segmentationService.getActiveSegment?.(viewportId) ||
    Object.values(segmentation.segments || {}).find((s: any) => s?.segmentIndex > 0);

  const segmentIndex = segment?.segmentIndex ?? 1;
  if (!segmentIndex || segmentIndex < 1) {
    return { error: '没有可用的分割段（segment）' };
  }

  try {
    // 动态导入，避免扩展强依赖；失败则提示
    const cornerstoneTools = await import('@cornerstonejs/tools');
    const getStatistics = cornerstoneTools?.utilities?.segmentation?.getStatistics;
    if (!getStatistics) {
      return { error: '当前环境不支持分割统计 API' };
    }

    const stats = await getStatistics({
      segmentationId,
      segmentIndices: [segmentIndex],
      mode: 'individual',
    });

    if (!stats) {
      return { error: '统计结果为空（可能尚未涂色）', segmentationId, segmentIndex };
    }

    // individual 模式：stats[segmentIndex] 或 stats 本身
    const segmentStats = stats[segmentIndex] || stats[String(segmentIndex)] || stats;
    const arr = segmentStats?.array;

    let volumeCm3 =
      num(segmentStats?.volume?.value) ??
      pickStat(arr, ['volume', 'Volume']) ??
      undefined;

    // 若体积单位是 mm3，转 cm3
    const volUnit = segmentStats?.volume?.unit || pickStatUnit(arr, ['volume', 'Volume']);
    if (volumeCm3 != null && /mm3|mm³/i.test(String(volUnit || ''))) {
      volumeCm3 = Math.round((volumeCm3 / 1000) * 1000) / 1000;
    } else if (volumeCm3 != null) {
      volumeCm3 = Math.round(volumeCm3 * 1000) / 1000;
    }

    const meanHu =
      pickStat(arr, ['mean', 'Mean', 'meanHU', 'average']) ?? num(segmentStats?.mean?.value);
    const maxHu = pickStat(arr, ['max', 'Max', 'maximum']) ?? num(segmentStats?.max?.value);
    const minHu = pickStat(arr, ['min', 'Min', 'minimum']) ?? num(segmentStats?.min?.value);
    const voxelCount = pickStat(arr, ['count', 'voxelCount', 'Count']);

    return {
      volumeCm3,
      meanHu: meanHu != null ? Math.round(meanHu) : undefined,
      maxHu: maxHu != null ? Math.round(maxHu) : undefined,
      minHu: minHu != null ? Math.round(minHu) : undefined,
      voxelCount,
      segmentationId,
      segmentIndex,
    };
  } catch (e: any) {
    const msg = e?.message || String(e);
    if (/Array buffer|out of memory|DataCloneError|allocation failed/i.test(msg)) {
      return {
        error: '体系统计内存不足（序列过大）。请换较小序列，或手工填写体积/CT值。',
        segmentationId,
        segmentIndex,
      };
    }
    return { error: `统计失败：${msg}`, segmentationId, segmentIndex };
  }
}

function pickStatUnit(array: any[] | undefined, names: string[]): string | undefined {
  if (!Array.isArray(array)) return undefined;
  for (const name of names) {
    const hit = array.find(s => s?.name === name || s?.name === name.toLowerCase());
    if (hit?.unit) return hit.unit;
  }
  return undefined;
}
