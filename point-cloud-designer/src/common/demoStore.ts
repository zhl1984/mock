import type { DemoDatasetKey } from './datasetSelect';

const STORAGE_PREFIX = 'car-demo-annotations-v1';
const STACK_KEY = 'car-demo-stack-mode';
const ROI_KEY = 'car-demo-roi-v1';
// 标注只保存当前 iframe 会话，显示偏好仍保持原有独立规则。
const annotationRecords = new Map<string, string>();

/** Only point-cloud display preferences are reset; application login keys are unrelated. */
export const DEMO_DISPLAY_STORAGE_KEYS = [STACK_KEY, ROI_KEY] as const;

/** Default tiny first clip — keeps legacy localStorage key for smoke / existing drafts. */
export const DEFAULT_TINY_CLIP_ID = 'demo-clip-001';

let activeDatasetKey: DemoDatasetKey = 'trial';
let activeClipId = '';

export type AnnotateSource = 'keyframe' | 'interpolated' | 'copied';

export interface IRoiConfig {
    /** Distance ahead of the vehicle in meters. */
    forward: number;
    /** Distance behind the vehicle in meters. */
    backward: number;
    /** Distance to the vehicle's left in meters. */
    left: number;
    /** Distance to the vehicle's right in meters. */
    right: number;
}

export const DEFAULT_ROI: IRoiConfig = {
    forward: 50,
    backward: 20,
    left: 20,
    right: 20,
};

export function setActiveDatasetKey(key: DemoDatasetKey) {
    activeDatasetKey = key;
}

export function getActiveDatasetKey(): DemoDatasetKey {
    return activeDatasetKey;
}

export function setActiveClipId(clipId: string) {
    activeClipId = clipId || '';
}

export function getActiveClipId(): string {
    return activeClipId;
}

/**
 * Per-clip annotation keys so drafts never mix across clips.
 * Tiny clip-001 keeps the legacy key `car-demo-annotations-v1` for backward compatibility.
 */
export function annotationStorageKey(dataset = activeDatasetKey, clipId = activeClipId): string {
    if (dataset === 'tiny' && (!clipId || clipId === DEFAULT_TINY_CLIP_ID)) {
        return STORAGE_PREFIX;
    }
    if (clipId) {
        return `${STORAGE_PREFIX}:${dataset}:${clipId}`;
    }
    return dataset === 'tiny' ? STORAGE_PREFIX : `${STORAGE_PREFIX}:${dataset}`;
}

function storageKey(dataset = activeDatasetKey, clipId = activeClipId) {
    return annotationStorageKey(dataset, clipId);
}

export function loadLocalAnnotations(): any | null {
    try {
        const raw = annotationRecords.get(storageKey());
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function saveLocalAnnotations(payload: any) {
    annotationRecords.set(storageKey(), JSON.stringify(payload));
}

export function clearLocalAnnotations() {
    annotationRecords.delete(storageKey());
}

export function getStackMode(): boolean {
    return localStorage.getItem(STACK_KEY) === '1';
}

export function setStackMode(on: boolean) {
    localStorage.setItem(STACK_KEY, on ? '1' : '0');
}

export function loadRoiConfig(): IRoiConfig {
    try {
        const raw = localStorage.getItem(ROI_KEY);
        if (!raw) return { ...DEFAULT_ROI };
        const parsed = JSON.parse(raw);
        return {
            forward: Number(parsed.forward) || DEFAULT_ROI.forward,
            backward: Number(parsed.backward) || DEFAULT_ROI.backward,
            left: Number(parsed.left) || DEFAULT_ROI.left,
            right: Number(parsed.right) || DEFAULT_ROI.right,
        };
    } catch {
        return { ...DEFAULT_ROI };
    }
}

export function saveRoiConfig(roi: IRoiConfig) {
    localStorage.setItem(ROI_KEY, JSON.stringify(roi));
}
