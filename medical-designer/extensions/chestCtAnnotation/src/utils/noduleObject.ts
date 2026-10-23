import type { ChestCtForm, LabelId } from '../panels/chestCtSchema';
import { extractDiameters, getLabelDef, validateChestCt } from '../panels/chestCtSchema';
import { annotation } from '@cornerstonejs/tools';
import {
  ensureShellFromMeta,
  getShell,
  getShellAttrs,
  listShells,
  nextGuideStep,
  patchShellAttrs,
  removeShell,
  setGuideStep,
  type GuideStep,
} from './activeNoduleStore';

export type ToolRole = 'bbox' | 'recist' | 'mask' | 'other';

const META_KEY = 'chestCt';

/** 允许自动归入当前结节的工具（避免 Angle/Probe 误绑） */
export const BINDABLE_TOOLS =
  /^(RectangleROI|EllipticalROI|CircleROI|Bidirectional|Length)$/i;

export function isBindableTool(toolName?: string): boolean {
  return !!toolName && BINDABLE_TOOLS.test(toolName);
}

export function newObjectId(): string {
  return `NOD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface NoduleSummary {
  objectId: string;
  name: string;
  labelId: LabelId;
  hasBbox: boolean;
  hasRecist: boolean;
  hasMask: boolean;
  longMm?: number;
  shortMm?: number;
  memberCount: number;
  memberUIDs: string[];
  guideStep: GuideStep;
  primaryUID?: string;
}

export function inferRole(toolName?: string): ToolRole {
  if (!toolName) return 'other';
  if (/Bidirectional/i.test(toolName)) return 'recist';
  // 不要用宽泛 /ROI/：PlanarFreehandROI 等不算 bbox
  if (/^(RectangleROI|EllipticalROI|CircleROI)$/i.test(toolName)) return 'bbox';
  if (/Brush|Eraser|Threshold|Segment/i.test(toolName)) return 'mask';
  if (/^Length$/i.test(toolName)) return 'recist'; // 淋巴结短径常用 Length
  return 'other';
}

export function getChestMeta(measurement: any): ChestCtForm {
  return { ...(measurement?.metadata?.[META_KEY] ?? {}) };
}

export function setChestMeta(measurementService: any, uid: string, patch: ChestCtForm) {
  const m = measurementService.getMeasurement(uid);
  if (!m) return null;
  const next = { ...getChestMeta(m), ...patch };
  const reasons = validateChestCt(next, m.toolName);
  next.blockReasons = reasons;
  next.submitStatus = reasons.length ? 'blocked' : 'ready';
  measurementService.update(uid, {
    ...m,
    metadata: { ...(m.metadata ?? {}), [META_KEY]: next },
  });
  return next;
}

/**
 * 从双向测量 / 长度工具解析长短径，写回 chestCt 属性。
 * 关键：ADDED 时 cachedStats 常为空，要在 UPDATED 再跑一次。
 */
export function syncRecistDiametersToAttrs(
  measurementService: any,
  measurementUID: string,
  { force = false }: { force?: boolean } = {}
): ChestCtForm | null {
  if (!measurementService || !measurementUID) return null;
  const m = measurementService.getMeasurement?.(measurementUID);
  if (!m) return null;
  const toolName = m.toolName || '';
  if (!/Bidirectional|^Length$/i.test(toolName)) return null;

  const diameters = extractDiameters(m);
  let longMm = diameters.longMm;
  let shortMm = diameters.shortMm;

  // Length：规格里淋巴结常用单径当短径
  if (/^Length$/i.test(toolName) && shortMm == null && longMm != null) {
    shortMm = longMm;
  }

  if (longMm == null && shortMm == null) return null;

  const meta = getChestMeta(m);
  const sameLong =
    longMm == null ||
    (meta.longMm != null && Math.abs(Number(meta.longMm) - longMm) < 0.05);
  const sameShort =
    shortMm == null ||
    (meta.shortMm != null && Math.abs(Number(meta.shortMm) - shortMm) < 0.05);

  if (!force && sameLong && sameShort && meta.hasRecist) {
    return meta;
  }

  const patch: ChestCtForm = { ...meta };
  if (longMm != null) patch.longMm = longMm;
  if (shortMm != null) patch.shortMm = shortMm;
  if (/Bidirectional/i.test(toolName) || /^Length$/i.test(toolName)) {
    patch.hasRecist = true;
  }
  patch.toolRole = inferRole(toolName);

  // 尚无对象：只写本条测量，面板选中即可看到
  if (!meta.objectId) {
    return setChestMeta(measurementService, measurementUID, patch);
  }

  // 有对象：同步到同组全部成员 + 壳
  patch.objectId = meta.objectId;
  patchObjectAttrs(measurementService, meta.objectId, {
    longMm: patch.longMm,
    shortMm: patch.shortMm,
    hasRecist: true,
    toolRole: patch.toolRole,
    objectId: meta.objectId,
    labelId: meta.labelId,
  });
  return getChestMeta(measurementService.getMeasurement(measurementUID));
}

export function listObjectMembers(measurementService: any, objectId: string) {
  if (!objectId) return [];
  const list = measurementService.getMeasurements?.() ?? [];
  return list.filter((m: any) => getChestMeta(m).objectId === objectId);
}

export function summarizeObjectBindings(members: any[], labelId?: LabelId) {
  let hasBbox = false;
  let hasRecist = false;
  let hasMask = false;
  let longMm: number | undefined;
  let shortMm: number | undefined;
  const links: { uid: string; toolName: string; role: ToolRole }[] = [];
  const def = getLabelDef(labelId);
  const asNum = (v: any) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
    return Number.isFinite(n) ? n : undefined;
  };

  for (const m of members) {
    const meta = getChestMeta(m);
    const role = (meta.toolRole as ToolRole) || inferRole(m.toolName);
    if (role !== 'other') {
      links.push({ uid: m.uid, toolName: m.toolName || '', role });
    }
    if (role === 'bbox' || meta.hasBbox) hasBbox = true;
    if (role === 'recist' || meta.hasRecist) hasRecist = true;
    if (role === 'mask' || meta.hasMask) hasMask = true;
    if (/Bidirectional/i.test(m.toolName || '')) {
      hasRecist = true;
      // 淋巴结：双向也可算定位
      if (def.isLymphNode) hasBbox = true;
    }
    if (/^(RectangleROI|EllipticalROI|CircleROI)$/i.test(m.toolName || '')) hasBbox = true;
    if (/^Length$/i.test(m.toolName || '') && def.isLymphNode) hasRecist = true;

    const d = extractDiameters(m);
    if (longMm == null && d.longMm != null) longMm = d.longMm;
    if (shortMm == null && d.shortMm != null) shortMm = d.shortMm;
    // Length 只有 length：当作短径
    if (shortMm == null && /^Length$/i.test(m.toolName || '') && d.longMm != null) {
      shortMm = d.longMm;
    }
    if (longMm == null) longMm = asNum(meta.longMm);
    if (shortMm == null) shortMm = asNum(meta.shortMm);
  }

  if (members.some((m: any) => getChestMeta(m).segmentationId && getChestMeta(m).segmentIndex)) {
    hasMask = true;
  }
  // 壳上也可能已标记 mask
  if (!hasMask && labelId) {
    const shell = members[0] ? getShell(getChestMeta(members[0]).objectId || '') : undefined;
    if (shell?.attrs?.hasMask) hasMask = true;
  }

  return { hasBbox, hasRecist, hasMask, links, longMm, shortMm };
}

export function bindMeasurementToObject({
  measurementService,
  measurementUID,
  objectId,
  role,
  labelId,
}: {
  measurementService: any;
  measurementUID: string;
  objectId: string;
  role?: ToolRole;
  labelId?: LabelId;
}) {
  const m = measurementService.getMeasurement(measurementUID);
  if (!m) return null;
  const shell = ensureShellFromMeta(objectId, labelId) || getShell(objectId);
  const shellAttrs = getShellAttrs(objectId);
  const inferred = role || inferRole(m.toolName);
  const diameters = extractDiameters(m);
  const lid = (labelId || shell?.labelId || shellAttrs.labelId || getChestMeta(m).labelId || 'L01') as LabelId;

  // 合并壳上已填属性，避免「先填后画」丢失
  const seed: ChestCtForm = {
    ...shellAttrs,
    objectId,
    toolRole: inferred,
    labelId: lid,
  };
  if (inferred === 'bbox') seed.hasBbox = true;
  if (inferred === 'recist') seed.hasRecist = true;
  if (inferred === 'mask') seed.hasMask = true;
  if (diameters.longMm != null) seed.longMm = diameters.longMm;
  if (diameters.shortMm != null) seed.shortMm = diameters.shortMm;
  if (/^Length$/i.test(m.toolName || '') && diameters.longMm != null && seed.shortMm == null) {
    seed.shortMm = diameters.longMm;
  }
  setChestMeta(measurementService, measurementUID, seed);

  const members = listObjectMembers(measurementService, objectId);
  // 视口标注名称由 measurement.label 控制，同一对象的所有几何统一显示对象名称。
  const objectName = shell?.name || `${getLabelDef(lid).name}`;
  for (const member of members) {
    try {
      const current = measurementService.getMeasurement?.(member.uid) || member;
      if (current.label !== objectName) {
        measurementService.update?.(member.uid, { ...current, label: objectName });
      }
      const sourceAnnotation = annotation.state.getAnnotation?.(member.uid);
      if (sourceAnnotation?.data) {
        sourceAnnotation.data.label = objectName;
        annotation.state.triggerAnnotationModified?.(sourceAnnotation);
      }
    } catch {
      /* 名称同步失败不影响几何归属 */
    }
  }
  const summary = summarizeObjectBindings(members, lid);
  for (const mem of members) {
    const patch: ChestCtForm = {
      ...shellAttrs,
      objectId,
      labelId: lid,
      hasBbox: summary.hasBbox || !!shellAttrs.hasBbox,
      hasRecist: summary.hasRecist || !!shellAttrs.hasRecist,
      hasMask: summary.hasMask || !!shellAttrs.hasMask,
      linkedTools: summary.links,
    };
    if (summary.longMm != null) patch.longMm = summary.longMm;
    if (summary.shortMm != null) patch.shortMm = summary.shortMm;
    setChestMeta(measurementService, mem.uid, patch);
  }
  // 回写壳，保持同步
  patchShellAttrs(objectId, {
    labelId: lid,
    hasBbox: summary.hasBbox || !!shellAttrs.hasBbox,
    hasRecist: summary.hasRecist || !!shellAttrs.hasRecist,
    hasMask: summary.hasMask || !!shellAttrs.hasMask,
    longMm: summary.longMm ?? shellAttrs.longMm,
    shortMm: summary.shortMm ?? shellAttrs.shortMm,
  });
  refreshGuideForObject(measurementService, objectId);
  return summarizeObjectBindings(listObjectMembers(measurementService, objectId), lid);
}

export function createNoduleObject({
  measurementService,
  measurementUID,
  labelId = 'L01' as LabelId,
}: {
  measurementService: any;
  measurementUID: string;
  labelId?: LabelId;
}) {
  const objectId = newObjectId();
  const def = getLabelDef(labelId);
  ensureShellFromMeta(objectId, labelId);
  patchShellAttrs(objectId, { labelId, densityType: def.fixedDensity });
  return bindMeasurementToObject({
    measurementService,
    measurementUID,
    objectId,
    labelId,
  });
}

export function listNoduleSummaries(measurementService: any): NoduleSummary[] {
  const list = measurementService?.getMeasurements?.() ?? [];
  const byId = new Map<string, any[]>();

  for (const m of list) {
    const meta = getChestMeta(m);
    if (!meta.objectId) continue;
    ensureShellFromMeta(meta.objectId, meta.labelId as LabelId | undefined);
    if (!byId.has(meta.objectId)) byId.set(meta.objectId, []);
    byId.get(meta.objectId)!.push(m);
  }

  const ids = new Set<string>([...byId.keys(), ...listShells().map(s => s.objectId)]);
  const out: NoduleSummary[] = [];

  for (const objectId of ids) {
    const members = byId.get(objectId) || [];
    const shell = getShell(objectId);
    const shellAttrs = getShellAttrs(objectId);
    const labelId = (shell?.labelId || shellAttrs.labelId || getChestMeta(members[0])?.labelId || 'L01') as LabelId;
    const def = getLabelDef(labelId);
    const summary = summarizeObjectBindings(members, labelId);
    const hasBbox = summary.hasBbox || !!shellAttrs.hasBbox;
    const hasRecist = summary.hasRecist || !!shellAttrs.hasRecist;
    const hasMask = summary.hasMask || !!shellAttrs.hasMask;
    const guideStep = nextGuideStep({
      hasBbox,
      hasRecist,
      hasMask,
      isLymph: !!def.isLymphNode,
      skipRecist: labelId === 'L05',
    });

    const bboxMem = members.find(m => inferRole(m.toolName) === 'bbox');
    out.push({
      objectId,
      name: shell?.name || `${def.name} · ${objectId.slice(-5)}`,
      labelId,
      hasBbox,
      hasRecist,
      hasMask,
      longMm: summary.longMm ?? (shellAttrs.longMm as number | undefined),
      shortMm: summary.shortMm ?? (shellAttrs.shortMm as number | undefined),
      memberCount: members.length,
      memberUIDs: members.map(m => m.uid),
      guideStep,
      primaryUID: bboxMem?.uid || members[0]?.uid,
    });
  }

  return out.sort((a, b) => {
    const ta = getShell(a.objectId)?.createdAt ?? 0;
    const tb = getShell(b.objectId)?.createdAt ?? 0;
    return ta - tb;
  });
}

export function patchObjectAttrs(
  measurementService: any,
  objectId: string,
  patch: ChestCtForm
) {
  if (!objectId) return;
  // 始终写壳
  patchShellAttrs(objectId, patch);
  const members = listObjectMembers(measurementService, objectId);
  if (!members.length) {
    refreshGuideForObject(measurementService, objectId);
    return;
  }
  for (const mem of members) {
    setChestMeta(measurementService, mem.uid, { ...patch, objectId });
  }
  refreshGuideForObject(measurementService, objectId);
}

export function refreshGuideForObject(measurementService: any, objectId: string) {
  if (!objectId) return;
  const members = listObjectMembers(measurementService, objectId);
  const shellAttrs = getShellAttrs(objectId);
  const labelId = (getShell(objectId)?.labelId || shellAttrs.labelId || 'L01') as LabelId;
  const def = getLabelDef(labelId);
  const summary = summarizeObjectBindings(members, labelId);
  setGuideStep(
    nextGuideStep({
      hasBbox: summary.hasBbox || !!shellAttrs.hasBbox,
      hasRecist: summary.hasRecist || !!shellAttrs.hasRecist,
      hasMask: summary.hasMask || !!shellAttrs.hasMask,
      isLymph: !!def.isLymphNode,
      skipRecist: labelId === 'L05',
    })
  );
}

/** 删除结节对象：移除成员测量 + 壳 */
export function deleteNoduleObject({
  measurementService,
  objectId,
  removeMeasurements = true,
}: {
  measurementService: any;
  objectId: string;
  removeMeasurements?: boolean;
}) {
  if (!objectId) return { removed: 0 };
  const members = listObjectMembers(measurementService, objectId);
  let removed = 0;
  if (removeMeasurements) {
    for (const m of members) {
      try {
        measurementService.remove?.(m.uid);
        removed += 1;
      } catch {
        try {
          measurementService.removeMeasurement?.(m.uid);
          removed += 1;
        } catch {
          /* ignore */
        }
      }
    }
  }
  removeShell(objectId);
  return { removed };
}

/** 某 object 成员删光后清壳；或清掉已无测量且非 hold 的幽灵（可选） */
export function pruneOrphanShells(measurementService: any, { keepEmptyActive = true } = {}) {
  const list = measurementService?.getMeasurements?.() ?? [];
  const alive = new Set(
    list.map((m: any) => getChestMeta(m).objectId).filter(Boolean)
  );
  for (const shell of listShells()) {
    if (alive.has(shell.objectId)) continue;
    if (keepEmptyActive && shell.objectId === (getShell(shell.objectId) && shell.objectId)) {
      // 空壳允许存在（用户刚新建还没画）——仅当没有任何成员时保留
      continue;
    }
    // 空壳一律保留；此处只处理「曾经有成员、现已删光」的情况：
    // 若 shell 创建后从未有成员，也保留。通过 createdAt 无法区分。
    // 改为：调用方在 MEASUREMENT_REMOVED 时，若该 objectId 成员归零且不 hold，再删。
  }
}

export function maybeRemoveShellIfEmpty(
  measurementService: any,
  objectId: string,
  { force = false } = {}
) {
  if (!objectId) return false;
  const members = listObjectMembers(measurementService, objectId);
  if (members.length > 0) return false;
  const shell = getShell(objectId);
  if (!shell) return false;
  // force：用户显式删除；否则保留空壳（刚新建）
  if (force) {
    removeShell(objectId);
    return true;
  }
  return false;
}

/** 给活动结节标记 mask 齐套，并可选写分割引用 */
export function markObjectHasMask({
  measurementService,
  objectId,
  segmentationId,
  segmentIndex,
}: {
  measurementService: any;
  objectId: string;
  segmentationId?: string;
  segmentIndex?: number;
}) {
  if (!objectId) return;
  const patch: ChestCtForm = {
    hasMask: true,
    objectId,
  };
  if (segmentationId) patch.segmentationId = segmentationId;
  if (segmentIndex != null) patch.segmentIndex = segmentIndex;
  patchShellAttrs(objectId, patch);
  const members = listObjectMembers(measurementService, objectId);
  if (members.length) {
    for (const m of members) {
      setChestMeta(measurementService, m.uid, patch);
    }
  }
  refreshGuideForObject(measurementService, objectId);
}
