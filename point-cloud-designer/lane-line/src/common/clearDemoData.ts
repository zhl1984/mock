import { clearDemoAnnotations, DEMO_DISPLAY_STORAGE_KEYS } from './demoStore';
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

/** Save empty annotations in one write so seed objects stay cleared. */
export async function clearDemoTaskData(
    dataset: DemoDatasetKey,
    clips: readonly IDemoClip[],
): Promise<void> {
    await clearDemoAnnotations(dataset, getDemoTaskClipIds(clips));
    DEMO_DISPLAY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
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
