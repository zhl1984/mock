/** 医疗设计器任务标注接口。所有请求保持同源并携带现有登录会话。 */

export type DmOption = { value: string | number | boolean; label: string };
export type DmAttribute = {
  key: string;
  label: string;
  type: 'Input' | 'InputNumber' | 'Date' | 'Boolean' | 'Select' | 'Radio' | 'MultiSelect';
  defaultValue: string | number | boolean | null | Array<string | number | boolean>;
  required: boolean;
  readOnly: boolean;
  options?: DmOption[];
  min?: number;
  max?: number;
};
export type DmLabelDefinition = { key: string; label: string; attrs: DmAttribute[] };
export type DmFrameMetadata = {
  studyInstanceUID: string;
  seriesUID: string;
  sopinstanceUID: string;
  frameOfReferenceUID: string;
};
export type DmResultObject = {
  id: string | null;
  frontId?: string | null;
  name: string | null;
  labelId: string | null;
  labelAttributes: Record<string, unknown>;
  originObjectId: string | null;
  trackId: string | null;
  reviewAction?: 'ADD' | 'MODIFY' | 'DELETE';
  classAttributes: Record<string, unknown> | null;
};
export type DmResultFrame = {
  frameId: string;
  human: { objects: DmResultObject[] };
  model: { objects: DmResultObject[] };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const id = (value: unknown, name: string): string => {
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return value;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  throw new Error(`${name} 无效`);
};

const encodeId = (value: string, name: string): number => {
  const encoded = Number(id(value, name));
  if (!Number.isSafeInteger(encoded)) throw new Error(`${name} 超出安全整数范围`);
  return encoded;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
    body: init?.body && typeof init.body !== 'string' ? JSON.stringify(init.body) : init?.body,
  });
  if (!response.ok) throw new Error(`医疗接口请求失败 (${response.status})`);
  const payload: unknown = await response.json().catch(() => null);
  if (!isRecord(payload)) throw new Error('医疗接口返回格式错误');
  const envelope = isRecord(payload.data) && 'code' in payload.data ? payload.data : payload;
  if (envelope.code !== 0 && envelope.code !== '0') {
    throw new Error(typeof envelope.message === 'string' ? envelope.message : '医疗接口请求失败');
  }
  return envelope.data as T;
}

function normalizeAttribute(raw: Record<string, unknown>): DmAttribute | null {
  const config = isRecord(raw.config) ? raw.config : {};
  const valueType = typeof config.valueType === 'string' ? config.valueType : 'TEXT';
  if (valueType === 'JSON') return null;
  const key = id(raw.attributeId, '属性 ID');
  const constraint = isRecord(config.constraint) ? config.constraint : {};
  const defaultValue = config.defaultValue;
  const base = {
    key,
    label: typeof raw.attributeName === 'string' ? raw.attributeName : key,
    required: config.required === true,
    readOnly: config.readOnly === true,
  };
  if (valueType === 'NUMBER') {
    return { ...base, type: 'InputNumber', defaultValue: typeof defaultValue === 'number' ? defaultValue : null,
      min: Number.isFinite(Number(constraint.min)) ? Number(constraint.min) : undefined,
      max: Number.isFinite(Number(constraint.max)) ? Number(constraint.max) : undefined };
  }
  if (valueType === 'BOOLEAN') return { ...base, type: 'Boolean', defaultValue: typeof defaultValue === 'boolean' ? defaultValue : null };
  if (valueType === 'DATE') return { ...base, type: 'Date', defaultValue: typeof defaultValue === 'string' ? defaultValue : null };
  if (['ENUM', 'RADIO', 'DROPDOWN', 'MULTI_SELECTION'].includes(valueType)) {
    const options = Array.isArray(constraint.options) ? constraint.options.map(option => {
      const item = isRecord(option) ? option.value : option;
      return { value: item as string | number | boolean, label: String(isRecord(option) ? option.name || option.label || item : item) };
    }) : [];
    const multiple = valueType === 'MULTI_SELECTION' || Array.isArray(defaultValue);
    return { ...base, type: multiple ? 'MultiSelect' : valueType === 'RADIO' ? 'Radio' : 'Select',
      defaultValue: multiple ? (Array.isArray(defaultValue) ? defaultValue as Array<string | number | boolean> : []) : (defaultValue as string | number | boolean | null) ?? null,
      options };
  }
  return { ...base, type: 'Input', defaultValue: typeof defaultValue === 'string' ? defaultValue : '' };
}

/** 读取任务标签配置，返回已经校验过的动态表单定义。 */
export async function loadDmLabelDefinitions(taskId: string): Promise<DmLabelDefinition[]> {
  const data = await request<unknown>(`/api/annotation-tasks/${encodeURIComponent(id(taskId, 'taskId'))}/label-config`);
  if (!isRecord(data) || !Array.isArray(data.labels)) throw new Error('任务标签配置格式错误');
  return data.labels.map(raw => {
    if (!isRecord(raw)) throw new Error('任务标签配置格式错误');
    if (!Array.isArray(raw.attributes)) throw new Error('标签属性配置格式错误');
    const attrs = [...raw.attributes].sort((left, right) => {
      const leftOrder = isRecord(left) && typeof left.sortOrder === 'number' ? left.sortOrder : Number.MAX_SAFE_INTEGER;
      const rightOrder = isRecord(right) && typeof right.sortOrder === 'number' ? right.sortOrder : Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder;
    }).map(item => {
      if (!isRecord(item)) throw new Error('标签属性配置格式错误');
      return normalizeAttribute(item);
    }).filter((item): item is DmAttribute => item !== null);
    if (typeof raw.labelName !== 'string' || !raw.labelName.trim()) throw new Error('标签名称缺失');
    return { key: id(raw.labelId, '标签 ID'), label: raw.labelName, attrs };
  });
}

/** 读取条目帧元数据，建立 SOP UID 与后端 frameId 的映射。 */
export async function loadDmFrameMetadata(itemId: string): Promise<{ bySop: Map<string, string>; byFrame: Map<string, DmFrameMetadata> }> {
  const data = await request<unknown>(`/api/annotation-tasks/ohif/metadata/${encodeURIComponent(id(itemId, 'itemId'))}`);
  if (!Array.isArray(data) || !data.length) throw new Error('当前条目没有可用影像帧');
  const bySop = new Map<string, string>();
  const byFrame = new Map<string, DmFrameMetadata>();
  data.forEach(raw => {
    if (!isRecord(raw)) throw new Error('影像帧元数据格式错误');
    const frameId = id(raw.frameId, 'frameId');
    const metadata = {
      studyInstanceUID: String(raw.studyInstanceUID || ''), seriesUID: String(raw.seriesUID || ''),
      sopinstanceUID: String(raw.sopinstanceUID || ''), frameOfReferenceUID: String(raw.frameOfReferenceUID || '')
    };
    if (Object.values(metadata).some(value => !value) || bySop.has(metadata.sopinstanceUID) || byFrame.has(frameId)) throw new Error('影像帧元数据重复或缺失');
    bySop.set(metadata.sopinstanceUID, frameId); byFrame.set(frameId, metadata);
  });
  return { bySop, byFrame };
}

/** 查询当前条目的完整人工/模型结果，空帧也必须由服务端返回。 */
export async function queryDmAnnotationResults(taskId: string, itemId: string, frameIds: string[]): Promise<DmResultFrame[]> {
  const data = await request<unknown>(`/api/annotation-tasks/${encodeURIComponent(id(taskId, 'taskId'))}/items/${encodeURIComponent(id(itemId, 'itemId'))}/annotation-results/query`, {
    method: 'POST', body: JSON.stringify({ frameIds: frameIds.map(frameId => encodeId(frameId, 'frameId')) }),
  });
  if (!isRecord(data) || !Array.isArray(data.list)) throw new Error('标注查询结果格式错误');
  if (data.itemId !== undefined && id(data.itemId, 'itemId') !== id(itemId, 'itemId')) throw new Error('标注查询返回了其他条目结果');
  const expected = new Set(frameIds);
  if (expected.size !== frameIds.length) throw new Error('查询帧 ID 重复');
  const result = data.list.map(raw => {
    if (!isRecord(raw)) throw new Error('标注帧格式错误');
    const frameId = id(raw.frameId, 'frameId');
    if (!expected.delete(frameId)) throw new Error('查询返回重复或范围外的帧');
    const parse = (value: unknown, allowModelDefault = false): DmResultObject[] => {
      if (!isRecord(value) || !Array.isArray(value.objects)) throw new Error('标注对象列表格式错误');
      return value.objects.map(item => {
        if (!isRecord(item)) throw new Error('标注对象格式错误');
        const reviewAction = item.reviewAction ?? (allowModelDefault ? 'ADD' : undefined);
        if (reviewAction !== 'ADD' && reviewAction !== 'MODIFY' && reviewAction !== 'DELETE') throw new Error('标注操作类型无效');
        if (reviewAction !== 'DELETE' && !isRecord(item.classAttributes)) throw new Error('标注几何数据缺失');
        return {
          ...item,
          id: id(item.id, '对象 ID'), name: typeof item.name === 'string' ? item.name : null,
          labelId: item.labelId == null ? null : id(item.labelId, '标签 ID'), labelAttributes: isRecord(item.labelAttributes) ? item.labelAttributes : {},
          originObjectId: item.originObjectId == null ? null : id(item.originObjectId, '来源对象 ID'), trackId: typeof item.trackId === 'string' ? item.trackId : null,
          reviewAction, classAttributes: isRecord(item.classAttributes) ? item.classAttributes : null,
        };
      });
    };
    return { frameId, human: { objects: parse(raw.human) }, model: { objects: raw.model == null ? [] : parse(raw.model, true) } };
  });
  if (expected.size) throw new Error('查询结果缺少请求帧，不能确认完整标注');
  return result;
}

/** 保存完整帧快照，返回服务端分配的新对象 ID 映射。 */
export async function saveDmAnnotationResults(taskId: string, itemId: string, frames: Array<{ frameId: string; objects: DmResultObject[] }>): Promise<unknown> {
  return request<unknown>(`/api/annotation-tasks/${encodeURIComponent(id(taskId, 'taskId'))}/items/${encodeURIComponent(id(itemId, 'itemId'))}/annotation-results/save`, {
    method: 'POST', body: JSON.stringify({ frames: frames.map(frame => ({
      frameId: encodeId(frame.frameId, 'frameId'),
      objects: frame.objects.map(object => ({
        ...object,
        id: object.id === null ? null : encodeId(object.id, '对象 ID'),
        labelId: object.labelId === null ? null : encodeId(object.labelId, '标签 ID'),
        originObjectId: object.originObjectId === null ? null : encodeId(object.originObjectId, '来源对象 ID'),
      })),
    })) }),
  });
}
