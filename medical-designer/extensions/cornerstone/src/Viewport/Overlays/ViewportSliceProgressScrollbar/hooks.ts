import { useEffect, useRef, useState } from 'react';
import { cache as cornerstoneCache, Enums, eventTarget, utilities } from '@cornerstonejs/core';
import { useByteArray } from '@ohif/ui-next';
import { isVolume3DViewportType } from '../../../utils/getLegacyViewportType';
import { getSliceEventName, getViewportSliceCount } from '../../../utils/viewportDataShape';
import { getImageIdFromCacheEvent, getImageIndexFromEvent, isProgressFullMode } from './helpers';
import { ImageSliceData, ViewportData } from './types';

export function useProgressScrollbarMode({
  viewportData,
  viewportId,
  element,
  cornerstoneViewportService,
}: {
  viewportData: ViewportData;
  viewportId: string;
  element: HTMLElement;
  cornerstoneViewportService: AppTypes.CornerstoneViewportService;
}) {
  const [isFullMode, setIsFullMode] = useState(false);
  const lastViewPlaneNormalRef = useRef<number[] | null>(null);

  /**
   * Tracks whether this viewport should render full progress UI (stack or acquisition-plane
   * orthographic volume) versus minimal UI. We compute once on setup and recompute on each
   * CAMERA_MODIFIED event so stack->MPR transitions and acquisition-plane changes are reflected
   * immediately.
   */
  useEffect(() => {
    if (!viewportData) {
      return;
    }

    const updateMode = () => {
      const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
      const viewportImageData = viewport?.getImageData?.();
      const nextViewPlaneNormal = viewport?.getCamera?.()?.viewPlaneNormal as number[] | undefined;
      // Do not update the lastViewPlaneNormalRef until we have a valid viewportImageData.
      // Without viewportImageData, the viewport is not fully initialized and the isAcquisitionPlane
      // check will not be accurate.
      if (viewportImageData && nextViewPlaneNormal) {
        lastViewPlaneNormalRef.current = [...nextViewPlaneNormal];
      }
      const nextMode = isProgressFullMode(viewportData, viewport);
      setIsFullMode(prevMode => (prevMode === nextMode ? prevMode : nextMode));
    };

    updateMode();

    const onCameraModified = () => {
      const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
      const nextViewPlaneNormal = viewport?.getCamera?.()?.viewPlaneNormal as number[] | undefined;
      const previousViewPlaneNormal = lastViewPlaneNormalRef.current;

      // Ignore camera updates that keep the same orientation (pan/zoom/scroll).
      if (nextViewPlaneNormal && previousViewPlaneNormal) {
        if (utilities.isEqual(nextViewPlaneNormal, previousViewPlaneNormal)) {
          return;
        }
      }

      updateMode();
    };
    element.addEventListener(Enums.Events.CAMERA_MODIFIED, onCameraModified);

    return () => {
      element.removeEventListener(Enums.Events.CAMERA_MODIFIED, onCameraModified);
    };
  }, [viewportData, viewportId, cornerstoneViewportService, element]);

  return isFullMode;
}

export function useViewportSliceSync({
  viewportData,
  viewportId,
  element,
  cornerstoneViewportService,
  setImageSliceData,
}: {
  viewportData: ViewportData;
  viewportId: string;
  element: HTMLElement;
  cornerstoneViewportService: AppTypes.CornerstoneViewportService;
  setImageSliceData: (data: ImageSliceData) => void;
}) {
  /**
   * Keeps shared slice state in sync: first initialize from the live viewport snapshot, then
   * subscribe to navigation/render events for incremental updates while users scroll.
   */
  useEffect(() => {
    if (!viewportData) {
      return;
    }

    // Last values we pushed, so re-seeding on camera changes does not churn React
    // state on pure pan/zoom (which keep the slice geometry unchanged).
    const lastSlice = { imageIndex: -1, numberOfSlices: -1 };

    const pushSliceData = (imageIndex: number, numberOfSlices: number) => {
      if (imageIndex === lastSlice.imageIndex && numberOfSlices === lastSlice.numberOfSlices) {
        return;
      }
      lastSlice.imageIndex = imageIndex;
      lastSlice.numberOfSlices = numberOfSlices;
      setImageSliceData({ imageIndex, numberOfSlices });
    };

    // Seeds the shared slice state from the live viewport. Re-run on the initial
    // effect and on camera/orientation changes (below).
    const syncFromViewport = () => {
      const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
      if (!viewport || isVolume3DViewportType(viewport)) {
        return;
      }
      try {
        const currentImageIndex = viewport.getCurrentImageIdIndex();
        const currentNumberOfSlices = getViewportSliceCount(viewportData, viewport);

        pushSliceData(currentImageIndex, currentNumberOfSlices);
      } catch (error) {
        console.warn(error);
      }
    };

    syncFromViewport();

    // A post-mount camera carry (e.g. the layout-selector MPR protocol restoring
    // the prior stack slice onto the freshly-mounted volume viewport) moves the
    // camera and fires its slice events synchronously during the mount — before
    // these listeners attach and around the initial seed above — so the scrollbar
    // can latch the mount-time index instead of the carried slice. Re-seed once on
    // the next frame, after the mount+carry settles; pushSliceData makes it a
    // no-op when nothing changed (no churn/flicker).
    const reseedRaf = requestAnimationFrame(syncFromViewport);

    const eventId = getSliceEventName(viewportData);

    const updateIndex = event => {
      const viewport = cornerstoneViewportService.getCornerstoneViewport(viewportId);
      if (!viewport || isVolume3DViewportType(viewport)) {
        return;
      }

      const nextImageIndex = getImageIndexFromEvent(event);
      if (nextImageIndex == null) {
        return;
      }
      const nextNumberOfSlices = viewport.getNumberOfSlices();

      pushSliceData(nextImageIndex, nextNumberOfSlices);
    };

    element.addEventListener(eventId, updateIndex);
    // Native ("next") viewports keep the same viewportData across a stack->volume
    // transition or an orientation change, so this effect does not re-run and the
    // slice-navigation event above may not fire until the first scroll, leaving the
    // scrollbar unseeded (or stale, with a now-wrong slice count). CAMERA_MODIFIED
    // fires on those orientation/geometry changes, so re-seed from the viewport
    // then; the pushSliceData guard makes pan/zoom (same geometry) a no-op.
    element.addEventListener(Enums.Events.CAMERA_MODIFIED, syncFromViewport);

    return () => {
      cancelAnimationFrame(reseedRaf);
      element.removeEventListener(eventId, updateIndex);
      element.removeEventListener(Enums.Events.CAMERA_MODIFIED, syncFromViewport);
    };
  }, [viewportData, element, viewportId, cornerstoneViewportService, setImageSliceData]);
}

export function useLoadedSliceBytes({
  isFullMode,
  numberOfSlices,
  viewportData,
  imageIds,
  imageIdToIndex,
  loadedBatchIntervalMs,
}: {
  isFullMode: boolean;
  numberOfSlices: number;
  viewportData: ViewportData;
  imageIds: string[];
  imageIdToIndex: Map<string, number>;
  loadedBatchIntervalMs: number;
}) {
  const loadedState = useByteArray(numberOfSlices || 0, loadedBatchIntervalMs);
  const {
    resetWith: resetLoaded,
    setByte: setLoadedByte,
    clearByte: clearLoadedByte,
  } = loadedState;

  /**
   * Keeps the loaded byte array in sync with Cornerstone cache: seed from cache whenever stack /
   * mode / slice count changes, then subscribe so cache add/remove updates stay incremental.
   * Seeding runs immediately before registering listeners in the same effect.
   */
  useEffect(() => {
    if (isFullMode && numberOfSlices) {
      resetLoaded(bytes => {
        for (let i = 0; i < bytes.length; i++) {
          const imageId = imageIds[i];
          if (imageId && cornerstoneCache.isLoaded(imageId)) {
            bytes[i] = 1;
          }
        }
      });
    }

    if (!isFullMode || !viewportData) {
      return;
    }

    const markLoaded = event => {
      const imageId = getImageIdFromCacheEvent(event);
      if (!imageId) {
        return;
      }
      const index = imageIdToIndex.get(imageId);
      if (index !== undefined) {
        setLoadedByte(index);
      }
    };

    const markRemoved = event => {
      const imageId = getImageIdFromCacheEvent(event);
      if (!imageId) {
        return;
      }
      const index = imageIdToIndex.get(imageId);
      if (index !== undefined) {
        clearLoadedByte(index);
      }
    };

    eventTarget.addEventListener(Enums.Events.IMAGE_CACHE_IMAGE_ADDED, markLoaded);
    eventTarget.addEventListener(Enums.Events.IMAGE_CACHE_IMAGE_REMOVED, markRemoved);

    return () => {
      eventTarget.removeEventListener(Enums.Events.IMAGE_CACHE_IMAGE_ADDED, markLoaded);
      eventTarget.removeEventListener(Enums.Events.IMAGE_CACHE_IMAGE_REMOVED, markRemoved);
    };
  }, [
    imageIds,
    isFullMode,
    numberOfSlices,
    viewportData,
    imageIdToIndex,
    resetLoaded,
    setLoadedByte,
    clearLoadedByte,
  ]);

  return loadedState;
}

export function useViewedSliceBytes({
  isFullMode,
  numberOfSlices,
  imageIndex,
  imageIds,
  imageIdToIndex,
  viewedDwellMs,
  viewedDataService,
}: {
  isFullMode: boolean;
  numberOfSlices: number;
  imageIndex: number;
  imageIds: string[];
  imageIdToIndex: Map<string, number>;
  viewedDwellMs: number;
  viewedDataService: AppTypes.ViewedDataService;
}) {
  const viewedState = useByteArray(numberOfSlices || 0);
  const { resetWith: resetViewed, setByte: setViewedByte } = viewedState;

  /**
   * Keeps the viewed byte array in sync with the global viewed-data store: seed from the store
   * whenever stack / mode / slice count changes, then subscribe so `markDataViewed` updates stay
   * incremental. Seeding runs immediately before registering the listener in the same effect.
   */
  useEffect(() => {
    if (isFullMode && numberOfSlices) {
      resetViewed(bytes => {
        for (let i = 0; i < bytes.length; i++) {
          const imageId = imageIds[i];
          if (imageId && viewedDataService?.isDataViewed(imageId)) {
            bytes[i] = 1;
          }
        }
      });
    }

    if (!viewedDataService) {
      return;
    }

    const subscription = viewedDataService.subscribeViewedDataChanges(
      ({
        viewedDataId,
        viewedDataCleared,
      }: {
        viewedDataId?: string;
        viewedDataCleared?: boolean;
      }) => {
        if (!isFullMode || !numberOfSlices) {
          return;
        }

        if (viewedDataCleared) {
          resetViewed(bytes => {
            bytes.fill(0);
          });
          return;
        }

        const index = imageIdToIndex.get(viewedDataId);
        if (index !== undefined) {
          setViewedByte(index);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, [
    imageIds,
    isFullMode,
    numberOfSlices,
    imageIdToIndex,
    resetViewed,
    setViewedByte,
    viewedDataService,
  ]);

  /**
   * Marks slices as viewed in full mode. With `viewedDwellMs === 0`, marking is immediate on
   * index change; otherwise a dwell timer is used and cleaned up on subsequent changes/unmount.
   */
  useEffect(() => {
    if (!isFullMode || !numberOfSlices) {
      return;
    }

    const markViewed = (targetIndex: number) => {
      setViewedByte(targetIndex);
      const imageId = imageIds[targetIndex];
      if (imageId) {
        viewedDataService?.markDataViewed(imageId);
      }
    };

    if (viewedDwellMs === 0) {
      markViewed(imageIndex || 0);
      return;
    }

    const timerId = window.setTimeout(() => {
      markViewed(imageIndex || 0);
    }, viewedDwellMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    isFullMode,
    numberOfSlices,
    imageIndex,
    imageIds,
    setViewedByte,
    viewedDwellMs,
    viewedDataService,
  ]);

  return viewedState;
}

const ANNOTATION_TOOL_HINT =
  /RectangleROI|EllipticalROI|CircleROI|Bidirectional|Length|PlanarFreehandROI|SplineROI|LivewireContour|ArrowAnnotate/i;

function resolveImageIndex(
  imageId: string | undefined,
  imageIdToIndex: Map<string, number>,
  imageIds: string[]
): number | undefined {
  if (!imageId) {
    return undefined;
  }
  const direct = imageIdToIndex.get(imageId);
  if (direct !== undefined) {
    return direct;
  }
  try {
    const uri = utilities.imageIdToURI(imageId);
    for (let i = 0; i < imageIds.length; i++) {
      const id = imageIds[i];
      if (!id) continue;
      try {
        if (utilities.imageIdToURI(id) === uri) {
          return i;
        }
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  // 兜底：SOPInstanceUID 子串
  const sop = imageId.split('/').pop();
  if (sop && sop.length > 8) {
    const hit = imageIds.findIndex(id => id && id.includes(sop));
    if (hit >= 0) {
      return hit;
    }
  }
  return undefined;
}

function labelmapSliceHasPaint(labelmapImageId: string): boolean {
  try {
    const img: any = cornerstoneCache.getImage(labelmapImageId);
    if (!img) {
      return false;
    }
    const voxelManager = img.voxelManager;
    if (voxelManager?.hasData?.()) {
      // 有体素管理器时：扫标量找非零（短序列很快；长序列靠 debounce）
      const scalar = voxelManager.getScalarData?.();
      if (scalar?.length) {
        for (let i = 0; i < scalar.length; i++) {
          if (scalar[i]) {
            return true;
          }
        }
        return false;
      }
    }
    const pd = img.getPixelData?.() || img.voxelManager?.getCompleteScalarDataArray?.();
    if (!pd?.length) {
      return false;
    }
    for (let i = 0; i < pd.length; i++) {
      if (pd[i]) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * 已标注层：测量（框/径等）绑定的 referencedImageId + labelmap 有涂色的层。
 * 由 customization `viewportScrollbar.showAnnotatedMarkers` 控制是否启用。
 */
export function useAnnotatedSliceBytes({
  enabled,
  numberOfSlices,
  imageIds,
  imageIdToIndex,
  measurementService,
  segmentationService,
}: {
  enabled: boolean;
  numberOfSlices: number;
  imageIds: string[];
  imageIdToIndex: Map<string, number>;
  measurementService: any;
  segmentationService?: any;
}) {
  const annotatedState = useByteArray(numberOfSlices || 0);
  const { resetWith } = annotatedState;

  useEffect(() => {
    if (!enabled || !numberOfSlices) {
      return;
    }

    let timer: number | null = null;

    const rebuild = () => {
      resetWith(bytes => {
        // 1) 测量
        const list = measurementService?.getMeasurements?.() ?? [];
        for (const m of list) {
          const toolName = m?.toolName || m?.metadata?.toolName || '';
          if (toolName && !ANNOTATION_TOOL_HINT.test(toolName)) {
            continue;
          }
          const imageId =
            m?.referencedImageId ||
            m?.metadata?.referencedImageId ||
            m?.referenceImageId ||
            m?.metadata?.referenceImageId;
          const idx = resolveImageIndex(imageId, imageIdToIndex, imageIds);
          if (idx !== undefined && idx >= 0 && idx < bytes.length) {
            bytes[idx] = 1;
          }
        }

        // 2) mask：labelmap 各层是否有非零体素
        try {
          const segs = segmentationService?.getSegmentations?.() || [];
          for (const seg of segs) {
            const segmentationId = seg?.segmentationId || seg?.id;
            if (!segmentationId) continue;
            let labelmapIds: string[] = [];
            try {
              // eslint-disable-next-line @typescript-eslint/no-var-requires
              const { segmentation: cstSeg } = require('@cornerstonejs/tools');
              labelmapIds = cstSeg.getLabelmapImageIds?.(segmentationId) || [];
            } catch {
              labelmapIds =
                seg?.representationData?.Labelmap?.imageIds ||
                seg?.representationData?.LABELMAP?.imageIds ||
                [];
            }
            if (!labelmapIds?.length) continue;

            // 常见：labelmap 与 stack 同序同长
            const n = Math.min(labelmapIds.length, bytes.length, imageIds.length || labelmapIds.length);
            for (let i = 0; i < n; i++) {
              if (bytes[i]) continue;
              if (labelmapSliceHasPaint(labelmapIds[i])) {
                bytes[i] = 1;
              }
            }
          }
        } catch {
          /* ignore mask scan errors */
        }
      });
    };

    const schedule = () => {
      if (timer != null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        timer = null;
        rebuild();
      }, 180);
    };

    rebuild();

    const unsubs: Array<{ unsubscribe?: () => void } | (() => void) | null | undefined> = [];

    if (measurementService?.subscribe && measurementService?.EVENTS) {
      const E = measurementService.EVENTS;
      [
        E.MEASUREMENT_ADDED,
        E.RAW_MEASUREMENT_ADDED,
        E.MEASUREMENT_UPDATED,
        E.MEASUREMENT_REMOVED,
        E.MEASUREMENTS_CLEARED,
      ]
        .filter(Boolean)
        .forEach(evt => {
          unsubs.push(measurementService.subscribe(evt, schedule));
        });
    }

    if (segmentationService?.subscribe && segmentationService?.EVENTS) {
      const E = segmentationService.EVENTS;
      [E.SEGMENTATION_DATA_MODIFIED, E.SEGMENTATION_MODIFIED, E.SEGMENTATION_ADDED, E.SEGMENTATION_REMOVED]
        .filter(Boolean)
        .forEach(evt => {
          unsubs.push(segmentationService.subscribe(evt, schedule));
        });
    }

    return () => {
      if (timer != null) {
        window.clearTimeout(timer);
      }
      unsubs.forEach(s => {
        if (typeof s === 'function') {
          s();
        } else {
          s?.unsubscribe?.();
        }
      });
    };
  }, [
    enabled,
    numberOfSlices,
    imageIds,
    imageIdToIndex,
    measurementService,
    segmentationService,
    resetWith,
  ]);

  return annotatedState;
}
