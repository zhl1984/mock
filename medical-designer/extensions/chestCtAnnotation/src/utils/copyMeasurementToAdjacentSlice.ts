import { utilities as csUtilities } from '@cornerstonejs/core';
import {
  annotation,
  RectangleROITool,
  EllipticalROITool,
  CircleROITool,
  BidirectionalTool,
  LengthTool,
} from '@cornerstonejs/tools';
import { getChestMeta } from './noduleObject';

const COPYABLE_TOOLS = new Set([
  'RectangleROI',
  'EllipticalROI',
  'CircleROI',
  'Bidirectional',
  'Length',
]);

function imageIdIndex(imageIds: string[], imageId?: string): number {
  if (!imageId || !imageIds?.length) return -1;
  const direct = imageIds.indexOf(imageId);
  if (direct >= 0) return direct;
  try {
    const uri = csUtilities.imageIdToURI(imageId);
    return imageIds.findIndex(id => csUtilities.imageIdToURI(id) === uri);
  } catch {
    return -1;
  }
}

function projectPoints(points: number[][], srcImageId: string, targetImageId: string): number[][] {
  if (!points?.length) return [];
  if (!srcImageId || !targetImageId || srcImageId === targetImageId) {
    return points.map(p => [...p]);
  }
  return points.map(p => {
    try {
      const imageCoords = csUtilities.worldToImageCoords(srcImageId, p as [number, number, number]);
      if (!imageCoords) return [...p];
      const world = csUtilities.imageToWorldCoords(
        targetImageId,
        imageCoords as [number, number]
      );
      return world ? [...world] : [...p];
    } catch {
      return [...p];
    }
  });
}

function pickSourceMeasurement(measurementService: any, preferredObjectId?: string | null) {
  const list = measurementService?.getMeasurements?.() ?? [];
  const selected = list.find((m: any) => m.isSelected && COPYABLE_TOOLS.has(m.toolName));
  if (selected) return selected;

  if (preferredObjectId) {
    const members = list.filter(
      (m: any) =>
        getChestMeta(m).objectId === preferredObjectId && COPYABLE_TOOLS.has(m.toolName)
    );
    // 优先框，再径
    const bbox = members.find((m: any) =>
      /^(RectangleROI|EllipticalROI|CircleROI)$/i.test(m.toolName)
    );
    if (bbox) return bbox;
    if (members.length) return members[members.length - 1];
  }

  return list.filter((m: any) => COPYABLE_TOOLS.has(m.toolName)).slice(-1)[0] || null;
}

function hydrateClone({
  toolName,
  viewportId,
  points,
  targetImageId,
  annotationUID,
}: {
  toolName: string;
  viewportId: string;
  points: number[][];
  targetImageId: string;
  annotationUID: string;
}) {
  const options = { referencedImageId: targetImageId, annotationUID };
  if (toolName === 'Bidirectional') {
    if (points.length < 4) return null;
    return BidirectionalTool.hydrate(
      viewportId,
      [
        [points[0], points[1]],
        [points[2], points[3]],
      ] as any,
      options
    );
  }
  if (toolName === 'Length') {
    return LengthTool.hydrate(viewportId, points as any, options);
  }
  if (toolName === 'EllipticalROI') {
    return EllipticalROITool.hydrate(viewportId, points as any, options);
  }
  if (toolName === 'CircleROI') {
    return CircleROITool.hydrate(viewportId, points as any, options);
  }
  return RectangleROITool.hydrate(viewportId, points as any, options);
}

/**
 * 把选中的框/径测量投影复制到上一层或下一层，并跳转到目标层。
 * direction: -1 上一层，+1 下一层（按 stack imageIds 顺序）
 */
export function copyMeasurementToAdjacentSlice({
  servicesManager,
  commandsManager,
  direction,
  preferredObjectId,
}: {
  servicesManager: any;
  commandsManager: any;
  direction: 1 | -1;
  preferredObjectId?: string | null;
}): { ok: boolean; message: string; newUid?: string; targetIndex?: number } {
  const {
    measurementService,
    viewportGridService,
    cornerstoneViewportService,
  } = servicesManager.services;

  const source = pickSourceMeasurement(measurementService, preferredObjectId);
  if (!source) {
    return { ok: false, message: '请先选中要复制的画框或双向测量' };
  }
  if (!COPYABLE_TOOLS.has(source.toolName)) {
    return { ok: false, message: `暂不支持复制工具：${source.toolName}` };
  }

  const viewportId =
    viewportGridService?.getActiveViewportId?.() ||
    viewportGridService?.getState?.()?.activeViewportId;
  const viewport =
    cornerstoneViewportService?.getCornerstoneViewport?.(viewportId) ||
    cornerstoneViewportService?.getViewport?.(viewportId);
  if (!viewport?.getImageIds) {
    return { ok: false, message: '无法获取当前视口影像栈' };
  }

  const imageIds: string[] = viewport.getImageIds() || [];
  if (imageIds.length < 2) {
    return { ok: false, message: '当前序列只有一层，无法跨层复制' };
  }

  const srcImageId = source.referencedImageId || viewport.getCurrentImageId?.();
  let srcIndex = imageIdIndex(imageIds, srcImageId);
  if (srcIndex < 0) {
    srcIndex = viewport.getCurrentImageIdIndex?.() ?? 0;
  }
  const targetIndex = srcIndex + direction;
  if (targetIndex < 0 || targetIndex >= imageIds.length) {
    return {
      ok: false,
      message: direction < 0 ? '已经是第一层，无法再往上复制' : '已经是最后一层，无法再往下复制',
    };
  }

  const targetImageId = imageIds[targetIndex];
  const ann = annotation.state.getAnnotation(source.uid);
  const rawPoints: number[][] =
    ann?.data?.handles?.points ||
    source.points ||
    source.data?.handles?.points ||
    [];
  if (!rawPoints.length) {
    return { ok: false, message: '源测量没有可用坐标点' };
  }

  const projected = projectPoints(rawPoints, srcImageId || imageIds[srcIndex], targetImageId);
  const newUid = csUtilities.uuidv4();

  hydrateClone({
    toolName: source.toolName,
    viewportId,
    points: projected,
    targetImageId,
    annotationUID: newUid,
  });

  const created = annotation.state.getAnnotation(newUid);
  if (!created) {
    return { ok: false, message: '复制失败：未能创建新标注' };
  }

  created.invalidated = true;
  if (source.label || ann?.data?.label) {
    created.data.label = source.label || ann.data.label;
  }

  try {
    commandsManager.runCommand('jumpToImage', { imageIndex: targetIndex });
  } catch {
    try {
      commandsManager.runCommand(direction > 0 ? 'nextImage' : 'previousImage');
    } catch {
      /* ignore */
    }
  }

  // 稍等 MeasurementService 同步；调用方也会显式 bind
  return {
    ok: true,
    message: `已复制到第 ${targetIndex + 1}/${imageIds.length} 层`,
    newUid,
    targetIndex,
  };
}
