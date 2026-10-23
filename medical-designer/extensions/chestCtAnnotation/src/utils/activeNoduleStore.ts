import type { ChestCtForm, LabelId } from '../panels/chestCtSchema';
import { getLabelDef } from '../panels/chestCtSchema';

export type GuideStep = 'bbox' | 'mask' | 'recist' | 'attrs' | 'done';

export interface NoduleShell {
  objectId: string;
  labelId: LabelId;
  name: string;
  createdAt: number;
  /** 空壳阶段属性也落这里，绑几何时合并进 measurement */
  attrs: ChestCtForm;
}

export interface ActiveNoduleState {
  activeObjectId: string | null;
  /** 下一次画定位框时创建的对象类型 */
  nextLabelId: LabelId;
  guideStep: GuideStep;
  shells: Record<string, NoduleShell>;
  /**
   * 新建空结节后锁定焦点：禁止「当前选中的旧测量」把活动结节抢回去。
   * 画上第一笔几何 / 用户点选其它结节列表项后解除。
   */
  holdFocus: boolean;
}

type Listener = () => void;

const state: ActiveNoduleState = {
  activeObjectId: null,
  nextLabelId: 'L01',
  guideStep: 'bbox',
  shells: {},
  holdFocus: false,
};

const listeners = new Set<Listener>();
let seq = 0;

function makeObjectId(): string {
  return `NOD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function emit() {
  listeners.forEach(fn => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

export function subscribeActiveNodule(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getActiveNoduleState(): ActiveNoduleState {
  return state;
}

export function getActiveObjectId(): string | null {
  return state.activeObjectId;
}

export function getNextLabelId(): LabelId {
  return state.nextLabelId;
}

export function setNextLabelId(labelId: LabelId) {
  if (state.nextLabelId === labelId) return;
  state.nextLabelId = labelId;
  emit();
}

export function setActiveObjectId(
  objectId: string | null,
  guideStep?: GuideStep,
  opts?: { holdFocus?: boolean }
) {
  const same = state.activeObjectId === objectId;
  const nextHold = opts?.holdFocus ?? false;
  const holdChanged = state.holdFocus !== nextHold;
  state.activeObjectId = objectId;
  state.holdFocus = nextHold;
  if (guideStep) {
    if (state.guideStep !== guideStep) state.guideStep = guideStep;
  } else if (objectId && !same) {
    state.guideStep = 'bbox';
  }
  if (!same || guideStep || holdChanged) emit();
}

export function isFocusHeld(): boolean {
  return state.holdFocus;
}

export function releaseFocusHold() {
  if (!state.holdFocus) return;
  state.holdFocus = false;
  emit();
}

export function setGuideStep(step: GuideStep) {
  if (state.guideStep === step) return;
  state.guideStep = step;
  emit();
}

export function getShell(objectId: string): NoduleShell | undefined {
  return state.shells[objectId];
}

export function listShells(): NoduleShell[] {
  return Object.values(state.shells).sort((a, b) => a.createdAt - b.createdAt);
}

export function patchShellAttrs(objectId: string, patch: ChestCtForm) {
  const shell = state.shells[objectId];
  if (!shell) return;
  if (patch.labelId) shell.labelId = patch.labelId as LabelId;
  shell.attrs = { ...shell.attrs, ...patch, objectId };
  emit();
}

export function getShellAttrs(objectId: string): ChestCtForm {
  const shell = state.shells[objectId];
  if (!shell) return {};
  return { ...shell.attrs, objectId, labelId: shell.labelId };
}

/** Mode 进出 / 测量清空时复位 */
export function clearAllShells() {
  state.shells = {};
  state.activeObjectId = null;
  state.nextLabelId = 'L01';
  state.guideStep = 'bbox';
  state.holdFocus = false;
  seq = 0;
  emit();
}

/** 画框优先：完成定位框后自动生成对象，后续几何自动归入 */
export function createShellNodule(labelId: LabelId = 'L01'): NoduleShell {
  seq += 1;
  const def = getLabelDef(labelId);
  const objectId = makeObjectId();
  const shell: NoduleShell = {
    objectId,
    labelId,
    name: `${def.name} #${seq}`,
    createdAt: Date.now(),
    attrs: {
      objectId,
      labelId,
    },
  };
  state.shells[objectId] = shell;
  state.activeObjectId = objectId;
  state.guideStep = 'bbox';
  state.holdFocus = true;
  emit();
  return shell;
}

export function ensureShellFromMeta(objectId: string, labelId?: LabelId, nameHint?: string) {
  if (!objectId) return undefined;
  if (state.shells[objectId]) return state.shells[objectId];
  seq += 1;
  const lid = (labelId || 'L01') as LabelId;
  const def = getLabelDef(lid);
  const shell: NoduleShell = {
    objectId,
    labelId: lid,
    name: nameHint || `${def.name} #${seq}`,
    createdAt: Date.now(),
    attrs: { objectId, labelId: lid },
  };
  state.shells[objectId] = shell;
  emit();
  return shell;
}

export function removeShell(objectId: string) {
  delete state.shells[objectId];
  if (state.activeObjectId === objectId) {
    state.activeObjectId = null;
    state.holdFocus = false;
  }
  emit();
}

/** 肺结节标注引导：定位框 → 三维掩膜 → 双径测量 → 属性。 */
export function guideTipText(
  step: GuideStep,
  opts?: { isLymph?: boolean; skipRecist?: boolean }
): string {
  if (opts?.isLymph) {
    if (step === 'bbox') return '已创建淋巴结：请先画矩形定位';
    if (step === 'recist') return '已定位：请用双向测量或长度工具测短径';
    if (step === 'attrs') return '几何已齐：请补全 Station 与属性';
    return '可继续校验/导出，或新建下一个';
  }
  switch (step) {
    case 'bbox':
      return '请在主视口画定位框；完成后系统会自动创建肺结节对象';
    case 'mask':
      return '已定位：点「勾画掩膜」继续标注，滚轮切层可连续勾画；画框可用「复制到上一层/下一层」';
    case 'recist':
      return opts?.skipRecist
        ? '请补全属性'
        : '掩膜已完成：请使用双向测量工具完成长短径测量';
    case 'attrs':
      return '几何标注已齐：请补全密度类型、肺叶、影像征象和 Lung-RADS 分级';
    default:
      return '可继续校验/导出，或新建下一个结节';
  }
}

export function nextGuideStep(summary: {
  hasBbox?: boolean;
  hasRecist?: boolean;
  hasMask?: boolean;
  isLymph?: boolean;
  skipRecist?: boolean;
}): GuideStep {
  if (summary.isLymph) {
    if (!summary.hasBbox) return 'bbox';
    if (!summary.hasRecist) return 'recist';
    return 'attrs';
  }
  // 8089：框 → mask → 径
  if (!summary.hasBbox) return 'bbox';
  if (!summary.hasMask) return 'mask';
  if (!summary.skipRecist && !summary.hasRecist) return 'recist';
  return 'attrs';
}
