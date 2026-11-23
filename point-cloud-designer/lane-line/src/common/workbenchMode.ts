export type WorkbenchMode = 'annotate' | 'qc';

/**
 * Resolve annotate vs QC workbench from URL query (search + hash).
 * Default: annotate.
 */
export function resolveWorkbenchMode(query: Record<string, string | undefined>): WorkbenchMode {
    const raw = String(query.mode || query.workbench || '').toLowerCase();
    if (raw === 'qc' || raw === 'quality' || raw === 'review') return 'qc';
    return 'annotate';
}

export function isQcWorkbench(query: Record<string, string | undefined>): boolean {
    return resolveWorkbenchMode(query) === 'qc';
}
