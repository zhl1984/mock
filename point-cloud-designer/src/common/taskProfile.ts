import type { IDemoClip, IDemoManifest } from './demoTypes';
import { resolveDemoClips } from './demoTypes';

export type DemoTaskType = 'SINGLE_FRAME_3D' | 'SEQUENCE_4D';

export interface ITaskProfile {
    id: DemoTaskType;
    label: string;
    isSeriesFrame: boolean;
    prevNavLabel: string;
    nextNavLabel: string;
    currentNavLabel: string;
    showTimeline: boolean;
    useTracking: boolean;
}

export const TASK_PROFILES: Record<DemoTaskType, ITaskProfile> = {
    SINGLE_FRAME_3D: {
        id: 'SINGLE_FRAME_3D',
        label: '3D点云标注任务',
        isSeriesFrame: false,
        prevNavLabel: '上一样本',
        nextNavLabel: '下一样本',
        currentNavLabel: '样本',
        showTimeline: false,
        useTracking: false,
    },
    SEQUENCE_4D: {
        id: 'SEQUENCE_4D',
        label: '4D点云标注任务',
        isSeriesFrame: true,
        prevNavLabel: '上一段',
        nextNavLabel: '下一段',
        currentNavLabel: 'Clip',
        showTimeline: true,
        useTracking: true,
    },
};

export function resolveDemoTaskType(query?: Record<string, string>): DemoTaskType {
    const raw = (query?.taskType || query?.task || '').toLowerCase().trim();
    if (raw === '3d' || raw === 'single' || raw === 'single_frame_3d') {
        return 'SINGLE_FRAME_3D';
    }
    if (raw === '4d' || raw === 'sequence' || raw === 'sequence_4d') {
        return 'SEQUENCE_4D';
    }
    const fromEnv = String((import.meta as any).env?.VITE_DEMO_TASK_TYPE || '')
        .toLowerCase()
        .trim();
    if (fromEnv === '3d' || fromEnv === 'single') return 'SINGLE_FRAME_3D';
    if (fromEnv === '4d' || fromEnv === 'sequence') return 'SEQUENCE_4D';
    return 'SEQUENCE_4D';
}

/** Expand multi-frame clips into single-frame samples for 3D task. */
export function applyTaskProfileToManifest(
    manifest: IDemoManifest,
    taskType: DemoTaskType,
): IDemoManifest {
    const profile = TASK_PROFILES[taskType];
    const baseClips = resolveDemoClips(manifest);

    if (taskType === 'SINGLE_FRAME_3D') {
        const samples: IDemoClip[] = [];
        baseClips.forEach((clip) => {
            clip.frames.forEach((frame, frameIdx) => {
                samples.push({
                    id: `${clip.id}__${frame.id}`,
                    name: clip.frames.length === 1 ? clip.name : `${clip.name} · ${frame.name || `帧${frameIdx + 1}`}`,
                    frames: [{ ...frame }],
                });
            });
        });
        const first = samples[0];
        return {
            ...manifest,
            taskName: profile.label,
            isSeriesFrame: false,
            clips: samples,
            frames: first?.frames || [],
        };
    }

    const firstClip = baseClips[0];
    return {
        ...manifest,
        taskName: profile.label,
        isSeriesFrame: true,
        clips: baseClips,
        frames: firstClip?.frames || manifest.frames || [],
    };
}

export function getTaskProfile(taskType: DemoTaskType): ITaskProfile {
    return TASK_PROFILES[taskType];
}
