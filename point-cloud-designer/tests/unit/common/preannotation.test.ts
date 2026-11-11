import { describe, expect, it, vi } from 'vitest';
import type { IFrame } from 'pc-editor';
import { StatusType } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import { appendPreannotations, canPreannotate } from '../../../src/common/preannotation';

/** 使用实际对象、轨迹和命令，仅跳过WebGL渲染及日志。 */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    editor.state.modeConfig = modes.execute;
    editor.state.isSeriesFrame = true;
    editor.setFrames(
        [0, 1].map(
            (index) =>
                ({
                    id: `frame-${index}`,
                    datasetId: 'test',
                    loadState: 'complete',
                    classifications: [],
                }) as unknown as IFrame,
        ),
    );
    editor.setClassTypes([
        { id: 'car', name: 'car', label: '小轿车', color: '#ff3333', attrs: [] },
    ]);
    editor.state.frameIndex = 0;
    return editor;
}
const candidates = [
    { classId: 'car', confidence: 0.9, position: [10, 2, 0.8], size: [4, 2, 1.6], yaw: 0.1 },
];

describe('点云单帧预标注落地', () => {
    it('追加独立对象及轨迹，保留旧结果，整组撤销恢复且不影响其他帧', () => {
        const editor = setup();
        expect(appendPreannotations(editor, candidates, 'model-a')).toBe(1);
        const first = editor.dataManager.getFrameObject('frame-0')[0];
        expect(first.userData).toMatchObject({
            classId: 'car',
            confidence: 0.9,
            sourceType: 'MODEL',
            modelClass: 'car',
        });
        expect(first.position.toArray()).toEqual([10, 2, 0.8]);
        expect(appendPreannotations(editor, candidates, 'model-a')).toBe(1);
        const second = editor.dataManager.getFrameObject('frame-0')[1];
        expect(second.userData.trackId).not.toBe(first.userData.trackId);
        expect(editor.cmdManager.cmds).toHaveLength(2);
        expect(
            editor.state.sources.filter((source) => source.sourceId === 'single-frame-ai:model-a'),
        ).toHaveLength(1);
        editor.cmdManager.undo();
        expect(editor.dataManager.getFrameObject('frame-0')).toEqual([first]);
        expect(editor.trackManager.hasTrackObject(second.userData.trackId)).toBe(false);
        editor.cmdManager.redo();
        expect(editor.dataManager.getFrameObject('frame-0')).toEqual([first, second]);
        expect(editor.dataManager.getFrameObject('frame-1') ?? []).toEqual([]);
        expect(editor.state.frames[0].needSave).toBe(true);
    });
    it('无命中或无对应标签不创建空撤销', () => {
        const editor = setup();
        expect(appendPreannotations(editor, [], 'model')).toBe(0);
        expect(
            appendPreannotations(editor, [{ ...candidates[0], classId: 'unknown' }], 'model'),
        ).toBe(0);
        expect(editor.cmdManager.cmds).toHaveLength(0);
    });
    it('质检、播放、保存和加载期间不接受结果，绘制中仅允许打开配置', () => {
        const editor = setup();
        editor.state.modeConfig = modes.qc;
        expect(appendPreannotations(editor, candidates, 'model')).toBe(0);
        editor.state.modeConfig = modes.execute;
        editor.state.status = StatusType.Play;
        expect(canPreannotate(editor)).toBe(false);
        editor.state.status = StatusType.Create;
        expect(canPreannotate(editor)).toBe(false);
        expect(canPreannotate(editor, true)).toBe(true);
        editor.state.status = StatusType.Default;
        editor.bsState.saving = true;
        expect(canPreannotate(editor)).toBe(false);
        editor.bsState.saving = false;
        editor.getCurrentFrame().loadState = '';
        expect(canPreannotate(editor)).toBe(false);
    });
});
