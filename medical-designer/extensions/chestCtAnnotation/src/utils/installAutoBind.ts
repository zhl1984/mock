import {
  bindMeasurementToObject,
  createNoduleObject,
  getChestMeta,
  isBindableTool,
  listObjectMembers,
  refreshGuideForObject,
  syncRecistDiametersToAttrs,
} from './noduleObject';
import {
  getActiveObjectId,
  getNextLabelId,
  getShell,
  releaseFocusHold,
  setActiveObjectId,
} from './activeNoduleStore';

let installedUnsub: (() => void) | null = null;

/**
 * 新测量自动归入当前活动结节；双向/长度在 UPDATED 时补写长短径。
 */
export function installAutoBindOnMeasurementAdded({
  measurementService,
  uiNotificationService,
}: {
  measurementService: any;
  uiNotificationService?: any;
}): () => void {
  if (!measurementService?.subscribe || !measurementService?.EVENTS) {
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

  const resolveMeasurement = (payload: any) => {
    const uid =
      payload?.measurement?.uid ||
      payload?.uid ||
      payload?.annotationUID ||
      (typeof payload === 'string' ? payload : null);
    if (uid && measurementService.getMeasurement) {
      return measurementService.getMeasurement(uid) || payload?.measurement || null;
    }
    return (
      payload?.measurement ||
      payload ||
      measurementService.getMeasurements?.()?.slice(-1)?.[0] ||
      null
    );
  };

  const handleAdded = (payload: any) => {
    try {
      const m = resolveMeasurement(payload);
      if (!m?.uid) return;

      // 先尝试写径（ADDED 时可能还没数值，UPDATED 会再补）
      syncRecistDiametersToAttrs(measurementService, m.uid);

      const existing = getChestMeta(m).objectId;
      if (existing) {
        setActiveObjectId(existing, undefined, { holdFocus: false });
        releaseFocusHold();
        refreshGuideForObject(measurementService, existing);
        syncRecistDiametersToAttrs(measurementService, m.uid, { force: true });
        return;
      }

      if (!isBindableTool(m.toolName)) return;

      const activeId = getActiveObjectId();
      if (!activeId) {
        // 产品主路径：先画定位框，框完成后自动生成肺结节对象。
        // 其它工具没有对象上下文时不生成孤立标注，避免后续出现无法归属的框/径。
        if (/^(RectangleROI|EllipticalROI|CircleROI)$/i.test(m.toolName || '')) {
          const labelId = getNextLabelId();
          createNoduleObject({ measurementService, measurementUID: m.uid, labelId });
          const objectId = measurementService.getMeasurement?.(m.uid)?.metadata?.chestCt?.objectId;
          if (objectId) {
            setActiveObjectId(objectId, undefined, { holdFocus: false });
            releaseFocusHold();
            refreshGuideForObject(measurementService, objectId);
            uiNotificationService?.show?.({
              title: labelId === 'L06' ? '已创建纵隔淋巴结对象' : '已创建肺结节对象',
              message: labelId === 'L06'
                ? '定位框已归入当前对象，请继续完成短径测量和分区填写。'
                : '定位框已归入当前对象，可继续勾画掩膜和完成双径测量。',
              type: 'success',
              duration: 2600,
            });
          }
        }
        return;
      }

      // 一个对象只对应一个定位框；当前对象已有定位框时，新的矩形代表同层另一个结节。
      if (/^(RectangleROI|EllipticalROI|CircleROI)$/i.test(m.toolName || '')) {
        const activeMembers = listObjectMembers(measurementService, activeId);
        const activeHasBbox = activeMembers.some((x: any) =>
          /^(RectangleROI|EllipticalROI|CircleROI)$/i.test(x.toolName || '') || getChestMeta(x).hasBbox
        );
        if (activeHasBbox) {
          const labelId = getNextLabelId();
          createNoduleObject({ measurementService, measurementUID: m.uid, labelId });
          const newObjectId = measurementService.getMeasurement?.(m.uid)?.metadata?.chestCt?.objectId;
          if (newObjectId) {
            setActiveObjectId(newObjectId, undefined, { holdFocus: false });
            refreshGuideForObject(measurementService, newObjectId);
            uiNotificationService?.show?.({
              title: labelId === 'L06' ? '已创建新的纵隔淋巴结对象' : '已创建新的肺结节对象',
              message: '新的定位框已作为独立对象保存。',
              type: 'success',
              duration: 2200,
            });
          }
          return;
        }
      }

      const shell = getShell(activeId);
      bindMeasurementToObject({
        measurementService,
        measurementUID: m.uid,
        objectId: activeId,
        labelId: shell?.labelId,
      });
      // bind 后再同步一次径（bind 时可能仍空）
      syncRecistDiametersToAttrs(measurementService, m.uid, { force: true });
      releaseFocusHold();
      setActiveObjectId(activeId, undefined, { holdFocus: false });

      const members = listObjectMembers(measurementService, activeId);
      const summary = {
        hasBbox: members.some(
          (x: any) =>
            /^(RectangleROI|EllipticalROI|CircleROI)$/i.test(x.toolName || '') ||
            getChestMeta(x).hasBbox
        ),
        hasRecist: members.some(
          (x: any) =>
            /Bidirectional|^Length$/i.test(x.toolName || '') || getChestMeta(x).hasRecist
        ),
        hasMask: members.some((x: any) => getChestMeta(x).hasMask) || !!shell?.attrs?.hasMask,
      };

      uiNotificationService?.show?.({
        title: '已自动归入结节',
        message: `${shell?.name || activeId} · 框:${summary.hasBbox ? '✓' : '×'} 径:${summary.hasRecist ? '✓' : '×'} mask:${summary.hasMask ? '✓' : '×'}`,
        type: 'success',
        duration: 2200,
      });
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[chestCt] auto-bind failed', e);
    }
  };

  /** 双向测量完成/拖动改径后补写属性 */
  const handleUpdated = (payload: any) => {
    try {
      const m = resolveMeasurement(payload);
      if (!m?.uid) return;
      if (!/Bidirectional|^Length$/i.test(m.toolName || '')) return;
      syncRecistDiametersToAttrs(measurementService, m.uid);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[chestCt] diameter sync failed', e);
    }
  };

  const subs = [
    measurementService.subscribe(measurementService.EVENTS.MEASUREMENT_ADDED, handleAdded),
  ];
  if (measurementService.EVENTS.RAW_MEASUREMENT_ADDED) {
    subs.push(
      measurementService.subscribe(measurementService.EVENTS.RAW_MEASUREMENT_ADDED, handleAdded)
    );
  }
  if (measurementService.EVENTS.MEASUREMENT_UPDATED) {
    subs.push(
      measurementService.subscribe(measurementService.EVENTS.MEASUREMENT_UPDATED, handleUpdated)
    );
  }

  const unsub = () => {
    subs.forEach((s: any) => s?.unsubscribe?.());
    if (installedUnsub === unsub) installedUnsub = null;
  };
  installedUnsub = unsub;
  return unsub;
}
