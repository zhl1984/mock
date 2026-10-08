import type Editor from './Editor';
import { loadLocalAnnotations, saveLocalAnnotations } from './demoStore';

export type FrameFlagMap = Record<string, { isKeyframe?: boolean }>;

export function collectFrameFlags(editor: Editor): FrameFlagMap {
    const map: FrameFlagMap = {};
    editor.state.frames.forEach((frame) => {
        map[frame.id] = {
            isKeyframe: !!(frame as any).isKeyframe,
        };
    });
    return map;
}

export function applyFrameFlags(editor: Editor, flags?: FrameFlagMap | null) {
    if (!flags) return;
    editor.state.frames.forEach((frame) => {
        const flag = flags[frame.id];
        if (!flag) return;
        (frame as any).isKeyframe = !!flag.isKeyframe;
    });
}

/** Merge frame keyframe flags into the local annotation payload and persist. */
export function persistFrameFlags(editor: Editor) {
    const payload =
        (editor.businessManager as any).getAnnotationsSnapshot?.() ||
        loadLocalAnnotations() ||
        {};
    const next = {
        ...payload,
        objectsMap: payload.objectsMap || {},
        classificationMap: payload.classificationMap || {},
        frameFlags: collectFrameFlags(editor),
    };
    if (typeof (editor.businessManager as any).setFrameFlags === 'function') {
        (editor.businessManager as any).setFrameFlags(next.frameFlags);
    }
    saveLocalAnnotations(next);
}
