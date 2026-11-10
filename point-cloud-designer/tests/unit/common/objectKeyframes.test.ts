import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Box } from 'pc-render';
import type { IFrame } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import {
    collectTrackKeyframes,
    getTrackBoxOnFrame,
    reinterpolateTrack,
    setObjectKeyframeOnFrame,
} from '../../../src/common/objectKeyframes';

/** 使用真实编辑器、数据管理器与命令历史，覆盖跨帧身份和选择联动。 */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    editor.state.isSeriesFrame = true;
    editor.setFrames(
        Array.from(
            { length: 7 },
            (_, index) =>
                ({
                    id: `frame-${index}`,
                    datasetId: 'test',
                    pointsUrl: '',
                    classifications: [],
                    loadState: '',
                    needSave: false,
                }) as IFrame,
        ),
    );
    editor.state.frameIndex = 0;
    const add = (index: number, x: number, trackId = 'track') => {
        const box = editor.createAnnotate3D(
            new THREE.Vector3(x, 0, 1),
            new THREE.Vector3(2, 4, 2),
            new THREE.Euler(),
            { trackId, trackName: trackId, attrs: { note: `frame-${index}` } },
        );
        box.userData.annotateSource = 'manual';
        editor.dataManager.addAnnotates(box, editor.state.frames[index], false);
        return box;
    };
    const at = (index: number) =>
        getTrackBoxOnFrame(editor, 'track', editor.state.frames[index].id)!;
    add(0, 0);
    add(6, 12);
    editor.selectObject(at(0));
    return { editor, add, at };
}

/** 快照包含几何、属性及身份，检测关键帧是否被插帧覆盖。 */
function snapshot(box: Box) {
    return JSON.parse(
        JSON.stringify({
            uuid: box.uuid,
            data: box.userData,
            position: box.position.toArray(),
            scale: box.scale.toArray(),
            rotation: box.rotation.toArray(),
        }),
    );
}

describe('重新插帧', () => {
    it('保留移动后的中间关键帧和选择，分段更新两侧非关键帧', () => {
        const { editor, at } = setup();
        expect(reinterpolateTrack(editor, 'track')).toBe(5);
        editor.state.frameIndex = 3;
        editor.selectObject(at(3));
        setObjectKeyframeOnFrame(editor, 'track', 3, true);
        at(3).position.set(9, 3, 4);
        at(3).scale.set(5, 7, 4);
        at(3).rotation.z = 0.6;
        at(3).userData.attrs = { note: '手工调整' };
        const keys = [at(0), at(3), at(6)];
        const before = keys.map(snapshot);
        const references = editor.state.frames.map((_, i) => at(i));
        expect(reinterpolateTrack(editor, 'track')).toBe(4);
        expect(keys.map(snapshot)).toEqual(before);
        expect(editor.pc.selection).toEqual([at(3)]);
        expect(editor.currentTrack).toBe('track');
        expect(editor.state.frameIndex).toBe(3);
        expect(editor.state.frames.map((_, i) => at(i))).toEqual(references);
        expect(at(1).position.x).toBe(3);
        expect(at(5).position.x).toBe(11);
        expect(at(1).scale.x).toBe(3);
        expect(at(5).rotation.z).toBeCloseTo(0.2);
        expect(at(4).userData.attrs).toEqual({ note: '手工调整' });
        expect(collectTrackKeyframes(editor, 'track').map((k) => k.index)).toEqual([0, 3, 6]);
    });

    it('选中非关键帧反复插帧保持身份、选择和来源，不创建重复对象', () => {
        const { editor, at } = setup();
        reinterpolateTrack(editor, 'track');
        editor.state.frameIndex = 2;
        const selected = at(2);
        editor.selectObject(selected);
        for (let i = 0; i < 3; i++) reinterpolateTrack(editor, 'track');
        expect(editor.pc.selection[0]).toBe(selected);
        expect(at(2)).toBe(selected);
        expect(selected.userData.annotateSource).toBe('interpolated');
        expect(
            editor.state.frames.map((f) => editor.dataManager.getFrameObject(f.id)?.length),
        ).toEqual([1, 1, 1, 1, 1, 1, 1]);
        expect(new Set(editor.state.frames.map((_, i) => at(i).uuid)).size).toBe(7);
    });

    it('一次撤销和恢复整次插帧，不触碰关键帧或选择', () => {
        const { editor, at } = setup();
        reinterpolateTrack(editor, 'track');
        editor.state.frameIndex = 3;
        editor.selectObject(at(3));
        setObjectKeyframeOnFrame(editor, 'track', 3, true);
        at(3).position.x = 9;
        const before = editor.state.frames.map((_, i) => snapshot(at(i)));
        reinterpolateTrack(editor, 'track');
        const after = editor.state.frames.map((_, i) => snapshot(at(i)));
        editor.cmdManager.undo();
        expect(editor.state.frames.map((_, i) => snapshot(at(i)))).toEqual(before);
        expect(editor.pc.selection[0]).toBe(at(3));
        editor.cmdManager.redo();
        expect(editor.state.frames.map((_, i) => snapshot(at(i)))).toEqual(after);
    });

    it('只补齐区间缺帧，保留其他轨迹', () => {
        const { editor, add, at } = setup();
        const other = add(2, 77, 'other');
        reinterpolateTrack(editor, 'track');
        const otherBefore = snapshot(other);
        editor.dataManager.removeAnnotates(at(2), editor.state.frames[2], false);
        reinterpolateTrack(editor, 'track');
        expect(at(2).position.x).toBe(4);
        expect(snapshot(other)).toEqual(otherBefore);
        expect(editor.pc.selection[0]).toBe(at(0));
    });

    it('兼容旧插帧共用对象 ID，不误删当前中间关键帧', () => {
        const { editor, at } = setup();
        reinterpolateTrack(editor, 'track');
        // 复现旧版持久化数据：所有帧使用首帧的对象 ID。
        const sharedId = at(0).uuid;
        editor.state.frames.forEach((_, index) => {
            at(index).uuid = sharedId;
            at(index).userData.id = sharedId;
        });
        editor.state.frameIndex = 3;
        setObjectKeyframeOnFrame(editor, 'track', 3, true);
        at(3).position.x = 9;
        const selected = at(3);
        const before = snapshot(selected);
        editor.selectObject(selected);
        reinterpolateTrack(editor, 'track');
        expect(at(3)).toBe(selected);
        expect(snapshot(at(3))).toEqual(before);
        expect(editor.pc.selection[0]).toBe(selected);
        expect(editor.currentTrack).toBe('track');
        expect(editor.state.frames.every((_, index) => !!at(index))).toBe(true);
    });

    it('不更改首尾关键帧区间以外的插帧', () => {
        const { editor, at } = setup();
        reinterpolateTrack(editor, 'track');
        setObjectKeyframeOnFrame(editor, 'track', 0, false);
        setObjectKeyframeOnFrame(editor, 'track', 6, false);
        setObjectKeyframeOnFrame(editor, 'track', 1, true);
        setObjectKeyframeOnFrame(editor, 'track', 5, true);
        const outside = [snapshot(at(0)), snapshot(at(6))];
        at(1).position.x = 20;
        reinterpolateTrack(editor, 'track');
        expect([snapshot(at(0)), snapshot(at(6))]).toEqual(outside);
        expect(at(2).position.x).toBe(17.5);
    });

    it('不足两个关键帧不修改数据或选择', () => {
        const { editor, at } = setup();
        setObjectKeyframeOnFrame(editor, 'track', 6, false);
        const before = snapshot(at(0));
        const history = editor.cmdManager.index;
        expect(reinterpolateTrack(editor, 'track')).toBe(0);
        expect(snapshot(at(0))).toEqual(before);
        expect(editor.pc.selection[0]).toBe(at(0));
        expect(editor.cmdManager.index).toBe(history);
    });
});
