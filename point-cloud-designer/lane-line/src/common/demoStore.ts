import type { IObject } from 'pc-editor';
import type { DemoDatasetKey } from './datasetSelect';

import { readMockStorage, writeMockStorage } from './mock-storage';

const STACK_KEY = 'lane-line-stack-mode';
const ROI_KEY = 'lane-line-roi-v1';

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

type AnnotationBundle = {
    objectsMap: Record<string, IObject[]>;
    classificationMap: Record<string, unknown>;
    frameFlags?: Record<string, { isKeyframe?: boolean }>;
};

type Drafts = Record<string, AnnotationBundle>;
let pendingWrite = Promise.resolve();

/** A dataset has one record so clearing its samples requires a single write. */
function isDrafts(value: unknown): value is Drafts {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

export async function loadLocalAnnotations(): Promise<AnnotationBundle | undefined> {
    const key = `lane-line-annotations:${activeDatasetKey}`;
    const clipId = activeClipId;
    await pendingWrite;
    return (await readMockStorage(key, isDrafts))?.[clipId];
}

/** Apply sample changes in order within the current designer instance. */
function saveDrafts(dataset: DemoDatasetKey, changes: Drafts): Promise<void> {
    const key = `lane-line-annotations:${dataset}`;
    const result = pendingWrite.then(async () => {
        const drafts = await readMockStorage(key, isDrafts);
        await writeMockStorage(key, { ...drafts, ...changes });
    });
    pendingWrite = result.catch(() => undefined);
    return result;
}

export function saveLocalAnnotations(payload: AnnotationBundle): Promise<void> {
    return saveDrafts(activeDatasetKey, { [activeClipId]: payload });
}

export function clearDemoAnnotations(dataset: DemoDatasetKey, clipIds: string[]): Promise<void> {
    const empty = { objectsMap: {}, classificationMap: {}, frameFlags: {} };
    return saveDrafts(dataset, Object.fromEntries(clipIds.map((id) => [id, empty])));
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
