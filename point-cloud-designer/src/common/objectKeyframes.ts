import * as THREE from 'three';
import { Box } from 'pc-render';
import { IUserData } from 'pc-editor';
import type Editor from './Editor';

/** 从 3D 选中对象或 editor.currentTrack 解析轨迹 ID（pc.selection 非响应式，点击时请直接调用本函数）。 */
export function resolveSelectedTrackId(editor: Editor): string {
    const sel = editor.pc.selection.filter((o) => o instanceof Box) as Box[];
    const fromSelection = sel[0]?.userData?.trackId;
    if (fromSelection) return fromSelection as string;
    if (editor.currentTrack) return editor.currentTrack;
    return '';
}

function lerp(a: number, b: number, t: number) {
    return a + (b - a) * t;
}

function lerpVec3(a: THREE.Vector3, b: THREE.Vector3, t: number) {
    return new THREE.Vector3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
}

function lerpEuler(a: THREE.Euler, b: THREE.Euler, t: number) {
    return new THREE.Euler(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
}

export function isObjectKeyframe(box: Box): boolean {
    return box.userData.annotateSource !== 'interpolated';
}

export function markObjectKeyframe(box: Box) {
    box.userData.annotateSource = 'manual';
    delete (box.userData as any).inheritedAttrs;
}

export function getTrackBoxOnFrame(
    editor: Editor,
    trackId: string,
    frameId: string,
): Box | undefined {
    const objects = editor.dataManager.getFrameObject(frameId) || [];
    return objects.find(
        (o) => o instanceof Box && o.userData.trackId === trackId,
    ) as Box | undefined;
}

export function isTrackKeyframeOnFrame(
    editor: Editor,
    trackId: string,
    frameIndex: number,
): boolean {
    const frame = editor.state.frames[frameIndex];
    if (!frame || !trackId) return false;
    const box = getTrackBoxOnFrame(editor, trackId, frame.id);
    return !!box && isObjectKeyframe(box);
}

export function collectTrackKeyframes(editor: Editor, trackId: string) {
    const keyframes: { index: number; box: Box }[] = [];
    editor.state.frames.forEach((frame, index) => {
        const box = getTrackBoxOnFrame(editor, trackId, frame.id);
        if (box && isObjectKeyframe(box)) {
            keyframes.push({ index, box });
        }
    });
    return keyframes;
}

function removeInterpolatedOnFrame(editor: Editor, trackId: string, frameId: string) {
    const objects = editor.dataManager.getFrameObject(frameId) || [];
    const toRemove = objects.filter(
        (o) =>
            o instanceof Box &&
            o.userData.trackId === trackId &&
            o.userData.annotateSource === 'interpolated',
    ) as Box[];
    if (toRemove.length === 0) return;
    editor.cmdManager.execute('delete-object', toRemove);
}

function removeAllInterpolatedBetween(
    editor: Editor,
    trackId: string,
    startIndex: number,
    endIndex: number,
) {
    const { frames } = editor.state;
    for (let i = startIndex + 1; i < endIndex; i++) {
        removeInterpolatedOnFrame(editor, trackId, frames[i].id);
    }
}

function upsertInterpolatedBox(
    editor: Editor,
    trackId: string,
    frameIndex: number,
    start: Box,
    end: Box,
    t: number,
) {
    const frame = editor.state.frames[frameIndex];
    const existing = getTrackBoxOnFrame(editor, trackId, frame.id);
    const position = lerpVec3(start.position, end.position, t);
    const scale = lerpVec3(start.scale, end.scale, t);
    const rotation = lerpEuler(start.rotation, end.rotation, t);
    const userData = JSON.parse(JSON.stringify(start.userData)) as IUserData & {
        annotateSource?: string;
    };
    userData.backId = '';
    userData.annotateSource = 'interpolated';
    userData.attrs = { ...(start.userData.attrs || {}) };

    if (existing) {
        if (isObjectKeyframe(existing)) return;
        existing.position.copy(position);
        existing.scale.copy(scale);
        existing.rotation.copy(rotation);
        existing.userData.annotateSource = 'interpolated';
        existing.userData.attrs = userData.attrs;
        editor.frameChange(frame);
        return;
    }

    const object = editor.createAnnotate3D(position, scale, rotation, userData);
    editor.updateObjectRenderInfo(object);
    editor.cmdManager.execute('add-object', [{ objects: [object], frame }]);
}

let reinterpolateScheduled = false;
const pendingTrackIds = new Set<string>();

export function scheduleReinterpolateTrack(editor: Editor, trackId?: string) {
    if (!editor.state.isSeriesFrame || !trackId) return;
    pendingTrackIds.add(trackId);
    if (reinterpolateScheduled) return;
    reinterpolateScheduled = true;
    queueMicrotask(() => {
        reinterpolateScheduled = false;
        const ids = [...pendingTrackIds];
        pendingTrackIds.clear();
        (editor as any)._interpolating = true;
        try {
            ids.forEach((id) => reinterpolateTrack(editor, id));
        } finally {
            (editor as any)._interpolating = false;
            editor.dataManager.loadDataFromManager();
            editor.pc.render();
        }
    });
}

/** Remove old interpolated frames and rebuild segments between object keyframes. */
export function reinterpolateTrack(editor: Editor, trackId: string): number {
    const keyframes = collectTrackKeyframes(editor, trackId);
    if (keyframes.length < 2) return 0;

    let created = 0;
    for (let k = 0; k < keyframes.length - 1; k++) {
        const start = keyframes[k];
        const end = keyframes[k + 1];
        const span = end.index - start.index;
        if (span <= 1) continue;

        removeAllInterpolatedBetween(editor, trackId, start.index, end.index);

        for (let i = start.index + 1; i < end.index; i++) {
            const t = (i - start.index) / span;
            upsertInterpolatedBox(editor, trackId, i, start.box, end.box, t);
            created++;
        }
    }
    return created;
}

export function promoteInterpolatedIfEdited(editor: Editor, box: Box) {
    if (!(box instanceof Box) || !box.userData.trackId) return;
    if (box.userData.annotateSource !== 'interpolated') return;
    markObjectKeyframe(box);
    scheduleReinterpolateTrack(editor, box.userData.trackId);
}

export function removeObjectKeyframeOnFrame(editor: Editor, trackId: string, frameIndex: number) {
    const frame = editor.state.frames[frameIndex];
    if (!frame) return;
    const box = getTrackBoxOnFrame(editor, trackId, frame.id);
    if (!box) return;
    editor.cmdManager.execute('delete-object', [box]);
    scheduleReinterpolateTrack(editor, trackId);
}

export function setObjectKeyframeOnFrame(
    editor: Editor,
    trackId: string,
    frameIndex: number,
    enabled: boolean,
) {
    const frame = editor.state.frames[frameIndex];
    if (!frame) return;
    const box = getTrackBoxOnFrame(editor, trackId, frame.id);
    if (!enabled) {
        if (box && isObjectKeyframe(box)) {
            removeObjectKeyframeOnFrame(editor, trackId, frameIndex);
        }
        return;
    }
    if (box) {
        markObjectKeyframe(box);
        scheduleReinterpolateTrack(editor, trackId);
    }
}
