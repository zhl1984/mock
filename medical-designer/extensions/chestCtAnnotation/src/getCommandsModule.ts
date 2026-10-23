import { computeMaskStats } from './utils/maskStats';
import {
  bindMeasurementToObject,
  createNoduleObject,
  deleteNoduleObject,
  listObjectMembers,
  listNoduleSummaries,
  markObjectHasMask,
  setChestMeta,
  refreshGuideForObject,
} from './utils/noduleObject';
import { exportChestCtPackage } from './utils/exportPackage';
import { copyMeasurementToAdjacentSlice } from './utils/copyMeasurementToAdjacentSlice';
import {
  clearAllShells,
  createShellNodule,
  getActiveObjectId,
  getShell,
  releaseFocusHold,
  setActiveObjectId,
  patchShellAttrs,
} from './utils/activeNoduleStore';
import { getLabelDef, type LabelId } from './panels/chestCtSchema';

function activateTool(commandsManager: any, servicesManager: any, toolName: string) {
  const toolGroupService = servicesManager?.services?.toolGroupService;
  const ids: string[] = toolGroupService?.getToolGroupIds?.() || [];
  try {
    commandsManager?.runCommand?.('setToolActiveToolbar', {
      toolName,
      toolGroupIds: ids.length ? ids : undefined,
    });
  } catch {
    /* fall through */
  }
  if (ids.length) {
    for (const toolGroupId of ids) {
      try {
        commandsManager?.runCommand?.('setToolActive', { toolName, toolGroupId });
      } catch {
        /* ignore */
      }
    }
  } else {
    try {
      commandsManager?.runCommand?.('setToolActive', { toolName });
    } catch {
      /* ignore */
    }
  }
}

/** 确保当前肺结节拥有独立的三维掩膜段。 */
async function ensureLabelmapSegmentation(servicesManager: any, commandsManager: any) {
  const { segmentationService, measurementService, viewportGridService, uiNotificationService } =
    servicesManager.services;
  const objectId = getActiveObjectId();
  if (!objectId) return false;

  const viewportId =
    viewportGridService?.getActiveViewportId?.() ||
    viewportGridService?.getState?.()?.activeViewportId;
  if (!viewportId) {
    uiNotificationService?.show?.({
      title: '无法绘制掩膜',
      message: '请先打开 CT 影像视口',
      type: 'warning',
    });
    return false;
  }

  const shell = getShell(objectId);
  const assignedSegmentationId = shell?.attrs?.segmentationId;
  const assignedSegmentIndex = Number(shell?.attrs?.segmentIndex || 0);
  if (assignedSegmentationId && assignedSegmentIndex > 0) {
    segmentationService.setActiveSegmentation?.(viewportId, assignedSegmentationId);
    segmentationService.setActiveSegment?.(assignedSegmentationId, assignedSegmentIndex);
    return true;
  }

  try {
    let segs = segmentationService?.getSegmentations?.() || [];
    let segmentationId: string;
    let segmentIndex: number;
    if (!segs.length) {
      await commandsManager.runCommand('createLabelmapForViewport', {
        viewportId,
        options: {
          label: '肺结节三维掩膜',
          createInitialSegment: true,
        },
      });
      segs = segmentationService?.getSegmentations?.() || [];
      const seg = segs[0];
      segmentationId = seg?.segmentationId || seg?.id;
      segmentIndex = segmentationService.getActiveSegment?.(viewportId)?.segmentIndex || 1;
    } else {
      const seg = segs[0];
      segmentationId = seg?.segmentationId || seg?.id;
      segmentIndex = segmentationService.getNextAvailableSegmentIndex(segmentationId);
      segmentationService.addSegment(segmentationId, {
        segmentIndex,
        label: shell?.name || `肺结节 ${segmentIndex}`,
        active: true,
      });
      segmentationService.setActiveSegmentation?.(viewportId, segmentationId);
      segmentationService.setActiveSegment?.(segmentationId, segmentIndex);
    }
    if (!segmentationId || !segmentIndex) throw new Error('未能创建独立掩膜段');
    // 只记录当前对象占用的掩膜段；真正开始绘制后由分割变更事件标记 hasMask。
    patchShellAttrs(objectId, { segmentationId, segmentIndex } as any);
    return true;
  } catch (e: any) {
    uiNotificationService?.show?.({
      title: '创建分割失败',
      message: e?.message || String(e),
      type: 'error',
    });
    return false;
  }
}

/** 确保有三维掩膜分割，并激活圆形画刷。 */
async function startMaskBrush(servicesManager: any, commandsManager: any, toolName = 'ThresholdCircularBrushDynamic') {
  const { uiNotificationService } = servicesManager.services;
  if (!getActiveObjectId()) {
    uiNotificationService?.show?.({
      title: '请先画定位框',
      message: '在主视口画一个定位框，系统会自动创建肺结节对象后才能勾画掩膜。',
      type: 'warning',
      duration: 3500,
    });
    return false;
  }
  const ok = await ensureLabelmapSegmentation(servicesManager, commandsManager);
  if (!ok) return false;

  // 小结节优先使用动态阈值圆形画刷，按局部 CT 值扩展，普通画刷用于精修。
  try {
    await commandsManager.runCommand('setBrushSize', { value: 2.5 });
  } catch {
    /* 旧配置没有该命令时仍可继续激活工具 */
  }
  activateTool(commandsManager, servicesManager, toolName);
  uiNotificationService?.show?.({
    title: toolName === 'CircularBrush' ? '精细修补已就绪' : '智能勾画已就绪',
    message: toolName === 'CircularBrush'
      ? '用小画刷补齐或修正边缘；滚轮切层继续修补。'
      : '在结节内部点按或拖动，系统按局部 CT 值扩展；边缘可再用精细修补。',
    type: 'success',
    duration: 4500,
  });
  return true;
}

function clearMeasurementSelection(measurementService: any) {
  const list = measurementService?.getMeasurements?.() ?? [];
  for (const m of list) {
    if (m?.isSelected && m?.uid) {
      try {
        measurementService.setMeasurementSelected(m.uid, false);
      } catch {
        m.isSelected = false;
      }
    }
  }
}

function getCommandsModule({ servicesManager, commandsManager }) {
  const actions = {
    /** 一键涂 mask：无分割则创建，再激活 CircularBrush */
    startChestCtMaskBrush: async () => {
      return startMaskBrush(servicesManager, commandsManager);
    },

    startChestCtMaskRefine: async () => {
      return startMaskBrush(servicesManager, commandsManager, 'CircularBrush');
    },

    syncMaskStatsToSelected: async () => {
      const { measurementService, segmentationService, viewportGridService, uiNotificationService } =
        servicesManager.services;

      const activeId = getActiveObjectId();
      const list = measurementService.getMeasurements?.() ?? [];
      const selected =
        (activeId &&
          list.find((m: any) => m.isSelected && m?.metadata?.chestCt?.objectId === activeId)) ||
        list.find((m: any) => m.isSelected) ||
        (activeId ? listObjectMembers(measurementService, activeId)[0] : null) ||
        list[list.length - 1];

      if (!selected && !activeId) {
        uiNotificationService?.show?.({
          title: '无法计算',
          message: '请先选中结节或测量',
          type: 'warning',
        });
        return;
      }

      const result = await computeMaskStats({ segmentationService, viewportGridService });
      if (result.error) {
        uiNotificationService?.show?.({
          title: '掩膜统计失败',
          message: result.error,
          type: 'error',
          duration: 5000,
        });
        return result;
      }

      const patch = {
        volumeCm3: result.volumeCm3,
        meanHu: result.meanHu,
        maxHu: result.maxHu,
        minHu: result.minHu,
        segmentationId: result.segmentationId,
        segmentIndex: result.segmentIndex,
        hasMask: true,
      };

      const objectId = activeId || selected?.metadata?.chestCt?.objectId;
      if (objectId) {
        markObjectHasMask({
          measurementService,
          objectId,
          segmentationId: result.segmentationId,
          segmentIndex: result.segmentIndex,
        });
        const members = listObjectMembers(measurementService, objectId);
        if (members.length) {
          for (const m of members) {
            setChestMeta(measurementService, m.uid, patch);
          }
        } else if (selected) {
          setChestMeta(measurementService, selected.uid, { ...patch, objectId });
        }
        refreshGuideForObject(measurementService, objectId);
      } else if (selected) {
        setChestMeta(measurementService, selected.uid, patch);
      }

      uiNotificationService?.show?.({
        title: '已从掩膜计算',
        message: `体积 ${result.volumeCm3 ?? '-'} cm³，均值 ${result.meanHu ?? '-'} HU`,
        type: 'success',
        duration: 4000,
      });
      return result;
    },

    /** 始终新建空结节 + 激活矩形（淋巴结也先画框） */
    createChestCtNoduleObject: ({ labelId = 'L01' }: { labelId?: LabelId } = {}) => {
      const { measurementService, uiNotificationService } = servicesManager.services;
      clearMeasurementSelection(measurementService);
      const shell = createShellNodule(labelId);
      const def = getLabelDef(labelId);
      uiNotificationService?.show?.({
        title: `已创建${def.name}`,
        message: `${shell.name}：请画矩形定位，后续测量会自动归入`,
        type: 'success',
        duration: 3200,
      });
      activateTool(commandsManager, servicesManager, 'RectangleROI');
      return { objectId: shell.objectId };
    },

    createChestCtLymphNodeObject: () => {
      return actions.createChestCtNoduleObject({ labelId: 'L06' });
    },

    wrapSelectedAsChestCtNodule: ({ labelId = 'L01' }: { labelId?: LabelId } = {}) => {
      const { measurementService, uiNotificationService } = servicesManager.services;
      const list = measurementService.getMeasurements?.() ?? [];
      const selected = list.find((m: any) => m.isSelected) || list[list.length - 1];
      if (!selected) {
        uiNotificationService?.show?.({
          title: '无法创建',
          message: '请先选中一条测量',
          type: 'warning',
        });
        return;
      }
      createNoduleObject({ measurementService, measurementUID: selected.uid, labelId });
      const objectId = measurementService.getMeasurement(selected.uid)?.metadata?.chestCt?.objectId;
      if (objectId) setActiveObjectId(objectId, undefined, { holdFocus: false });
      uiNotificationService?.show?.({
        title: '已创建结节对象',
        message: `${getShell(objectId || '')?.name || objectId}`,
        type: 'success',
      });
      return { objectId };
    },

    setActiveChestCtNodule: ({ objectId }: { objectId: string }) => {
      const { measurementService, uiNotificationService } = servicesManager.services;
      if (!objectId) return;
      const summary = listNoduleSummaries(measurementService).find(n => n.objectId === objectId);
      const hasGeom = (summary?.memberCount || 0) > 0;
      clearMeasurementSelection(measurementService);
      setActiveObjectId(objectId, summary?.guideStep, { holdFocus: !hasGeom });
      if (summary?.primaryUID) {
        try {
          measurementService.setMeasurementSelected(summary.primaryUID, true);
        } catch {
          /* ignore */
        }
      }
      refreshGuideForObject(measurementService, objectId);
      uiNotificationService?.show?.({
        title: '当前结节',
        message: getShell(objectId)?.name || objectId,
        type: 'info',
        duration: 1600,
      });
      return summary;
    },

    bindToChestCtNoduleObject: ({ objectId }: { objectId?: string } = {}) => {
      const { measurementService, uiNotificationService } = servicesManager.services;
      const list = measurementService.getMeasurements?.() ?? [];
      const selected = list.find((m: any) => m.isSelected) || list[list.length - 1];
      if (!selected) {
        uiNotificationService?.show?.({ title: '无法绑定', message: '请先选中一条测量', type: 'warning' });
        return;
      }
      let targetId = objectId || getActiveObjectId();
      if (!targetId) {
        createNoduleObject({ measurementService, measurementUID: selected.uid });
        const oid = measurementService.getMeasurement(selected.uid)?.metadata?.chestCt?.objectId;
        if (oid) setActiveObjectId(oid, undefined, { holdFocus: false });
        return;
      }
      const shell = getShell(targetId);
      const summary = bindMeasurementToObject({
        measurementService,
        measurementUID: selected.uid,
        objectId: targetId,
        labelId: shell?.labelId,
      });
      setActiveObjectId(targetId, undefined, { holdFocus: false });
      releaseFocusHold();
      uiNotificationService?.show?.({
        title: '已绑定到结节',
        message: `${shell?.name || targetId} · 定位框:${summary?.hasBbox ? '✓' : '×'} 双径:${summary?.hasRecist ? '✓' : '×'} 掩膜:${summary?.hasMask ? '✓' : '×'}`,
        type: 'success',
      });
    },

    /** 删除当前/指定结节对象（测量+壳） */
    deleteChestCtNoduleObject: ({ objectId }: { objectId?: string } = {}) => {
      const { measurementService, segmentationService, uiNotificationService } = servicesManager.services;
      const targetId = objectId || getActiveObjectId();
      if (!targetId) {
        uiNotificationService?.show?.({
          title: '无法删除',
          message: '没有选中的标注对象',
          type: 'warning',
        });
        return;
      }
      const shell = getShell(targetId);
      const name = shell?.name || targetId;
      const members = listObjectMembers(measurementService, targetId);
      const maskMeta = members
        .map((m: any) => m?.metadata?.chestCt)
        .find((meta: any) => meta?.segmentationId && meta?.segmentIndex) || shell?.attrs;
      if (maskMeta?.segmentationId && maskMeta?.segmentIndex) {
        try {
          segmentationService?.removeSegment?.(
            maskMeta.segmentationId,
            Number(maskMeta.segmentIndex)
          );
        } catch {
          /* 对象几何仍继续删除，避免残留不可操作对象 */
        }
      }
      const { removed } = deleteNoduleObject({ measurementService, objectId: targetId });
      const remain = listNoduleSummaries(measurementService);
      if (remain.length) {
        setActiveObjectId(remain[remain.length - 1].objectId, undefined, {
          holdFocus: remain[remain.length - 1].memberCount === 0,
        });
      } else {
        setActiveObjectId(null, undefined, { holdFocus: false });
      }
      uiNotificationService?.show?.({
        title: '已删除标注对象',
        message: `${name}（移除关联标注 ${removed} 条）`,
        type: 'info',
        duration: 2800,
      });
      return { objectId: targetId, removed };
    },

    /** Mode 进入时清空壳状态（测量由 basicOnModeEnter 清理） */
    resetChestCtNoduleStore: () => {
      clearAllShells();
    },

    /** 橡皮：仅允许在当前肺结节对象上编辑已有分割 */
    startChestCtMaskEraser: async () => {
      const { uiNotificationService } = servicesManager.services;
      if (!getActiveObjectId()) {
        uiNotificationService?.show?.({
          title: '请先画定位框',
          message: '请先创建肺结节对象，再擦除掩膜区域。',
          type: 'warning',
          duration: 3500,
        });
        return false;
      }
      const ok = await ensureLabelmapSegmentation(servicesManager, commandsManager);
      if (!ok) return false;
      activateTool(commandsManager, servicesManager, 'CircularEraser');
      uiNotificationService?.show?.({
        title: '橡皮已就绪',
        message: '在涂色区域按住左键擦除',
        type: 'info',
        duration: 3000,
      });
      return true;
    },

    /**
     * 复制选中画框/径到相邻层。
     * options.direction: -1 上一层，+1 下一层
     */
    copyChestCtMeasurementAdjacent: async ({ direction = 1 } = {}) => {
      const { measurementService, uiNotificationService } = servicesManager.services;
      const dir = direction < 0 ? -1 : 1;
      const result = copyMeasurementToAdjacentSlice({
        servicesManager,
        commandsManager,
        direction: dir as 1 | -1,
        preferredObjectId: getActiveObjectId(),
      });

      if (!result.ok) {
        uiNotificationService?.show?.({
          title: '无法跨层复制',
          message: result.message,
          type: 'warning',
          duration: 3500,
        });
        return result;
      }

      // 等 MeasurementService 吃到新 annotation 后再绑定
      await new Promise(r => setTimeout(r, 80));
      const activeId = getActiveObjectId();
      if (result.newUid && activeId) {
        try {
          bindMeasurementToObject({
            measurementService,
            measurementUID: result.newUid,
            objectId: activeId,
            labelId: getShell(activeId)?.labelId,
          });
        } catch {
          /* autoBind 也可能已处理 */
        }
      }

      uiNotificationService?.show?.({
        title: dir < 0 ? '已复制到上一层' : '已复制到下一层',
        message: result.message,
        type: 'success',
        duration: 2800,
      });
      return result;
    },

    exportChestCtAnnotationPackage: () => {
      const { uiNotificationService, ...rest } = servicesManager.services;
      try {
        const { filename, counts } = exportChestCtPackage(rest);
        uiNotificationService?.show?.({
          title: '结构化JSON导出成功',
          message: `${filename}（结节 ${counts.nodules}，可提交 ${counts.ready}，阻断 ${counts.blocked}）`,
          type: 'success',
          duration: 5000,
        });
      } catch (e: any) {
        uiNotificationService?.show?.({
          title: '导出失败',
          message: e?.message || String(e),
          type: 'error',
        });
      }
    },
  };

  return {
    actions,
    definitions: {
      startChestCtMaskBrush: { commandFn: actions.startChestCtMaskBrush },
      startChestCtMaskRefine: { commandFn: actions.startChestCtMaskRefine },
      startChestCtMaskEraser: { commandFn: actions.startChestCtMaskEraser },
      copyChestCtMeasurementAdjacent: { commandFn: actions.copyChestCtMeasurementAdjacent },
      syncMaskStatsToSelected: { commandFn: actions.syncMaskStatsToSelected },
      createChestCtNoduleObject: { commandFn: actions.createChestCtNoduleObject },
      createChestCtLymphNodeObject: { commandFn: actions.createChestCtLymphNodeObject },
      wrapSelectedAsChestCtNodule: { commandFn: actions.wrapSelectedAsChestCtNodule },
      setActiveChestCtNodule: { commandFn: actions.setActiveChestCtNodule },
      bindToChestCtNoduleObject: { commandFn: actions.bindToChestCtNoduleObject },
      deleteChestCtNoduleObject: { commandFn: actions.deleteChestCtNoduleObject },
      resetChestCtNoduleStore: { commandFn: actions.resetChestCtNoduleStore },
      exportChestCtAnnotationPackage: { commandFn: actions.exportChestCtAnnotationPackage },
    },
    defaultContext: 'CORNERSTONE',
  };
}

export default getCommandsModule;
