export interface IDemoManifestFrame {
    id: string;
    name: string;
    timestamp: number;
    pcd: string;
    /** Absolute URL to camera_config JSON (trial fusion) */
    cameraConfig?: string;
    /** Ordered camera image URLs matching camera_config indices */
    images?: string[];
}

/** One clip = minimum annotation unit (multi-frame sequence). */
export interface IDemoClip {
    id: string;
    name: string;
    frames: IDemoManifestFrame[];
}

/**
 * Task-level demo manifest.
 * Legacy single-clip files may omit `clips` / `task*` and only provide `frames` + `sceneId`.
 */
export interface IDemoManifest {
    taskId?: string;
    taskName?: string;
    sceneId: string;
    sceneName: string;
    datasetId: string;
    datasetName: string;
    isSeriesFrame: boolean;
    stackNeighbor?: number;
    /** Active / legacy single-clip frames (also used when `clips` is absent). */
    frames: IDemoManifestFrame[];
    /** Multi-clip task; when present, workbench loads one clip at a time. */
    clips?: IDemoClip[];
}

export interface IDemoClassesFile {
    classes: Array<{
        id: string;
        name: string;
        label: string;
        color: string;
        group?: string;
        groupLabel?: string;
        needYaw?: boolean;
        defaultGeometry?: string;
        allowedGeometries?: string[];
        aliasOf?: string;
        attrs?: Array<{
            id: string;
            name: string;
            label?: string;
            type: string;
            required?: boolean;
            scope?: 'instance' | 'frame';
            options?: { value: string; label: string }[];
        }>;
    }>;
}

/** Normalize legacy / multi-clip manifests into a clip list. */
export function resolveDemoClips(manifest: IDemoManifest): IDemoClip[] {
    if (manifest.clips && manifest.clips.length > 0) {
        return manifest.clips.map((c) => ({
            id: c.id,
            name: c.name || c.id,
            frames: c.frames || [],
        }));
    }
    return [
        {
            id: manifest.sceneId || 'demo-clip-001',
            name: manifest.sceneName || 'Clip 1',
            frames: manifest.frames || [],
        },
    ];
}
