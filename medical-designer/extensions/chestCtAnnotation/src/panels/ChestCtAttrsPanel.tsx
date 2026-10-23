import React, { useEffect, useMemo, useState } from 'react';
import { useSystem } from '@ohif/core';
import {
  DENSITY_OPTIONS,
  LUNG_RADS_OPTIONS,
  LOBE_OPTIONS,
  SEGMENT_OPTIONS,
  MORPH_OPTIONS,
  CALC_MORPH_OPTIONS,
  STATION_OPTIONS,
  getLabelDef,
  extractDiameters,
  validateChestCt,
  type ChestCtForm,
  type LabelId,
} from './chestCtSchema';
import {
  listNoduleSummaries,
  listObjectMembers,
  patchObjectAttrs,
  type NoduleSummary,
} from '../utils/noduleObject';
import {
  clearAllShells,
  getActiveNoduleState,
  getNextLabelId,
  getShell,
  getShellAttrs,
  guideTipText,
  isFocusHeld,
  setActiveObjectId,
  setNextLabelId,
  subscribeActiveNodule,
} from '../utils/activeNoduleStore';
import { installAutoBindOnMeasurementAdded } from '../utils/installAutoBind';
import { installMaskAutoSync } from '../utils/installMaskAutoSync';

const SEL =
  'rounded border border-input bg-background px-2 py-1 text-sm text-foreground disabled:opacity-60';
const INPUT =
  'rounded border border-input bg-background px-2 py-1 text-sm text-foreground disabled:opacity-60 w-full';
const TEXTAREA =
  'rounded border border-input bg-background px-2 py-1 text-sm text-foreground disabled:opacity-60 w-full min-h-[64px] resize-y';
const CHECK =
  'mr-1.5 align-middle accent-primary';

const META_KEY = 'chestCt';

const BTN =
  'rounded px-2 py-1 text-[11px] font-medium border border-white/20 hover:bg-white/10 disabled:opacity-40';
const BTN_PRIMARY =
  'rounded bg-primary px-2 py-1.5 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50';
const BTN_ACTIVE =
  'rounded px-2 py-1 text-[11px] font-medium border border-sky-400/60 bg-sky-900/40 text-sky-100';

/**
 * 胸部CT结构化属性面板（对齐黄冈规格 + 8089 对象优先交互）。
 * 读写 measurement.metadata.chestCt；含必填校验与提交阻断。
 */
export default function ChestCtAttrsPanel() {
  const { servicesManager, commandsManager } = useSystem();
  const { customizationService, measurementService, uiNotificationService, segmentationService } =
    servicesManager.services as AppTypes.Services;

  const readOnly = !!customizationService?.getCustomization?.(`${META_KEY}Attrs.readOnly`);
  const disabled = readOnly;

  const [selectedUID, setSelectedUID] = useState<string | null>(null);
  const [form, setForm] = useState<ChestCtForm>({});
  const [selectedLabel, setSelectedLabel] = useState('未选中测量');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [activeObjectId, setActiveObjectIdState] = useState<string | null>(
    () => getActiveNoduleState().activeObjectId
  );
  const [guideStep, setGuideStepState] = useState(() => getActiveNoduleState().guideStep);
  const [nextLabelId, setNextLabelIdState] = useState<LabelId>(() => getNextLabelId());

  const runCmd = async (name: string, options?: Record<string, unknown>) => {
    setBusy(true);
    try {
      await commandsManager.runCommand(name, options || {});
      setTick(t => t + 1);
    } catch (e: any) {
      uiNotificationService?.show?.({
        title: '操作失败',
        message: e?.message || String(e),
        type: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const selected = useMemo(
    () => (selectedUID ? measurementService?.getMeasurement?.(selectedUID) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [measurementService, selectedUID, tick, form.submitStatus]
  );

  const nodules: NoduleSummary[] = useMemo(
    () => listNoduleSummaries(measurementService),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [measurementService, tick, activeObjectId, selectedUID]
  );

  // 活动结节 store 订阅
  useEffect(() => {
    return subscribeActiveNodule(() => {
      const s = getActiveNoduleState();
      setActiveObjectIdState(s.activeObjectId);
      setGuideStepState(s.guideStep);
      setNextLabelIdState(s.nextLabelId);
      setTick(t => t + 1);
    });
  }, []);

  // 自动绑定 + mask 自动齐套
  useEffect(() => {
    if (!measurementService) return;
    const unsubBind = installAutoBindOnMeasurementAdded({
      measurementService,
      uiNotificationService,
    });
    const unsubMask = installMaskAutoSync({
      segmentationService,
      measurementService,
      uiNotificationService,
    });
    return () => {
      unsubBind?.();
      unsubMask?.();
    };
  }, [measurementService, segmentationService, uiNotificationService]);

  useEffect(() => {
    if (!measurementService?.subscribe || !measurementService?.EVENTS) return;
    const E = measurementService.EVENTS;
    const pickSelected = () => {
      const list = measurementService.getMeasurements?.() ?? [];
      const activeId = getActiveNoduleState().activeObjectId;

      // 锁焦点且空壳：不选任何旧测量
      if (isFocusHeld() && activeId) {
        const members = listObjectMembers(measurementService, activeId);
        if (!members.length) return null;
        const selInObj = list.find(
          (m: any) => m.isSelected && m?.metadata?.[META_KEY]?.objectId === activeId
        );
        return selInObj?.uid ?? members[0]?.uid ?? null;
      }

      // 有选中则用选中；无选中时保持活动结节主测量，禁止回落到「全局最后一条」
      const sel = list.find((m: any) => m.isSelected);
      if (sel) return sel.uid;
      if (activeId) {
        const members = listObjectMembers(measurementService, activeId);
        return members[0]?.uid ?? null;
      }
      return null;
    };
    const sync = () => {
      setSelectedUID(pickSelected());
      setTick(t => t + 1);
    };
    const onCleared = () => {
      clearAllShells();
      setSelectedUID(null);
      setForm({});
      setTick(t => t + 1);
    };
    const subs = [
      measurementService.subscribe(E.MEASUREMENT_ADDED, sync),
      measurementService.subscribe(E.MEASUREMENT_UPDATED, sync),
      measurementService.subscribe(E.MEASUREMENT_REMOVED, sync),
    ];
    if (E.MEASUREMENTS_CLEARED) {
      subs.push(measurementService.subscribe(E.MEASUREMENTS_CLEARED, onCleared));
    }
    sync();
    return () => subs.forEach((s: any) => s?.unsubscribe?.());
  }, [measurementService]);

  // 选中测量 → 加载表单；空壳用壳 attrs；不得抢走新建空结节焦点
  useEffect(() => {
    const activeId = getActiveNoduleState().activeObjectId;
    const holding = isFocusHeld();

    const loadShellForm = (oid: string) => {
      const shell = getShell(oid);
      const attrs = getShellAttrs(oid);
      const nod = nodules.find(n => n.objectId === oid);
      setForm({
        ...attrs,
        objectId: oid,
        labelId: shell?.labelId || attrs.labelId || 'L01',
        hasBbox: nod?.hasBbox || attrs.hasBbox,
        hasRecist: nod?.hasRecist || attrs.hasRecist,
        hasMask: nod?.hasMask || attrs.hasMask,
        longMm: nod?.longMm ?? attrs.longMm,
        shortMm: nod?.shortMm ?? attrs.shortMm,
      });
      setSelectedLabel(shell?.name || '当前结节（尚无几何）');
    };

    if (!selected) {
      if (activeId) loadShellForm(activeId);
      else {
        setForm({});
        setSelectedLabel('未选中测量');
      }
      return;
    }

    const meta = { ...((selected.metadata?.[META_KEY] ?? {}) as ChestCtForm) };

    if (holding && activeId && meta.objectId && meta.objectId !== activeId) {
      loadShellForm(activeId);
      return;
    }

    // 合并壳属性（画几何前填的）
    if (meta.objectId || activeId) {
      const oid = meta.objectId || activeId!;
      const shellAttrs = getShellAttrs(oid);
      Object.assign(meta, shellAttrs, meta);
    }

    let { longMm, shortMm } = extractDiameters(selected);

    if ((longMm == null || shortMm == null) && meta.objectId && measurementService) {
      const peers = (measurementService.getMeasurements?.() ?? []).filter(
        (m: any) =>
          m?.uid !== selected.uid &&
          m?.metadata?.[META_KEY]?.objectId === meta.objectId &&
          /Bidirectional|^Length$/i.test(m.toolName || '')
      );
      for (const peer of peers) {
        const d = extractDiameters(peer);
        longMm = longMm ?? d.longMm ?? peer?.metadata?.[META_KEY]?.longMm;
        shortMm = shortMm ?? d.shortMm ?? peer?.metadata?.[META_KEY]?.shortMm;
        if (longMm != null && shortMm != null) break;
      }
    }

    const isRecistTool = /Bidirectional|^Length$/i.test(selected.toolName || '');
    // 双向/长度：有测到值就覆盖写入（避免「画面上有 L/W，属性仍空」）
    let needPersist =
      (meta.longMm == null && longMm != null) || (meta.shortMm == null && shortMm != null);

    if (isRecistTool) {
      if (longMm != null && Number(meta.longMm) !== longMm) {
        meta.longMm = longMm;
        needPersist = true;
      } else if (meta.longMm == null && longMm != null) {
        meta.longMm = longMm;
        needPersist = true;
      }
      if (shortMm != null && Number(meta.shortMm) !== shortMm) {
        meta.shortMm = shortMm;
        needPersist = true;
      } else if (meta.shortMm == null && shortMm != null) {
        meta.shortMm = shortMm;
        needPersist = true;
      }
      if (/Bidirectional/i.test(selected.toolName || '')) {
        if (!meta.hasRecist) needPersist = true;
        meta.hasRecist = true;
      }
      if (/^Length$/i.test(selected.toolName || '') && shortMm == null && longMm != null) {
        meta.shortMm = longMm;
        needPersist = true;
      }
    } else {
      if (meta.longMm == null && longMm != null) meta.longMm = longMm;
      if (meta.shortMm == null && shortMm != null) meta.shortMm = shortMm;
    }

    if (!meta.labelId) meta.labelId = 'L01';
    if (/Bidirectional/i.test(selected.toolName || '')) meta.hasRecist = true;
    if (/^(RectangleROI|EllipticalROI|CircleROI)$/i.test(selected.toolName || '')) {
      meta.hasBbox = true;
    }

    if (meta.objectId) {
      if (!holding || meta.objectId === activeId) {
        setActiveObjectId(meta.objectId, undefined, { holdFocus: false });
      }
    }

    if (needPersist) {
      const reasons = validateChestCt(meta, selected.toolName);
      meta.blockReasons = reasons;
      meta.submitStatus = reasons.length ? 'blocked' : 'ready';
      if (!readOnly) {
        if (meta.objectId && measurementService) {
          patchObjectAttrs(measurementService, meta.objectId, meta);
        } else {
          measurementService?.update?.(selected.uid, {
            ...selected,
            metadata: { ...(selected.metadata ?? {}), [META_KEY]: meta },
          });
        }
      }
    }

    setForm(meta);
    const shellName = meta.objectId ? getShell(meta.objectId)?.name : null;
    setSelectedLabel(
      shellName ||
        `${selected.toolName || '测量'} · ${selected.label || selected.uid?.slice?.(0, 8) || ''}`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUID, selected?.modifiedTimestamp, activeObjectId]);

  const writeBack = (patch: ChestCtForm) => {
    if (readOnly) return;
    const objectId = form.objectId || activeObjectId;

    // 有对象：属性写到同组全部成员（对齐 8089「属性绑对象」）
    if (objectId && measurementService) {
      const members = (measurementService.getMeasurements?.() ?? []).filter(
        (m: any) => m?.metadata?.[META_KEY]?.objectId === objectId
      );
      if (members.length) {
        const base = { ...(members[0].metadata?.[META_KEY] ?? {}), ...form, ...patch };
        const reasons = validateChestCt(base, members[0].toolName);
        base.blockReasons = reasons;
        base.submitStatus = reasons.length ? 'blocked' : 'ready';
        setForm(base);
        patchObjectAttrs(measurementService, objectId, base);
        setTick(t => t + 1);
        return;
      }
      // 仅有壳、尚无几何：完整写入壳 attrs（画几何后会合并）
      const next = { ...form, ...patch, objectId };
      next.blockReasons = validateChestCt(next);
      next.submitStatus = next.blockReasons.length ? 'blocked' : 'ready';
      setForm(next);
      patchObjectAttrs(measurementService, objectId, next);
      setTick(t => t + 1);
      return;
    }

    if (!selectedUID) return;
    const m = measurementService?.getMeasurement?.(selectedUID);
    if (!m) return;
    const nextForm = { ...(m.metadata?.[META_KEY] ?? {}), ...form, ...patch };
    const reasons = validateChestCt(nextForm, m.toolName);
    nextForm.blockReasons = reasons;
    nextForm.submitStatus = reasons.length ? 'blocked' : 'ready';
    setForm(nextForm);
    measurementService?.update?.(selectedUID, {
      ...m,
      metadata: { ...(m.metadata ?? {}), [META_KEY]: nextForm },
    });
  };

  const labelDef = getLabelDef(form.labelId);
  const reasons = useMemo(
    () => validateChestCt(form, selected?.toolName),
    [form, selected?.toolName]
  );
  const morph = form.morphSigns || [];
  const activeShell = activeObjectId ? getShell(activeObjectId) : null;
  const activeLabelId = (activeShell?.labelId || form.labelId || 'L01') as LabelId;
  const activeLabelDef = getLabelDef(activeLabelId);
  const tip = guideTipText(guideStep, {
    isLymph: !!activeLabelDef.isLymphNode,
    skipRecist: activeLabelId === 'L05',
  });

  const deleteActiveNodule = () => {
    if (!activeObjectId) return;
    const name = activeShell?.name || activeObjectId;
    if (typeof window !== 'undefined' && !window.confirm(`确定删除「${name}」及其测量？`)) {
      return;
    }
    runCmd('deleteChestCtNoduleObject', { objectId: activeObjectId });
    setSelectedUID(null);
  };

  const toggleMorph = (v: string) => {
    const set = new Set(morph);
    if (set.has(v)) set.delete(v);
    else set.add(v);
    writeBack({ morphSigns: [...set] });
  };

  const selectNodule = (n: NoduleSummary) => {
    // 走命令：统一清选中 / 锁焦点 / 选主测量
    runCmd('setActiveChestCtNodule', { objectId: n.objectId });
    if (n.primaryUID) {
      setSelectedUID(n.primaryUID);
    } else {
      setSelectedUID(null);
    }
  };

  const trySubmit = () => {
    const r = validateChestCt(form, selected?.toolName);
    writeBack({
      blockReasons: r,
      submitStatus: r.length ? 'blocked' : 'ready',
    });
    if (r.length) {
      uiNotificationService?.show?.({
        title: '不能提交',
        message: r.slice(0, 3).join('；') + (r.length > 3 ? `…共${r.length}项` : ''),
        type: 'error',
        duration: 5000,
      });
      return;
    }
    uiNotificationService?.show?.({
      title: '校验通过',
      message: `${labelDef.name} 属性齐套，可进入一审/导出（平台流水线待接）。`,
      type: 'success',
      duration: 3500,
    });
  };

  const hasWorkingContext = !!selected || !!activeObjectId;

  return (
    <div className="flex flex-col gap-3 p-3 text-white overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">胸部CT属性</div>
        {readOnly ? (
          <span className="rounded bg-amber-600/30 px-2 py-0.5 text-[10px] text-amber-200">质检只读</span>
        ) : (
          <span className="rounded bg-emerald-700/30 px-2 py-0.5 text-[10px] text-emerald-200">可编辑</span>
        )}
      </div>

      <div className="rounded border border-amber-500/30 bg-amber-950/30 px-2 py-1.5 text-[11px] text-amber-100 leading-relaxed">
        建议在层厚≤1.5毫米的薄层序列完成精细标注；系统不会修改原始CT层厚。
      </div>

      {/* 引导 Tip */}
      {activeObjectId && (
        <div className="rounded border border-sky-500/30 bg-sky-950/40 px-2 py-1.5 text-[11px] text-sky-100 leading-relaxed">
          {tip}
        </div>
      )}

      {/* 标注对象列表 */}
      <div className="rounded border border-white/15 bg-white/5 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold">标注对象</div>
          {!readOnly && (
            <div className="inline-flex rounded border border-white/20 p-0.5 text-[10px]">
              <button
                type="button"
                className={nextLabelId === 'L01' ? BTN_ACTIVE : BTN}
                onClick={() => setNextLabelId('L01')}
                title="下一次画框创建肺结节对象"
              >
                肺结节
              </button>
              <button
                type="button"
                className={nextLabelId === 'L06' ? BTN_ACTIVE : BTN}
                onClick={() => setNextLabelId('L06')}
                title="下一次画框创建纵隔淋巴结对象"
              >
                纵隔淋巴结
              </button>
            </div>
          )}
        </div>
        {!nodules.length ? (
          <div className="text-[10px] text-muted-foreground leading-relaxed">
            先选择对象类型，再在主视口直接画定位框。系统会自动创建对应对象，后续测量自动归入当前对象。
          </div>
        ) : (
          <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
            {nodules.map(n => {
              const active = n.objectId === activeObjectId;
              return (
                <div
                  key={n.objectId}
                  className={`rounded px-2 py-1.5 text-[11px] border ${
                    active
                      ? 'border-sky-400/50 bg-sky-900/40'
                      : 'border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="font-medium flex items-center justify-between gap-2">
                    <button type="button" className="text-left flex-1" onClick={() => selectNodule(n)}>
                      <span>{n.name}</span>
                      <span className="text-[10px] text-muted-foreground ml-2">{n.labelId}</span>
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        className={`${BTN} text-red-200 border-red-300/30`}
                        disabled={busy}
                        onClick={event => {
                          event.stopPropagation();
                          if (active) deleteActiveNodule();
                          else runCmd('deleteChestCtNoduleObject', { objectId: n.objectId });
                        }}
                        title={`删除${n.name}及其关联标注`}
                      >
                        删除
                      </button>
                    )}
                  </div>
                  <button type="button" className="text-left w-full text-[10px] text-muted-foreground mt-0.5" onClick={() => selectNodule(n)}>
                    框{n.hasBbox ? '✓' : '×'} · {n.labelId === 'L06' ? '短径' : '双径'}
                    {n.hasRecist ? '✓' : '×'}
                    {n.labelId !== 'L06' ? ` · 掩膜${n.hasMask ? '✓' : '×'}` : ''}
                    {n.longMm != null ? ` · ${n.longMm}` : ''}
                    {n.shortMm != null ? `×${n.shortMm}mm` : ''}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {activeObjectId && (
          <div className="text-[10px] text-muted-foreground leading-relaxed pt-1 border-t border-white/10">
            当前：{activeShell?.name || activeObjectId}
            {form.linkedTools?.length ? ` · 已关联 ${form.linkedTools.length} 条工具` : ''}
          </div>
        )}
        {!readOnly && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {activeObjectId && !activeLabelDef.isLymphNode && (
              <button
                type="button"
                className={BTN_PRIMARY}
                disabled={busy}
                onClick={() => runCmd('startChestCtMaskBrush')}
                title="创建分割并激活画刷"
              >
                勾画掩膜
              </button>
            )}
            <button
              type="button"
              className={BTN}
              disabled={busy}
              onClick={() => runCmd('copyChestCtMeasurementAdjacent', { direction: -1 })}
              title="把当前选中的画框/双向测量复制到上一层"
            >
              复制到上一层
            </button>
            <button
              type="button"
              className={BTN}
              disabled={busy}
              onClick={() => runCmd('copyChestCtMeasurementAdjacent', { direction: 1 })}
              title="把当前选中的画框/双向测量复制到下一层"
            >
              复制到下一层
            </button>
            <button
              type="button"
              className={BTN}
              disabled={busy || !activeObjectId}
              onClick={deleteActiveNodule}
              title={activeObjectId ? '删除当前对象及关联标注' : '请先选择一个标注对象'}
            >
              删除当前对象
            </button>
          </div>
        )}
      </div>

      {!hasWorkingContext ? (
        <div className="text-xs text-muted-foreground leading-relaxed">
          先选择肺结节或纵隔淋巴结，再在主视口画定位框开始标注。系统会自动创建对应对象。
        </div>
      ) : (
        <>
          <div className="text-xs text-muted-foreground">当前：{selectedLabel}</div>

          <div className="flex flex-col gap-1 text-xs">
            <span>标注对象</span>
            <div className={`${INPUT} opacity-80`}>{labelDef.id} {labelDef.name}</div>
            <span className="text-[10px] text-muted-foreground">标注工具：{labelDef.tools}</span>
          </div>

          {/* 齐套：自动检测，只读展示 */}
          {!labelDef.isLymphNode && (
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className={form.hasBbox ? BTN_ACTIVE : BTN}>bbox {form.hasBbox ? '✓' : '×'}</span>
              <span className={form.hasRecist ? BTN_ACTIVE : BTN}>
                双径测量 {form.hasRecist ? '✓' : '×'}
              </span>
              <span className={form.hasMask ? BTN_ACTIVE : BTN}>三维掩膜 {form.hasMask ? '✓' : '×'}</span>
            </div>
          )}

          {/* 密度 */}
          {!labelDef.isLymphNode && (
            <label className="flex flex-col gap-1 text-xs">
              <span>密度类型 *</span>
              <select
                disabled={disabled}
                className={SEL}
                value={form.densityType ?? ''}
                onChange={e => writeBack({ densityType: e.target.value })}
              >
                <option value="">请选择</option>
                {DENSITY_OPTIONS.map(v => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* 度量 */}
          <div className="grid grid-cols-2 gap-2">
            {!labelDef.isLymphNode && (
              <label className="flex flex-col gap-1 text-xs">
                <span>长径 mm *</span>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  disabled={disabled}
                  className={INPUT}
                  value={form.longMm ?? ''}
                  onChange={e => writeBack({ longMm: e.target.value })}
                />
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs">
              <span>短径 mm *</span>
              <input
                type="number"
                min={0.1}
                step={0.1}
                disabled={disabled}
                className={INPUT}
                value={form.shortMm ?? ''}
                onChange={e => writeBack({ shortMm: e.target.value })}
              />
            </label>
            {!labelDef.isLymphNode && (
              <label className="flex flex-col gap-1 text-xs">
                <span>体积 cm³</span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  disabled={disabled}
                  className={INPUT}
                  value={form.volumeCm3 ?? ''}
                  onChange={e => writeBack({ volumeCm3: e.target.value })}
                />
              </label>
            )}
            {!labelDef.isLymphNode && (
              <label className="flex flex-col gap-1 text-xs">
                <span>CT均值 HU（选填）</span>
                <input
                  type="number"
                  step={1}
                  disabled={disabled}
                  className={INPUT}
                  value={form.meanHu ?? ''}
                  onChange={e => writeBack({ meanHu: e.target.value })}
                />
              </label>
            )}
          </div>

          {labelDef.isLymphNode && (
            <label className="flex flex-col gap-1 text-xs">
              <span>淋巴结分区 Station *</span>
              <select
                disabled={disabled}
                className={SEL}
                value={form.station ?? ''}
                onChange={e => writeBack({ station: e.target.value })}
              >
                <option value="">请选择</option>
                {STATION_OPTIONS.map(v => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!labelDef.isLymphNode && (
            <>
              <label className="flex flex-col gap-1 text-xs">
                <span>位置-肺叶 *</span>
                <select
                  disabled={disabled}
                  className={SEL}
                  value={form.lobe ?? ''}
                  onChange={e => writeBack({ lobe: e.target.value })}
                >
                  <option value="">请选择</option>
                  {LOBE_OPTIONS.map(v => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span>位置-肺段（选填）</span>
                <select
                  disabled={disabled}
                  className={SEL}
                  value={form.segment ?? ''}
                  onChange={e => writeBack({ segment: e.target.value })}
                >
                  <option value="">未指定</option>
                  {SEGMENT_OPTIONS.map(v => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {!labelDef.isLymphNode && (
            <label className="flex flex-col gap-1 text-xs">
              <span>Lung-RADS分级 *</span>
              <select
                disabled={disabled}
                className={SEL}
                value={form.lungRads ?? ''}
                onChange={e => writeBack({ lungRads: e.target.value })}
              >
                <option value="">请选择</option>
                {LUNG_RADS_OPTIONS.map(v => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-muted-foreground">
                按项目标注规范人工选择，系统不自动推荐。
              </span>
            </label>
          )}

          {form.densityType === '部分实性结节' ? (
            <label className="flex flex-col gap-1 text-xs">
              <span>实性成分占比 % *</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                disabled={disabled}
                className={INPUT}
                value={form.solidPct ?? ''}
                onChange={e => writeBack({ solidPct: e.target.value })}
              />
            </label>
          ) : null}

          {morph.includes('钙化') && (
            <label className="flex flex-col gap-1 text-xs">
              <span>钙化形态</span>
              <select
                disabled={disabled}
                className={SEL}
                value={form.calcMorph ?? ''}
                onChange={e => writeBack({ calcMorph: e.target.value })}
              >
                <option value="">未指定</option>
                {CALC_MORPH_OPTIONS.map(v => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!labelDef.isLymphNode && (
            <div className="flex flex-col gap-1 text-xs">
              <span>形态征象（多选）</span>
              <div className="grid grid-cols-2 gap-1">
                {MORPH_OPTIONS.map(v => (
                  <label key={v} className="inline-flex items-center text-[11px]">
                    <input
                      type="checkbox"
                      className={CHECK}
                      disabled={disabled}
                      checked={morph.includes(v)}
                      onChange={() => toggleMorph(v)}
                    />
                    {v}
                  </label>
                ))}
              </div>
            </div>
          )}

          {!labelDef.isLymphNode && (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs">
                <span>跨层起始</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={disabled}
                  className={INPUT}
                  value={form.sliceStart ?? ''}
                  onChange={e => writeBack({ sliceStart: e.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span>跨层结束</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  disabled={disabled}
                  className={INPUT}
                  value={form.sliceEnd ?? ''}
                  onChange={e => writeBack({ sliceEnd: e.target.value })}
                />
              </label>
            </div>
          )}

          <label className="flex flex-col gap-1 text-xs">
            <span>备注</span>
            <textarea
              disabled={disabled}
              className={TEXTAREA}
              value={form.remark ?? ''}
              placeholder="补充说明、疑难点或质检备注"
              onChange={e => writeBack({ remark: e.target.value })}
            />
          </label>

          <div
            className={`rounded border px-2 py-2 text-[11px] leading-relaxed ${
              reasons.length
                ? 'border-red-500/50 bg-red-950/40 text-red-200'
                : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
            }`}
          >
            {reasons.length ? (
              <>
                <div className="font-semibold mb-1">提交阻断（{reasons.length}）</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="font-semibold">校验通过，可提交</div>
            )}
          </div>

          {!readOnly && (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                className={BTN}
                disabled={busy}
                onClick={() => runCmd('syncMaskStatsToSelected')}
              >
                {busy ? '计算中…' : '从掩膜计算体积/CT值'}
              </button>
              <button type="button" className={BTN_PRIMARY} disabled={busy} onClick={trySubmit}>
                校验并标记可提交
              </button>
              <button
                type="button"
                className={BTN}
                disabled={busy}
                onClick={() => runCmd('exportChestCtAnnotationPackage')}
              >
                导出结构化JSON（调试）
              </button>
            </div>
          )}

          {readOnly && (
            <button
              type="button"
              className={BTN}
              disabled={busy}
              onClick={() => runCmd('exportChestCtAnnotationPackage')}
            >
              导出结构化JSON（调试）
            </button>
          )}
        </>
      )}
    </div>
  );
}
