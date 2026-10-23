import { getActiveObjectId } from './activeNoduleStore';
import { markObjectHasMask } from './noduleObject';

let installedUnsub: (() => void) | null = null;
let lastMarkAt = 0;

/**
 * 分割数据变更时，把当前活动结节标记为已有 mask（对齐 8089 涂完即计数）。
 */
export function installMaskAutoSync({
  segmentationService,
  measurementService,
  uiNotificationService,
}: {
  segmentationService: any;
  measurementService: any;
  uiNotificationService?: any;
}): () => void {
  if (!segmentationService?.subscribe || !segmentationService?.EVENTS) {
    return () => undefined;
  }

  if (installedUnsub) {
    try {
      installedUnsub();
    } catch {
      /* ignore */
    }
    installedUnsub = null;
  }

  const mark = () => {
    const now = Date.now();
    if (now - lastMarkAt < 400) return; // 防抖
    lastMarkAt = now;
    const objectId = getActiveObjectId();
    if (!objectId || !measurementService) return;

    let segmentationId: string | undefined;
    let segmentIndex: number | undefined;
    try {
      const segs = segmentationService.getSegmentations?.() || [];
      const seg = segs[0];
      segmentationId = seg?.segmentationId || seg?.id;
      const activeSeg =
        segmentationService.getActiveSegment?.() ||
        Object.values(seg?.segments || {}).find((s: any) => s?.segmentIndex > 0);
      segmentIndex = activeSeg?.segmentIndex;
    } catch {
      /* ignore */
    }

    markObjectHasMask({
      measurementService,
      objectId,
      segmentationId,
      segmentIndex,
    });
  };

  const E = segmentationService.EVENTS;
  const events = [
    E.SEGMENTATION_DATA_MODIFIED,
    E.SEGMENTATION_MODIFIED,
  ].filter(Boolean);

  const subs = events.map((evt: string) => segmentationService.subscribe(evt, mark));

  const unsub = () => {
    subs.forEach((s: any) => s?.unsubscribe?.());
    if (installedUnsub === unsub) installedUnsub = null;
  };
  installedUnsub = unsub;
  return unsub;
}
