import React, { useEffect, useMemo, useState } from 'react';
import { useSystem } from '@ohif/core';

const SEL =
  'rounded border border-input bg-background px-2 py-1 text-sm text-foreground disabled:opacity-60';
const CHIP =
  'cursor-pointer rounded-full border border-input px-2 py-0.5 text-[11px] select-none';
const CHIP_ON = 'bg-primary text-primary-foreground border-primary';

function ChipGroup({
  options,
  values,
  onChange,
  disabled,
  exclusiveNone,
}: {
  options: string[];
  values: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  exclusiveNone?: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(opt => {
        const on = values.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            className={`${CHIP} ${on ? CHIP_ON : 'text-muted-foreground'}`}
            onClick={() => {
              if (disabled) return;
              if (exclusiveNone && opt === exclusiveNone) {
                onChange([exclusiveNone]);
                return;
              }
              let next = on ? values.filter(v => v !== opt) : [...values, opt];
              if (exclusiveNone) {
                next = next.filter(v => v !== exclusiveNone);
              }
              onChange(next);
            }}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 甲状腺结节结构化属性面板（830 P0 §3.3 全字段）。
 * 支持 customization `thyroidAttrs.readOnly`（质检 mode=qc）。
 */
export default function ThyroidAttrsPanel() {
  const { servicesManager } = useSystem();
  const { customizationService, measurementService } = servicesManager.services as AppTypes.Services;

  const readOnly = !!customizationService.getCustomization('thyroidAttrs.readOnly');
  const disabled = readOnly;

  const [vaso, setVaso] = useState('not_collected');
  const [tirads, setTirads] = useState('4C');
  const [focus, setFocus] = useState<string[]>(['微钙化']);
  const [pos, setPos] = useState<string[]>(['实性', '微钙化', '纵横比>1', '边缘异常']);
  const [neg, setNeg] = useState<string[]>([]);
  const [selectedLabel, setSelectedLabel] = useState('未选中测量');

  useEffect(() => {
    if (!measurementService?.subscribe || !measurementService?.EVENTS) {
      return;
    }
    const { unsubscribe } = measurementService.subscribe(
      measurementService.EVENTS.MEASUREMENT_ADDED,
      () => {
        const mappings = measurementService.getMeasurements?.() || [];
        const last = mappings[mappings.length - 1];
        if (last) {
          setSelectedLabel(
            `${last.toolName || '测量'} · ${last.label || last.uid?.slice?.(0, 8) || ''}`
          );
        }
      }
    );
    return () => unsubscribe?.();
  }, [measurementService]);

  const refTirads = useMemo(() => {
    const n = pos.length;
    if (n >= 4) return '5';
    if (n === 3) return '4C';
    if (n === 2) return '4B';
    if (n === 1) return '4A';
    return '3';
  }, [pos]);

  return (
    <div className="flex flex-col gap-3 p-3 text-white">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">甲状腺属性</div>
        {readOnly ? (
          <span className="rounded bg-amber-600/30 px-2 py-0.5 text-[10px] text-amber-200">质检只读</span>
        ) : (
          <span className="rounded bg-emerald-700/30 px-2 py-0.5 text-[10px] text-emerald-200">可编辑</span>
        )}
      </div>
      <div className="text-xs text-muted-foreground leading-relaxed">当前测量：{selectedLabel}</div>

      <label className="flex flex-col gap-1 text-xs">
        <span>成分 *</span>
        <select disabled={disabled} className={SEL}>
          <option>实性</option>
          <option>主要实性</option>
          <option>囊实性</option>
          <option>囊性</option>
          <option>海绵样</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span>回声 *</span>
        <select disabled={disabled} className={SEL}>
          <option>低回声</option>
          <option>无回声</option>
          <option>高回声</option>
          <option>等回声</option>
          <option>极低回声</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span>方位 *</span>
        <select disabled={disabled} className={SEL}>
          <option>垂直位</option>
          <option>水平位</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span>边缘 *</span>
        <select disabled={disabled} className={SEL}>
          <option>不规则</option>
          <option>光滑</option>
          <option>模糊</option>
          <option>分叶</option>
          <option>毛刺</option>
          <option>甲状腺外侵犯</option>
        </select>
      </label>

      <div className="flex flex-col gap-1 text-xs">
        <span>强回声灶 *</span>
        <ChipGroup
          options={['无', '粗大钙化', '环形钙化', '微钙化', '彗星尾']}
          values={focus}
          onChange={setFocus}
          disabled={disabled}
          exclusiveNone="无"
        />
      </div>

      <div className="flex flex-col gap-1 text-xs">
        <span>阳性征象</span>
        <ChipGroup
          options={['实性', '极低回声', '微钙化', '纵横比>1', '边缘异常']}
          values={pos}
          onChange={setPos}
          disabled={disabled}
        />
      </div>

      <div className="flex flex-col gap-1 text-xs">
        <span>阴性征象</span>
        <ChipGroup options={['彗星尾']} values={neg} onChange={setNeg} disabled={disabled} />
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span>医生确认 C-TIRADS *</span>
        <select
          disabled={disabled}
          className={SEL}
          value={tirads}
          onChange={e => setTirads(e.target.value)}
        >
          {['2', '3', '4A', '4B', '4C', '5', '6'].map(v => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>

      <div className="rounded bg-primary/15 px-2 py-1 text-xs text-primary">
        参考 C-TIRADS：{refTirads}（只读提示，不可代替医生确认）
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span>血供评估状态 *</span>
        <select
          disabled={disabled}
          className={SEL}
          value={vaso}
          onChange={e => setVaso(e.target.value)}
        >
          <option value="not_collected">未采集多普勒帧</option>
          <option value="assessed">已评估</option>
          <option value="unevaluable">不可评估</option>
        </select>
      </label>

      {vaso === 'assessed' && (
        <>
          <label className="flex flex-col gap-1 text-xs">
            <span>血流程度 *</span>
            <select disabled={disabled} className={SEL}>
              <option>无</option>
              <option>少量</option>
              <option>中等</option>
              <option>丰富</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span>血流分布 *</span>
            <select disabled={disabled} className={SEL}>
              <option>无血管型</option>
              <option>周边型</option>
              <option>内部型</option>
              <option>混合型</option>
            </select>
          </label>
          <div className="rounded border border-yellow-600/40 bg-yellow-500/10 p-2 text-xs text-yellow-200 leading-relaxed">
            已评估时须绑定 ≥1 帧彩色多普勒 / 能量多普勒证据帧。B 模式不可单独判血供。
          </div>
        </>
      )}
    </div>
  );
}
