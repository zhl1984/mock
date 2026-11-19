import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Box } from 'pc-render';
import { StatusType, type IFrame } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import {
    ATTRIBUTE_SYNC_FIELDS,
    canSynchronizeAttributes,
    synchronizeAttributes,
    type AttributeSyncOptions,
} from '../../../src/common/attributeSync';

/** 使用真实帧、立体框、事件监听器和历史命令，仅跳过WebGL渲染。 */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    editor.state.modeConfig = modes.execute;
    editor.state.isSeriesFrame = true;
    editor.setFrames(
        Array.from(
            { length: 6 },
            (_, i) =>
                ({
                    id: `frame-${i}`,
                    datasetId: 'sample',
                    pointsUrl: '',
                    classifications: [],
                    loadState: 'complete',
                    needSave: false,
                }) as IFrame
        )
    );
    editor.state.frameIndex = 1;
    const add = (index: number, trackId = 'track') => {
        const box = editor.createAnnotate3D(
            new THREE.Vector3(index, index * 2, 1),
            new THREE.Vector3(2 + index, 3, 2),
            new THREE.Euler(0, 0, index / 10),
            {
                trackId,
                trackName: '小轿车',
                attrs: {
                    customProperty1: `frame-${index}`,
                    customProperty2: 'option1',
                    customProperty3: ['option1'],
                    untouched: index,
                },
            }
        );
        box.userData.annotateSource = index % 2 ? 'interpolated' : 'manual';
        editor.dataManager.addAnnotates(box, editor.state.frames[index], false);
        return box;
    };
    // 第5帧没有此轨迹，用于验证不补帧；另有同标签不同轨迹对象。
    const boxes = [0, 1, 2, 3, 5].map((i) => add(i));
    const other = add(2, 'other');
    const source = boxes[1];
    source.scale.set(9, 5, 4);
    source.userData.attrs = {
        customProperty1: '来源',
        customProperty2: 'option3',
        customProperty3: ['option2', 'option3'],
        untouched: 1,
    };
    editor.selectObject(source);
    editor.state.frames.forEach((frame) => {
        frame.needSave = false;
    });
    return { editor, boxes, source, other };
}

/** 全量快照检测尺寸同步是否误改位置、朝向、显隐、来源或其他属性。 */
function snapshot(box: Box) {
    return JSON.parse(
        JSON.stringify({
            position: box.position.toArray(),
            rotation: box.rotation.toArray(),
            scale: box.scale.toArray(),
            visible: box.visible,
            data: box.userData,
        })
    );
}
const all: AttributeSyncOptions = {
    startFrame: 2,
    endFrame: 6,
    size: true,
    attributes: [...ATTRIBUTE_SYNC_FIELDS],
};

describe('3D多帧同步', () => {
    it('仅更新区间内同轨迹已有帧，保留位置、旋转、身份及源对象选择', () => {
        const { editor, boxes, source, other } = setup();
        const before = boxes.map(snapshot);
        const sibling = snapshot(other);
        expect(synchronizeAttributes(editor, source, all)).toEqual({
            updatedFrames: 3,
            skippedSizes: 0,
        });
        boxes.forEach((box, i) => {
            if (i < 2) expect(snapshot(box)).toEqual(before[i]);
            else {
                const next = snapshot(box);
                expect(next).toEqual({
                    ...before[i],
                    scale: [9, 5, 4],
                    data: {
                        ...before[i].data,
                        attrs: {
                            ...before[i].data.attrs,
                            customProperty1: '来源',
                            customProperty2: 'option3',
                            customProperty3: ['option2', 'option3'],
                        },
                    },
                });
            }
        });
        expect(snapshot(other)).toEqual(sibling);
        expect(editor.dataManager.getFrameObject('frame-4') ?? []).toEqual([]);
        expect(editor.pc.selection[0]).toBe(source);
        expect(editor.state.frames.map((f) => f.needSave)).toEqual([
            false,
            false,
            true,
            true,
            false,
            true,
        ]);
        expect(source.userData.annotateSource).toBe('interpolated');
    });
    it('整批一次撤销恢复，复选数组独立，重复同步不产生空历史', () => {
        const { editor, boxes, source } = setup();
        const before = boxes.map(snapshot);
        synchronizeAttributes(editor, source, all);
        const after = boxes.map(snapshot);
        expect(editor.cmdManager.cmds).toHaveLength(1);
        synchronizeAttributes(editor, source, all);
        expect(editor.cmdManager.cmds).toHaveLength(1);
        editor.cmdManager.undo();
        expect(boxes.map(snapshot)).toEqual(before);
        editor.cmdManager.redo();
        expect(boxes.map(snapshot)).toEqual(after);
        expect(editor.pc.selection[0]).toBe(source);
        expect(boxes[2].userData.attrs.customProperty3).not.toBe(
            source.userData.attrs.customProperty3
        );
        expect(boxes[3].userData.attrs.customProperty3).not.toBe(
            boxes[2].userData.attrs.customProperty3
        );
        const saved = editor.businessManager.syncAnnotationsFromEditor();
        expect(saved.objectsMap['frame-5'][0].attrs.customProperty1).toBe('来源');
    });
    it('分别支持仅属性、仅大小和反向范围，不同步未选择字段', () => {
        const { editor, boxes, source } = setup();
        synchronizeAttributes(editor, source, {
            startFrame: 1,
            endFrame: 1,
            size: false,
            attributes: ['customProperty2'],
        });
        expect(boxes[0].scale.toArray()).toEqual([2, 3, 2]);
        expect(boxes[0].userData.attrs).toEqual({
            customProperty1: 'frame-0',
            customProperty2: 'option3',
            customProperty3: ['option1'],
            untouched: 0,
        });
        const attrs = structuredClone(boxes[2].userData.attrs);
        synchronizeAttributes(editor, source, {
            startFrame: 3,
            endFrame: 3,
            size: true,
            attributes: [],
        });
        expect(boxes[2].scale.toArray()).toEqual([9, 5, 4]);
        expect(boxes[2].userData.attrs).toEqual(attrs);
    });
    it('拒绝空选择及非法范围，非法尺寸整帧跳过且不覆盖所选属性', () => {
        const { editor, boxes, source } = setup();
        const before = boxes.map(snapshot);
        for (const range of [
            [0, 2],
            [2, 7],
            [4, 2],
            [1.5, 3],
            [NaN, 3],
        ]) {
            expect(
                synchronizeAttributes(editor, source, {
                    ...all,
                    startFrame: range[0],
                    endFrame: range[1],
                }).updatedFrames
            ).toBe(0);
        }
        expect(
            synchronizeAttributes(editor, source, { ...all, size: false, attributes: [] })
                .updatedFrames
        ).toBe(0);
        expect(boxes.map(snapshot)).toEqual(before);
        source.scale.x = 0;
        expect(synchronizeAttributes(editor, source, all)).toEqual({
            updatedFrames: 0,
            skippedSizes: 3,
        });
        expect(snapshot(boxes[2])).toEqual(before[2]);
        expect(editor.cmdManager.cmds).toHaveLength(0);
    });
    it('审核、播放、加载与保存禁用；弹窗确认只在原对象仍存在时可用', () => {
        const { editor, source } = setup();
        expect(canSynchronizeAttributes(editor, source)).toBe(true);
        editor.bsState.saving = true;
        expect(canSynchronizeAttributes(editor, source)).toBe(false);
        editor.bsState.saving = false;
        editor.state.modeConfig = modes.qc;
        expect(canSynchronizeAttributes(editor, source)).toBe(false);
        editor.state.modeConfig = modes.execute;
        for (const status of [StatusType.Play, StatusType.Loading]) {
            editor.state.status = status;
            expect(canSynchronizeAttributes(editor, source)).toBe(false);
        }
        editor.state.status = StatusType.Modal;
        expect(canSynchronizeAttributes(editor, source)).toBe(false);
        expect(canSynchronizeAttributes(editor, source, true)).toBe(true);
        editor.dataManager.setFrameObject('frame-1', []);
        expect(canSynchronizeAttributes(editor, source, true)).toBe(false);
    });
});
