import React, { useEffect, useMemo, useState } from 'react';
import { DmAttribute } from '../api/dmHealthApi';
import DmHealthService, { DmHealthSnapshot, DmObjectNode } from '../services/DmHealthService';

type Props = { servicesManager: AppTypes.ServicesManager };

const inputValue = (value: unknown) => value == null ? '' : String(value);

/** 最新医疗设计器右侧动态对象树；所有业务动作委托给 DmHealthService。 */
export default function DmLabelPanel({ servicesManager }: Props) {
  const service = servicesManager.services.dmHealthService as DmHealthService;
  const [state, setState] = useState<DmHealthSnapshot>(() => service.getSnapshot());
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [mergeTargetKey, setMergeTargetKey] = useState('');
  useEffect(() => service.subscribe(DmHealthService.EVENTS.STATE_CHANGED, value => setState(value as DmHealthSnapshot)).unsubscribe, [service]);
  const activeObject = useMemo(() => state.objects.find(object => object.key === detailKey), [detailKey, state.objects]);

  if (state.loadStatus === 'loading') return <div className="dm-label-panel p-4 text-secondary">正在加载标注…</div>;
  if (state.loadStatus === 'error') return <div className="dm-label-panel p-4 text-secondary"><div className="mb-3 text-red-300">{state.loadError || '标注加载失败'}</div><button className="rounded bg-primary px-3 py-1" onClick={() => window.location.reload()}>重新加载</button></div>;

  const renderAttribute = (object: DmObjectNode, attr: DmAttribute) => {
    const value = object.form[attr.key];
    const update = (next: unknown) => service.updateObjectFormField(object.key, attr.key, next);
    if (attr.type === 'Boolean') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value === true} disabled={attr.readOnly || !service.canEdit()} onChange={event => update(event.target.checked)} />{attr.label}</label>;
    if (attr.type === 'Select' || attr.type === 'Radio' || attr.type === 'MultiSelect') return <label className="block text-xs text-secondary"><span className="mb-1 block">{attr.label}{attr.required ? ' *' : ''}</span><select className="w-full rounded border border-secondary bg-background px-2 py-1 text-primary" disabled={attr.readOnly || !service.canEdit()} multiple={attr.type === 'MultiSelect'} value={attr.type === 'MultiSelect' ? (Array.isArray(value) ? value.map(inputValue) : []) : inputValue(value)} onChange={event => update(attr.type === 'MultiSelect' ? Array.from(event.target.selectedOptions).map(option => (attr.options || []).find(item => String(item.value) === option.value)?.value ?? option.value) : (attr.options || []).find(item => String(item.value) === event.target.value)?.value ?? event.target.value)}>{(attr.options || []).map(option => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}</select></label>;
    return <label className="block text-xs text-secondary"><span className="mb-1 block">{attr.label}{attr.required ? ' *' : ''}</span><input className="w-full rounded border border-secondary bg-background px-2 py-1 text-primary" type={attr.type === 'InputNumber' ? 'number' : attr.type === 'Date' ? 'date' : 'text'} min={attr.min} max={attr.max} value={inputValue(value)} readOnly={attr.readOnly || !service.canEdit()} onChange={event => update(attr.type === 'InputNumber' ? (event.target.value === '' ? null : Number(event.target.value)) : event.target.value)} /></label>;
  };

  return <div className="dm-label-panel relative flex h-full flex-col bg-background text-primary">
    <div className="flex-1 overflow-auto p-3">
      {state.labels.map(label => <div key={label.key} className="mb-3">
        <div className="flex items-center gap-2 py-2">
          <button aria-label={`选择标签 ${label.label}`} className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => service.selectLabel(label.key)}><input type="checkbox" readOnly checked={label.key === state.activeLabelKey} /><span className="truncate">{label.label}</span><span className="text-xs text-secondary">({label.objects.length})</span></button>
          <button className="whitespace-nowrap border-l border-secondary pl-2 text-xs text-primary" disabled={!service.canEdit()} onClick={() => service.createObject(label.key)}>新建对象</button>
          <span className="text-secondary" aria-hidden="true">{label.key === state.activeLabelKey ? '⌄' : '›'}</span>
        </div>
        {label.key === state.activeLabelKey && <div className="pl-5">{label.objects.length === 0 ? <div className="py-5 text-center text-sm text-secondary">暂无对象，绘制标注后自动创建</div> : label.objects.map(object => <div key={object.key} className="mb-1 rounded border border-secondary/50"><div className={`flex items-center gap-2 px-2 py-2 ${state.activeObjectKey === object.key ? 'bg-primary/20' : ''}`}><button className="flex-1 text-left text-sm" onClick={() => service.selectObject(object.key)}>{object.label}</button><span className="text-xs text-secondary">{state.annotations.filter(annotationItem => annotationItem.objectKey === object.key).length}</span><button aria-label={`对象操作 ${object.label}`} onClick={() => { setDetailKey(object.key); setDraftName(object.label); }} className="px-1 text-secondary">⋯</button></div>{state.activeObjectKey === object.key && <div className="border-t border-secondary/50 px-2 py-1">{state.annotations.filter(annotationItem => annotationItem.objectKey === object.key).map(annotationItem => <div key={annotationItem.key} className="flex items-center gap-2 py-1 text-xs"><button className="flex-1 text-left text-secondary" onClick={() => service.selectAnnotation(annotationItem.key)}>{annotationItem.label}</button><button aria-label="删除标注" disabled={!service.canEdit()} onClick={() => service.removeAnnotation(annotationItem.key)}>×</button></div>)}</div>}</div>)}</div>}
      </div>)}
    </div>
    {activeObject && detailKey && <div className="absolute right-3 top-14 z-10 w-64 max-w-[calc(100%-24px)] rounded border border-secondary bg-background p-3 shadow-xl"><div className="mb-3 flex items-center justify-between"><span className="text-sm font-medium">对象属性</span><button aria-label="关闭对象属性" onClick={() => setDetailKey(null)}>×</button></div><input className="mb-3 w-full rounded border border-secondary bg-background px-2 py-1 text-sm" value={draftName} readOnly={!service.canEdit()} onChange={event => { setDraftName(event.target.value); service.renameObject(activeObject.key, event.target.value); }} />{(state.labels.find(label => label.key === activeObject.labelKey)?.attrs || []).map(attr => <div key={attr.key} className="mb-2">{renderAttribute(activeObject, attr)}</div>)}<label className="mt-3 block text-xs text-secondary"><span className="mb-1 block">合并到</span><select className="w-full border border-secondary bg-background px-2 py-1 text-primary" value={mergeTargetKey} onChange={event => setMergeTargetKey(event.target.value)}><option value="">选择对象</option>{state.objects.filter(object => object.labelKey === activeObject.labelKey && object.key !== activeObject.key).map(object => <option key={object.key} value={object.key}>{object.label}</option>)}</select></label><div className="mt-3 flex gap-2"><button className="border border-secondary px-2 py-1 text-xs" disabled={!service.canEdit()} onClick={() => service.deleteObject(activeObject.key)}>删除对象</button><button className="border border-secondary px-2 py-1 text-xs" disabled={!mergeTargetKey || !service.canEdit()} onClick={() => { service.mergeObject(activeObject.key, mergeTargetKey); setDetailKey(mergeTargetKey); setMergeTargetKey(''); }}>合并</button><button className="border border-secondary px-2 py-1 text-xs" onClick={() => setDetailKey(null)}>关闭</button></div></div>}
  </div>;
}
