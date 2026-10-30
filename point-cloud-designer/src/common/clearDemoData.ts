import { annotationStorageKey, DEMO_DISPLAY_STORAGE_KEYS } from './demoStore';
import { qcCommentsStorageKey } from './qcComments';
import type { DemoDatasetKey } from './datasetSelect';
import type { IDemoClip } from './demoTypes';

/**
 * Clear every sample in the active demo task without removing point-cloud/image resources.
 * Persist empty bundles instead of deleting drafts, which would restore seeded annotations.
 * Cover both sequence and derived single-frame IDs so switching task mode stays empty.
 */
export function getDemoTaskClipIds(clips: readonly IDemoClip[]): string[] {
    const clipIds = new Set<string>();
    clips.forEach((clip) => {
        // Single-frame task profiles append the frame ID to the original sequence ID.
        const suffix = clip.frames.length === 1 ? `__${clip.frames[0].id}` : '';
        const baseId =
            suffix && clip.id.endsWith(suffix) ? clip.id.slice(0, -suffix.length) : clip.id;
        clipIds.add(baseId);
        clipIds.add(clip.id);
        clip.frames.forEach((frame) => clipIds.add(`${baseId}__${frame.id}`));
    });
    return [...clipIds];
}

/** 保留有效空标记，防止兼容种子在清空后恢复。写入失败则还原所有旧值。 */
export function clearDemoTaskData(
    storage: Storage,
    dataset: DemoDatasetKey,
    clips: readonly IDemoClip[],
): void {
    const emptyBundle = JSON.stringify({ objectsMap: {}, classificationMap: {}, frameFlags: {} });
    const changes = new Map<string, string | null>();
    getDemoTaskClipIds(clips).forEach((clipId) => {
        changes.set(annotationStorageKey(dataset, clipId), emptyBundle);
        changes.set(qcCommentsStorageKey(dataset, clipId), '[]');
    });
    DEMO_DISPLAY_STORAGE_KEYS.forEach((key) => changes.set(key, null));
    const original = new Map<string, string | null>();
    changes.forEach((_value, key) => original.set(key, storage.getItem(key)));

    try {
        changes.forEach((value, key) => writeStorageValue(storage, key, value));
    } catch (error) {
        // A failed write must not leave only some of the task's samples cleared.
        original.forEach((value, key) => writeStorageValue(storage, key, value));
        throw error;
    }
}

/** Apply a storage change; null denotes removal of comments or display preferences. */
function writeStorageValue(storage: Storage, key: string, value: string | null): void {
    if (value === null) {
        storage.removeItem(key);
    } else {
        storage.setItem(key, value);
    }
}

/** Return to the first sample while preserving task, dataset, mode and authentication query. */
export function getInitialDemoUrl(href: string): string {
    const url = new URL(href);
    url.searchParams.delete('clip');
    url.searchParams.delete('clipIndex');
    const queryIndex = url.hash.indexOf('?');
    // The designer accepts both normal query parameters and hash-based parameters.
    if (queryIndex >= 0) {
        const params = new URLSearchParams(url.hash.slice(queryIndex + 1));
        params.delete('clip');
        params.delete('clipIndex');
        const query = params.toString();
        url.hash = `${url.hash.slice(0, queryIndex)}${query ? `?${query}` : ''}`;
    }
    return url.href;
}
