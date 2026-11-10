import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { IFrame } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import { ObjectClipboard } from '../../../src/common/objectClipboard';

/** Use real commands and data maps so undo/redo also exercises track ownership. */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    editor.state.modeConfig = modes.execute;
    editor.state.isSeriesFrame = true;
    editor.setFrames(
        Array.from(
            { length: 3 },
            (_, i) =>
                ({
                    id: `frame-${i}`,
                    datasetId: 'test',
                    pointsUrl: '',
                    classifications: [],
                    loadState: 'complete',
                    needSave: false,
                }) as IFrame,
        ),
    );
    editor.state.frameIndex = 0;
    const source = editor.createAnnotate3D(
        new THREE.Vector3(0, 0, 2),
        new THREE.Vector3(4, 2, 3),
        new THREE.Euler(0, 0, 0.6),
        {
            trackId: 'source-track',
            trackName: '小轿车1',
            attrs: { nested: { value: 'original' } },
        },
    );
    source.userData.annotateSource = 'interpolated';
    source.userData.version = 8;
    editor.dataManager.addAnnotates(source);
    editor.trackManager.addTrackObject('source-track', {
        trackId: 'source-track',
        trackName: '小轿车1',
    });
    editor.selectObject(source);
    const clipboard = new ObjectClipboard(editor);
    clipboard.copy();
    return { editor, source, clipboard };
}

describe('object clipboard', () => {
    it('copies dimensions, rotation and deep attributes into a new track on the same frame', () => {
        const { source, clipboard } = setup();
        const copy = clipboard.place(new THREE.Vector3(10, 5, 2))!;
        expect(copy.uuid).not.toBe(source.uuid);
        expect(copy.userData.id).not.toBe(source.userData.id);
        expect(copy.userData.trackId).not.toBe(source.userData.trackId);
        expect(copy.userData.trackName).not.toBe(source.userData.trackName);
        expect(copy.scale.toArray()).toEqual(source.scale.toArray());
        expect(copy.rotation.toArray()).toEqual(source.rotation.toArray());
        expect(copy.position.toArray()).toEqual([10, 5, 2]);
        expect(copy.userData.attrs).toEqual(source.userData.attrs);
        expect(copy.userData.attrs).not.toBe(source.userData.attrs);
        expect(copy.userData.version).toBeUndefined();
        expect(copy.userData.annotateSource).toBe('manual');
    });

    it('retains the snapshot across frames and does not remove an existing track on undo', () => {
        const { editor, source, clipboard } = setup();
        source.scale.set(1, 1, 1);
        source.userData.attrs!.nested.value = 'changed';
        editor.state.frameIndex = 1;
        editor.selectObject();
        const copy = clipboard.place(new THREE.Vector3(5, 2, 2))!;
        expect(copy.userData.trackId).toBe('source-track');
        expect(copy.userData.trackName).toBe('小轿车1');
        expect(copy.scale.toArray()).toEqual([4, 2, 3]);
        expect(copy.userData.attrs!.nested.value).toBe('original');
        editor.cmdManager.undo();
        expect(editor.dataManager.getFrameObject('frame-1')).toEqual([]);
        expect(editor.trackManager.hasTrackObject('source-track')).toBe(true);
        editor.cmdManager.redo();
        expect(editor.dataManager.getFrameObject('frame-1')).toEqual([copy]);
    });

    it('checks hidden objects and repeated pastes for target-frame identity conflicts', () => {
        const { editor, source, clipboard } = setup();
        source.visible = false;
        editor.pc.annotate3D.children = [];
        const first = clipboard.place(new THREE.Vector3())!;
        const second = clipboard.place(new THREE.Vector3())!;
        expect(new Set([source, first, second].map((box) => box.userData.trackId)).size).toBe(3);
        const id = second.userData.trackId;
        editor.cmdManager.undo();
        expect(editor.trackManager.hasTrackObject(id)).toBe(false);
        editor.cmdManager.redo();
        expect(editor.trackManager.hasTrackObject(id)).toBe(true);
    });

    it('does not create annotations for empty clipboard, loading, QC or read-only mode', () => {
        const { editor, clipboard } = setup();
        expect(new ObjectClipboard(editor).place(new THREE.Vector3())).toBeUndefined();
        for (const mode of [modes.qc, modes.view]) {
            editor.state.modeConfig = mode;
            expect(clipboard.canPaste()).toBe(false);
            expect(clipboard.place(new THREE.Vector3())).toBeUndefined();
        }
        editor.state.modeConfig = modes.execute;
        editor.getCurrentFrame().loadState = '';
        expect(clipboard.canPaste()).toBe(false);
    });
});
