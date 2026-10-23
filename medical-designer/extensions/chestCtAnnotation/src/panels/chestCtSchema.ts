/**
 * 对齐《黄冈市中心医院 胸部CT标注产品需求规格》附录 A/B（L01–L06 / P01–P16 子集）
 */

export type LabelId = 'L01' | 'L02' | 'L03' | 'L04' | 'L05' | 'L06';

export interface LabelDef {
  id: LabelId;
  name: string;
  /** 绑定工具提示（展示用） */
  tools: string;
  /** 是否淋巴结 */
  isLymphNode?: boolean;
}

export const LABELS: LabelDef[] = [
  {
    id: 'L01',
    name: '肺结节',
    tools: '矩形定位 + 三维掩膜 + 双径测量',
  },
  {
    id: 'L06',
    name: '纵隔淋巴结',
    tools: '矩形定位 + 短径测量',
    isLymphNode: true,
  },
];

export const DENSITY_OPTIONS = ['实性结节', '纯磨玻璃结节', '部分实性结节', '无法判断'] as const;
export const LUNG_RADS_OPTIONS = ['0', '1', '2', '3', '4A', '4B', '4X'] as const;
export const LOBE_OPTIONS = [
  '右肺上叶',
  '右肺中叶',
  '右肺下叶',
  '左肺上叶',
  '左肺下叶',
] as const;
export const SEGMENT_OPTIONS = [
  '右肺上叶尖段S1',
  '右肺上叶后段S2',
  '右肺上叶前段S3',
  '右肺中叶外侧段S4',
  '右肺中叶内侧段S5',
  '右肺下叶背段S6',
  '右肺下叶内基底段S7',
  '右肺下叶前基底段S8',
  '右肺下叶外基底段S9',
  '右肺下叶后基底段S10',
  '左肺上叶尖后段S1+2',
  '左肺上叶前段S3',
  '左肺上叶上舌段S4',
  '左肺上叶下舌段S5',
  '左肺下叶背段S6',
  '左肺下叶内前基底段S7+8',
  '左肺下叶外基底段S9',
  '左肺下叶后基底段S10',
] as const;
export const MORPH_OPTIONS = [
  '分叶征',
  '毛刺征',
  '空泡征',
  '空洞',
  '钙化',
  '脂肪',
  '血管集束征',
  '空气支气管征',
  '胸膜凹陷征',
  '支气管截断征',
] as const;
export const CALC_MORPH_OPTIONS = ['中央', '层状', '爆米花', '弥漫'] as const;
export const STATION_OPTIONS = [
  '1L',
  '1R',
  '2L',
  '2R',
  '3A',
  '3P',
  '4L',
  '4R',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
] as const;

export function getLabelDef(id?: string): LabelDef {
  return LABELS.find(l => l.id === id) || LABELS[0];
}

/** 从 OHIF measurement 尽量解析长短径(mm) */
export function extractDiameters(measurement: any): { longMm?: number; shortMm?: number } {
  if (!measurement) return {};
  const data = measurement.data || measurement;
  let longMm: number | undefined;
  let shortMm: number | undefined;

  const num = (v: any) => {
    if (v == null || v === '') return undefined;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : undefined;
  };

  /** Bidirectional: length/width → 长径取较大值、短径取较小值 */
  const applyLengthWidth = (lengthVal: any, widthVal: any) => {
    const L = num(lengthVal);
    const W = num(widthVal);
    if (L == null && W == null) return;
    if (L != null && W != null) {
      longMm = longMm ?? Math.max(L, W);
      shortMm = shortMm ?? Math.min(L, W);
      return;
    }
    longMm = longMm ?? L ?? W;
    shortMm = shortMm ?? W;
  };

  if (data?.longestDiameter != null || measurement?.longestDiameter != null) {
    longMm = num(data?.longestDiameter ?? measurement?.longestDiameter);
  }
  if (data?.shortestDiameter != null || measurement?.shortestDiameter != null) {
    shortMm = num(data?.shortestDiameter ?? measurement?.shortestDiameter);
  }

  // Cornerstone Bidirectional：measurement.data === cachedStats
  // 形态为 { [targetId]: { length, width, unit } }，也可能直接挂 length/width
  const statsRoot =
    data?.cachedStats && typeof data.cachedStats === 'object' ? data.cachedStats : data;
  if ((longMm == null || shortMm == null) && statsRoot && typeof statsRoot === 'object') {
    if (statsRoot.length != null || statsRoot.width != null) {
      applyLengthWidth(statsRoot.length, statsRoot.width);
    } else if (!Array.isArray(statsRoot)) {
      for (const key of Object.keys(statsRoot)) {
        const s = statsRoot[key];
        if (!s || typeof s !== 'object') continue;
        if (s.length == null && s.width == null && s.longestDiameter == null) continue;
        if (s.longestDiameter != null || s.shortestDiameter != null) {
          longMm = longMm ?? num(s.longestDiameter);
          shortMm = shortMm ?? num(s.shortestDiameter);
        }
        applyLengthWidth(s.length, s.width);
        if (longMm != null && shortMm != null) break;
      }
    }
  }

  // Length 工具：顶层只有一条 length
  if (longMm == null && (data?.length != null || measurement?.length != null)) {
    // 避免把 Object.keys 的 length 误读：仅当为数字/数字字符串时采纳
    const top = data?.length ?? measurement?.length;
    if (typeof top === 'number' || (typeof top === 'string' && top.trim() !== '')) {
      longMm = num(top);
    }
  }

  // 旧版 mainAxis / secondaryAxis
  if (longMm == null && data?.cachedStats?.mainAxis?.length != null) {
    longMm = num(data.cachedStats.mainAxis.length);
  }
  if (shortMm == null && data?.cachedStats?.secondaryAxis?.length != null) {
    shortMm = num(data.cachedStats.secondaryAxis.length);
  }

  // displayText：数组，或 { primary: ['L: 12.3 mm', 'W: 8.1 mm'], secondary: [...] }
  // 也兼容汉化后的「长径:」「短径:」「长度」
  if (longMm == null || shortMm == null) {
    const texts: string[] = [];
    const dt = measurement?.displayText;
    if (Array.isArray(dt)) {
      texts.push(...dt.map(String));
    } else if (dt && typeof dt === 'object') {
      if (Array.isArray(dt.primary)) texts.push(...dt.primary.map(String));
      if (Array.isArray(dt.secondary)) texts.push(...dt.secondary.map(String));
    }
    let parsedL: number | undefined;
    let parsedW: number | undefined;
    for (const t of texts) {
      const lMatch = t.match(/(?:^|\s)(?:L|长径|长度)\s*[:：]?\s*([\d.]+)/i);
      const wMatch = t.match(/(?:^|\s)(?:W|短径|宽度)\s*[:：]?\s*([\d.]+)/i);
      if (lMatch) parsedL = parsedL ?? num(lMatch[1]);
      if (wMatch) parsedW = parsedW ?? num(wMatch[1]);
      if (parsedL == null && parsedW == null) {
        const m = t.match(/([\d.]+)\s*mm/i);
        if (m) parsedL = parsedL ?? num(m[1]);
      }
    }
    applyLengthWidth(parsedL, parsedW);
  }

  return { longMm, shortMm };
}

export interface ChestCtForm {
  labelId?: LabelId;
  /** 结节对象 ID：同一病灶的 bbox/RECIST/mask 共享此 ID */
  objectId?: string;
  /** 当前测量在对象中的角色 */
  toolRole?: 'bbox' | 'recist' | 'mask' | 'other';
  linkedTools?: { uid: string; toolName: string; role: string }[];
  densityType?: string;
  longMm?: number | string;
  shortMm?: number | string;
  volumeCm3?: number | string;
  meanHu?: number | string;
  maxHu?: number | string;
  minHu?: number | string;
  lungRads?: string;
  lobe?: string;
  segment?: string;
  morphSigns?: string[];
  solidPct?: number | string;
  station?: string;
  calcMorph?: string;
  sliceStart?: number | string;
  sliceEnd?: number | string;
  hasBbox?: boolean;
  hasMask?: boolean;
  hasRecist?: boolean;
  /** 关联的分割 */
  segmentationId?: string;
  segmentIndex?: number;
  remark?: string;
  submitStatus?: 'draft' | 'ready' | 'blocked';
  blockReasons?: string[];
}

/** 提交前校验，返回阻断原因列表（空=可通过） */
export function validateChestCt(form: ChestCtForm, toolName?: string): string[] {
  const reasons: string[] = [];
  const label = getLabelDef(form.labelId);
  const longMm = parseFloat(String(form.longMm ?? ''));
  const shortMm = parseFloat(String(form.shortMm ?? ''));
  const volume = parseFloat(String(form.volumeCm3 ?? ''));
  const solidPct = parseFloat(String(form.solidPct ?? ''));

  if (!form.labelId) reasons.push('未选择标签');

  if (label.isLymphNode) {
    if (!Number.isFinite(shortMm) || shortMm <= 0) reasons.push('淋巴结短径必填且须>0');
    if (!form.station) reasons.push('淋巴结分区(Station)必填');
  } else {
    if (!form.densityType) reasons.push('密度类型必填');
    if (!form.lobe) reasons.push('位置-肺叶必填');
    if (!Number.isFinite(longMm) || longMm <= 0) reasons.push('长径必填且须>0');
    if (!Number.isFinite(shortMm) || shortMm <= 0) reasons.push('短径必填且须>0');
    if (Number.isFinite(longMm) && Number.isFinite(shortMm) && longMm < shortMm) {
      reasons.push('长径不能短于短径');
    }
    if (!form.lungRads) reasons.push('Lung-RADS 分级必填');
    if (
      form.densityType === '部分实性结节' &&
      (!Number.isFinite(solidPct) || solidPct < 0 || solidPct > 100)
    ) {
      reasons.push('部分实性结节须填写实性成分占比(0-100%)');
    }
  }

  if (Number.isFinite(volume) && volume <= 0) reasons.push('体积必须>0');

  // 工具齐套：肺结节需定位框、三维掩膜和双径测量。
  const isBidirectional = /Bidirectional/i.test(toolName || '');
  const isRect = /Rectangle|Elliptical|Circle/i.test(toolName || '');
  if (!label.isLymphNode) {
    const hasBbox = !!form.hasBbox || isRect || isBidirectional;
    const hasRecist = !!form.hasRecist || isBidirectional;
    if (!hasBbox) reasons.push('缺少bbox（请用矩形/椭圆定位）');
    if (!form.hasMask) reasons.push('缺少三维掩膜（请用掩膜画刷完成勾画）');
    if (!hasRecist) reasons.push('缺少双径测量（请使用双向测量工具）');
  }

  return reasons;
}

