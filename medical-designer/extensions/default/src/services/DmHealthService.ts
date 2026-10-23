import { PubSubService } from '@ohif/core';
import { eventTarget } from '@cornerstonejs/core';
import { annotation, Enums } from '@cornerstonejs/tools';
import { DmAttribute, DmFrameMetadata, DmLabelDefinition, DmResultObject, loadDmFrameMetadata, loadDmLabelDefinitions, queryDmAnnotationResults, saveDmAnnotationResults } from '../api/dmHealthApi';

export type DmAnnotationNode = { key: string; label: string; objectKey: string };
export type DmObjectNode = { key: string; label: string; labelKey: string; form: Record<string, unknown> };
export type DmHealthSnapshot = {
  labels: Array<DmLabelDefinition & { objects: DmObjectNode[] }>;
  objects: DmObjectNode[];
  annotations: DmAnnotationNode[];
  activeLabelKey: string | null;
  activeObjectKey: string | null;
  activeAnnotationUID: string | null;
  loadStatus: 'idle' | 'loading' | 'ready' | 'error';
  loadError: string | null;
  isSaving: boolean;
  taskId: string;
  itemId: string;
  studyInstanceUID: string;
};

const EVENTS = { STATE_CHANGED: 'event::dmhealth:statechanged' };
const businessTools = new Set(['ReferenceLines', 'Crosshairs']);
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

type Binding = { frameId: string; record: DmResultObject };

/** 任务标注状态服务：连接 Cornerstone 几何、动态标签树以及任务结果接口。 */
export class DmHealthService extends PubSubService {
  static readonly REGISTRATION = {
    name: 'dmHealthService',
    create: ({ servicesManager, extensionManager }: { servicesManager: AppTypes.ServicesManager; extensionManager: AppTypes.ExtensionManager }) => new DmHealthService({}, servicesManager, extensionManager),
  };
  static readonly EVENTS = EVENTS;
  private session: {
    labels: DmLabelDefinition[]; objects: DmObjectNode[]; annotations: DmAnnotationNode[];
    activeLabelKey: string | null; activeObjectKey: string | null; activeAnnotationUID: string | null;
    taskId: string; itemId: string; studyInstanceUID: string; loadStatus: DmHealthSnapshot['loadStatus']; loadError: string | null; isSaving: boolean;
    frameBySop: Map<string, string>; frameMetadata: Map<string, DmFrameMetadata>; bindings: Map<string, Binding>; tombstones: Map<string, DmResultObject[]>; saveIdentityUncertain: boolean;
  } = this.emptySession();
  private version = 0;
  private readonly servicesManager: AppTypes.ServicesManager;
  private readonly extensionManager: AppTypes.ExtensionManager;

  constructor(_configuration: Record<string, unknown>, servicesManager: AppTypes.ServicesManager, extensionManager: AppTypes.ExtensionManager) {
    super(EVENTS);
    this.servicesManager = servicesManager;
    this.extensionManager = extensionManager;
    [Enums.Events.ANNOTATION_COMPLETED, Enums.Events.ANNOTATION_REMOVED, Enums.Events.ANNOTATION_SELECTION_CHANGE].forEach(eventName => eventTarget.addEventListener(eventName, this.handleCornerstoneEvent));
  }

  private emptySession() {
    return { labels: [], objects: [], annotations: [], activeLabelKey: null, activeObjectKey: null, activeAnnotationUID: null, taskId: '', itemId: '', studyInstanceUID: '', loadStatus: 'idle' as const, loadError: null, isSaving: false, frameBySop: new Map<string, string>(), frameMetadata: new Map<string, DmFrameMetadata>(), bindings: new Map<string, Binding>(), tombstones: new Map<string, DmResultObject[]>(), saveIdentityUncertain: false };
  }

  /** 面板使用的不可变快照，避免组件直接改写服务内部状态。 */
  getSnapshot(): DmHealthSnapshot {
    const labels = this.session.labels.map(label => ({ ...label, attrs: [...label.attrs], objects: this.session.objects.filter(object => object.labelKey === label.key) }));
    return { labels, objects: [...this.session.objects], annotations: [...this.session.annotations], activeLabelKey: this.session.activeLabelKey, activeObjectKey: this.session.activeObjectKey, activeAnnotationUID: this.session.activeAnnotationUID, loadStatus: this.session.loadStatus, loadError: this.session.loadError, isSaving: this.session.isSaving, taskId: this.session.taskId, itemId: this.session.itemId, studyInstanceUID: this.session.studyInstanceUID };
  }
  private changed() { this._broadcastEvent(EVENTS.STATE_CHANGED, this.getSnapshot()); }

  private handleCornerstoneEvent = (event: Event) => {
    if (this.session.loadStatus !== 'ready') return;
    const detail = (event as CustomEvent).detail as Record<string, unknown> | undefined;
    const annotationValue = detail?.annotation as Record<string, unknown> | undefined;
    const added = Array.isArray(detail?.added) ? detail.added[0] : undefined;
    const removed = Array.isArray(detail?.removed) ? detail.removed[0] : undefined;
    const changedAnnotation = isRecord(added) ? added : annotationValue;
    const uid = typeof changedAnnotation?.annotationUID === 'string' ? changedAnnotation.annotationUID : typeof detail?.annotationUID === 'string' ? detail.annotationUID : typeof removed === 'string' ? removed : '';
    if (!uid || uid.startsWith('model-')) return;
    if (event.type === Enums.Events.ANNOTATION_COMPLETED) {
      const toolName = String((annotationValue?.metadata as Record<string, unknown> | undefined)?.toolName || '');
      if (!businessTools.has(toolName)) this.attachAnnotation(uid, toolName);
    } else if (event.type === Enums.Events.ANNOTATION_REMOVED) {
      this.session.annotations = this.session.annotations.filter(item => item.key !== uid);
      this.recordDeletion(uid);
      this.session.activeAnnotationUID = this.session.activeAnnotationUID === uid ? null : this.session.activeAnnotationUID;
    } else if (event.type === Enums.Events.ANNOTATION_SELECTION_CHANGE) {
      this.session.activeAnnotationUID = uid;
      const node = this.session.annotations.find(item => item.key === uid);
      this.session.activeObjectKey = node?.objectKey || null;
    }
    this.changed();
  };

  private attachAnnotation(uid: string, toolName: string) {
    if (this.session.annotations.some(item => item.key === uid)) return;
    const label = this.session.labels.find(item => item.key === this.session.activeLabelKey) || this.session.labels[0];
    if (!label) return;
    let object = this.session.objects.find(item => item.key === this.session.activeObjectKey && item.labelKey === label.key);
    if (!object) {
      const prefix = `${label.label} `;
      const used = new Set(this.session.objects.filter(item => item.labelKey === label.key).map(item => Number(item.label.replace(prefix, ''))));
      let index = 1; while (used.has(index)) index += 1;
      object = { key: `object-${crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`}`, label: `${prefix}${index}`, labelKey: label.key, form: Object.fromEntries(label.attrs.map(attr => [attr.key, attr.defaultValue])) };
      this.session.objects = [...this.session.objects, object];
    }
    this.session.annotations = [...this.session.annotations, { key: uid, label: toolName || '标注', objectKey: object.key }];
    this.session.activeObjectKey = object.key; this.session.activeAnnotationUID = uid;
  }

  private recordDeletion(uid: string) {
    const binding = this.session.bindings.get(uid);
    if (!binding) return;
    const deleted = { ...clone(binding.record), reviewAction: 'DELETE' as const, classAttributes: null };
    const records = this.session.tombstones.get(binding.frameId) || [];
    if (!records.some(record => record.id === deleted.id)) this.session.tombstones.set(binding.frameId, [...records, deleted]);
  }

  /** 初始化当前任务，任何接口失败都保留错误态并禁止保存。 */
  async loadAnnotations({ taskId, itemId, studyInstanceUID }: { taskId: string; itemId: string; studyInstanceUID: string }) {
    const version = ++this.version;
    this.session.annotations.forEach(item => annotation.state.removeAnnotation(item.key));
    this.session = { ...this.emptySession(), taskId, itemId, studyInstanceUID, loadStatus: 'loading' };
    this.changed();
    try {
      const [labels, mapping] = await Promise.all([loadDmLabelDefinitions(taskId), loadDmFrameMetadata(itemId)]);
      const frames = await queryDmAnnotationResults(taskId, itemId, [...mapping.byFrame.keys()]);
      if (version !== this.version) return;
      this.session.labels = labels; this.session.frameBySop = mapping.bySop; this.session.frameMetadata = mapping.byFrame;
      this.hydrate(frames);
      if (studyInstanceUID && ![...mapping.byFrame.values()].some(frame => frame.studyInstanceUID === studyInstanceUID)) {
        throw new Error('当前任务帧与打开的 Study 不匹配');
      }
      this.session.activeLabelKey = labels[0]?.key || null; this.session.loadStatus = 'ready'; this.changed();
    } catch (error) {
      if (version !== this.version) return;
      this.session.annotations.forEach(item => annotation.state.removeAnnotation(item.key));
      this.session.objects = []; this.session.annotations = []; this.session.bindings.clear();
      this.session.loadStatus = 'error'; this.session.loadError = error instanceof Error ? error.message : '标注加载失败'; this.changed(); throw error;
    }
  }

  private hydrate(frames: Array<{ frameId: string; human: { objects: DmResultObject[] }; model: { objects: DmResultObject[] } }>) {
    const grouped = new Map<string, DmObjectNode>();
    frames.forEach(frame => {
      frame.human.objects.forEach(record => {
      if (record.reviewAction === 'DELETE') {
        const list = this.session.tombstones.get(frame.frameId) || []; this.session.tombstones.set(frame.frameId, [...list, clone(record)]); return;
      }
      if (!record.classAttributes) throw new Error('已有标注缺少几何数据，无法安全加载');
      const attrs = record.classAttributes.annotationJson && typeof record.classAttributes.annotationJson === 'object' ? record.classAttributes.annotationJson as Record<string, unknown> : record.classAttributes;
      const uid = typeof attrs.annotationUID === 'string' ? attrs.annotationUID : '';
      if (!uid) throw new Error('已有标注缺少 annotationUID');
      const objectKey = record.trackId || `record-${record.id || uid}`;
      const label = this.session.labels.find(item => item.key === record.labelId) || { key: record.labelId || 'unknown', label: '未分类', attrs: [] };
      if (!grouped.has(objectKey)) grouped.set(objectKey, { key: objectKey, label: record.name || `${label.label} 1`, labelKey: label.key, form: clone(record.labelAttributes) });
      if (uid) {
        const metadata = attrs.metadata;
        if (!isRecord(metadata) || typeof metadata.FrameOfReferenceUID !== 'string') throw new Error('已有标注缺少有效空间信息');
        annotation.state.addAnnotation(clone(attrs) as Parameters<typeof annotation.state.addAnnotation>[0], metadata.FrameOfReferenceUID);
        this.session.annotations.push({ key: uid, label: String(metadata.toolName || '标注'), objectKey });
        this.session.bindings.set(uid, { frameId: frame.frameId, record: clone(record) });
      }
      });
      frame.model.objects.forEach(record => {
        if (!record.classAttributes || record.reviewAction === 'DELETE' || !record.labelId || !record.id) return;
        const attributes = record.classAttributes;
        const toolName = typeof attributes.type === 'string' ? attributes.type : '';
        const points = attributes.points;
        if (!toolName || !Array.isArray(points) || !points.every(point => Array.isArray(point) && point.every(Number.isFinite))) {
          throw new Error('模型标注几何数据格式无效');
        }
        const metadata = this.session.frameMetadata.get(frame.frameId);
        if (!metadata) throw new Error('模型标注帧映射缺失');
        const label = this.session.labels.find(item => item.key === record.labelId);
        if (!label) throw new Error(`模型标注标签 ${record.labelId} 不在当前任务配置中`);
        const objectKey = record.trackId || `model-object-${record.id}`;
        if (!grouped.has(objectKey)) grouped.set(objectKey, {
          key: objectKey,
          label: record.name || `${label.label} ${record.trackId || ''}`.trim(),
          labelKey: label.key,
          form: clone(record.labelAttributes),
        });
        const annotationUID = `model-${record.id}`;
        const root = this.resolveWadoRoot();
        if (!root) throw new Error('当前 DICOM 数据源缺少 wadoRoot，无法恢复模型标注');
        const wadoRoot = root.endsWith('/') ? root.slice(0, -1) : root;
        const geometry = {
          annotationUID,
          data: { handles: { points, activeHandleIndex: null } },
          metadata: {
            toolName,
            referencedImageId: `wadors:${wadoRoot}/studies/${metadata.studyInstanceUID}/series/${metadata.seriesUID}/instances/${metadata.sopinstanceUID}/frames/1`,
            FrameOfReferenceUID: metadata.frameOfReferenceUID,
          },
        };
        if (!annotation.state.getAnnotation(annotationUID)) annotation.state.addAnnotation(geometry as Parameters<typeof annotation.state.addAnnotation>[0], metadata.frameOfReferenceUID);
        this.session.annotations.push({ key: annotationUID, label: toolName, objectKey });
      });
    });
    this.session.objects = [...grouped.values()];
  }

  private resolveWadoRoot() {
    const dataSource = this.extensionManager.getActiveDataSource?.()[0];
    const configuredRoot = dataSource?.getConfig?.()?.wadoRoot;
    if (typeof configuredRoot === 'string' && configuredRoot.trim()) return configuredRoot.trim();
    const appConfig = (window as Window & { config?: { dataSources?: Array<{ configuration?: { wadoRoot?: string } }> } }).config;
    const sources = appConfig?.dataSources;
    const root = sources?.map(source => source.configuration?.wadoRoot).find(value => typeof value === 'string' && value.trim());
    return typeof root === 'string' ? root.trim() : '';
  }

  canEdit() { return this.session.loadStatus === 'ready' && !this.session.saveIdentityUncertain && new URLSearchParams(window.location.search).get('mode') !== 'qc'; }
  selectLabel(key: string) { if (this.session.loadStatus !== 'ready' || !this.session.labels.some(label => label.key === key)) return; this.session.activeLabelKey = key; this.session.activeObjectKey = null; this.session.activeAnnotationUID = null; this.changed(); }
  selectObject(key: string | null) { this.session.activeObjectKey = this.session.activeObjectKey === key ? null : key; const object = this.session.objects.find(item => item.key === key); if (object) this.session.activeLabelKey = object.labelKey; this.changed(); }
  createObject(labelKey = this.session.activeLabelKey) { const label = this.session.labels.find(item => item.key === labelKey); if (!label || !this.canEdit()) return; const index = this.session.objects.filter(item => item.labelKey === label.key).length + 1; const object = { key: `object-${crypto.randomUUID?.() || Date.now()}`, label: `${label.label} ${index}`, labelKey: label.key, form: Object.fromEntries(label.attrs.map(attr => [attr.key, attr.defaultValue])) }; this.session.objects = [...this.session.objects, object]; this.session.activeObjectKey = object.key; this.changed(); }
  renameObject(key: string, label: string) { if (!this.canEdit()) return; this.session.objects = this.session.objects.map(item => item.key === key ? { ...item, label } : item); this.changed(); }
  mergeObject(sourceKey: string, targetKey: string) {
    if (!this.canEdit() || sourceKey === targetKey) return;
    const source = this.session.objects.find(item => item.key === sourceKey);
    const target = this.session.objects.find(item => item.key === targetKey);
    if (!source || !target || source.labelKey !== target.labelKey) return;
    this.session.annotations = this.session.annotations.map(item => item.objectKey === sourceKey ? { ...item, objectKey: targetKey } : item);
    this.session.objects = this.session.objects.filter(item => item.key !== sourceKey);
    if (this.session.activeObjectKey === sourceKey) this.session.activeObjectKey = targetKey;
    this.changed();
  }
  updateObjectFormField(key: string, field: string, value: unknown) { if (!this.canEdit()) return; const object = this.session.objects.find(item => item.key === key); const definition = this.session.labels.find(label => label.key === object?.labelKey)?.attrs.find(attribute => attribute.key === field); if (!object || !definition || definition.readOnly || value === undefined) return; this.session.objects = this.session.objects.map(item => item.key === key ? { ...item, form: { ...item.form, [field]: clone(value) } } : item); this.session.annotations.filter(item => item.objectKey === key).forEach(item => { const binding = this.session.bindings.get(item.key); if (binding) binding.record = { ...binding.record, labelAttributes: { ...binding.record.labelAttributes, [field]: clone(value) } }; }); this.changed(); }
  deleteObject(key: string) { if (!this.canEdit()) return; this.session.annotations.filter(item => item.objectKey === key).forEach(item => { this.recordDeletion(item.key); annotation.state.removeAnnotation(item.key); }); this.session.objects = this.session.objects.filter(item => item.key !== key); this.session.annotations = this.session.annotations.filter(item => item.objectKey !== key); this.session.activeObjectKey = null; this.changed(); }
  removeAnnotation(uid: string) { if (!this.canEdit()) return; this.recordDeletion(uid); annotation.state.removeAnnotation(uid); this.session.annotations = this.session.annotations.filter(item => item.key !== uid); this.changed(); }
  selectAnnotation(uid: string) { const node = this.session.annotations.find(item => item.key === uid); if (!node) return; this.session.activeAnnotationUID = uid; this.session.activeObjectKey = node.objectKey; annotation.selection.setAnnotationSelected(uid, true); this.servicesManager.services.measurementService?.jumpToMeasurement(this.servicesManager.services.viewportGridService?.getActiveViewportId() || '', uid); this.changed(); }

  /** 保存所有受本服务管理的帧，保留已有 ID 并对删除提交 DELETE 动作。 */
  async saveAnnotations() {
    if (!this.canEdit() || this.session.isSaving) throw new Error('标注未加载完成或当前模式不允许保存');
    const version = this.version; this.session.isSaving = true; this.changed();
    let requestStarted = false;
    try {
      const frameMap = new Map<string, DmResultObject[]>();
      this.session.bindings.forEach(binding => { if (!frameMap.has(binding.frameId)) frameMap.set(binding.frameId, []); });
      this.session.tombstones.forEach((records, frameId) => frameMap.set(frameId, records.map(record => clone(record))));
      this.session.annotations.forEach(node => {
        if (node.key.startsWith('model-')) return;
        const annotationValue = annotation.state.getAnnotation(node.key) as Record<string, unknown> | undefined; const binding = this.session.bindings.get(node.key); if (!annotationValue && !binding) return;
        const object = this.session.objects.find(item => item.key === node.objectKey); if (!object) return;
        const existing = binding?.record; const frameId = binding?.frameId || this.frameByAnnotation(node.key); if (!frameId) return;
        const attrs = annotationValue || existing?.classAttributes; if (!attrs) return;
        const toolMetadata = isRecord(attrs.metadata) ? attrs.metadata : {};
        const annotationData = isRecord(attrs.data) ? attrs.data : {};
        const handles = isRecord(annotationData.handles) ? annotationData.handles : {};
        const record: DmResultObject = { id: existing?.id || null, frontId: existing?.id ? null : node.key, name: object.label, labelId: object.labelKey, labelAttributes: clone(existing?.labelAttributes ?? object.form), originObjectId: existing?.originObjectId || null, trackId: existing?.trackId || object.key, reviewAction: existing?.id ? 'MODIFY' : 'ADD', classAttributes: { ...(existing?.classAttributes || {}), annotationJson: clone(attrs), type: toolMetadata.toolName, points: handles.points } };
        const frameObjects = frameMap.get(frameId);
        if (frameObjects) frameObjects.push(record);
        else frameMap.set(frameId, [record]);
      });
      const frames = [...frameMap.entries()].map(([frameId, objects]) => ({ frameId, objects }));
      if (!frames.length) return { emptyObjectCount: this.session.objects.length };
      requestStarted = true;
      const result = await saveDmAnnotationResults(this.session.taskId, this.session.itemId, frames);
      if (version !== this.version) return { stale: true };
      if (!isRecord(result) || !Array.isArray(result.frames)) throw new Error('保存成功但服务端未返回 ID 映射，请重新加载后确认结果');
      const mappings = new Map<string, string>();
      result.frames.forEach(frame => {
        if (!isRecord(frame) || !Array.isArray(frame.idMappings)) throw new Error('保存成功但 ID 映射格式无效，请重新加载后确认结果');
        frame.idMappings.forEach(mapping => {
          if (!isRecord(mapping) || typeof mapping.frontId !== 'string') throw new Error('保存成功但 ID 映射格式无效，请重新加载后确认结果');
          mappings.set(`${String(frame.frameId)}:${mapping.frontId}`, String(mapping.objectId));
        });
      });
      for (const frame of frames) for (const record of frame.objects) {
        if (record.id !== null || record.reviewAction === 'DELETE') continue;
        const mappedId = mappings.get(`${frame.frameId}:${record.frontId}`);
        if (!mappedId || !/^[1-9]\\d*$/.test(mappedId)) throw new Error('保存成功但新增对象缺少有效 ID 映射，请重新加载后确认结果');
        const node = this.session.annotations.find(item => item.key === record.frontId);
        if (node) this.session.bindings.set(node.key, { frameId: frame.frameId, record: { ...record, id: mappedId, frontId: null, reviewAction: 'MODIFY' } });
      }
      if (version === this.version) {
        this.session.tombstones.clear();
        this.session.isSaving = false;
        this.changed();
      }
      return result;
    } catch (error) {
      if (requestStarted && version === this.version) {
        this.session.saveIdentityUncertain = true;
        this.changed();
      }
      throw error;
    } finally { if (version === this.version && this.session.isSaving) { this.session.isSaving = false; this.changed(); } }
  }
  private frameByAnnotation(uid: string) { const raw = annotation.state.getAnnotation(uid) as Record<string, unknown> | undefined; const imageId = String((raw?.metadata as Record<string, unknown> | undefined)?.referencedImageId || ''); const match = imageId.match(/\/instances\/([^/]+)\/frames/); return match ? this.session.frameBySop.get(match[1]) : undefined; }
}

export default DmHealthService;
