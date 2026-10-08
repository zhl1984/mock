import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CopyFrameMenu from '../../../src/components/Tool/CopyFrameMenu.vue';
import { bsContext } from '../../../src/state';

const apiMocks = vi.hoisted(() => ({
    getAnnotationTaskFrameBySortNo: vi.fn(),
}));

vi.mock('../../../src/api', () => ({
    getAnnotationTaskFrameBySortNo: apiMocks.getAnnotationTaskFrameBySortNo,
}));

function createEditor(saveResult = true) {
    const messages: Record<string, string> = {
        copy_title: '复制',
        copy_prev: '复制到上一帧',
        copy_next: '复制到下一帧',
        copy_no_prev: '当前已经是第一帧',
        copy_no_next: '当前已经是最后一帧',
        copy_save_failed: '保存失败，已取消复制相邻帧',
    };

    const editor = {
        state: {
            frameIndex: 1,
            frames: [
                { id: 'frame-1', needSave: false },
                { id: 'frame-2', needSave: true },
                { id: 'frame-3', needSave: false },
            ],
            modeConfig: {
                actions: {
                    copyBackWard: true,
                    copyForward: true,
                },
            },
        },
        bindLocale: () => (key: string) => messages[key] || key,
        isAnnotationTaskEntry: vi.fn(() => false),
        getAnnotationTaskId: vi.fn(() => ''),
        getFrameSortNo: vi.fn((frame?: any) => {
            const targetFrame = frame || editor.state.frames[editor.state.frameIndex];
            return targetFrame?.sortNo || editor.state.frameIndex + 1;
        }),
        getFrameTotal: vi.fn(() => editor.state.frames.length),
        buildAnnotationTaskFrame: vi.fn((frameInfo: any) => ({
            id: `${frameInfo.dataId}`,
            datasetId: `${frameInfo.datasetId}`,
            frameNo: frameInfo.frameNo,
            sortNo: frameInfo.sortNo,
            totalFrameCount: frameInfo.totalFrameCount,
            needSave: false,
        })),
        setFrames: vi.fn((frames: any[]) => {
            editor.state.frames = frames;
        }),
        unlockCurrentRecord: vi.fn().mockResolvedValue(true),
        syncAnnotationTaskFrameStart: vi.fn().mockResolvedValue(undefined),
        saveObject: vi.fn().mockResolvedValue(saveResult),
        showMsg: vi.fn(),
        dataManager: {
            copyBackWard: vi.fn(),
            copyForward: vi.fn(),
        },
    };

    return editor;
}

describe('CopyFrameMenu', () => {
    beforeEach(() => {
        apiMocks.getAnnotationTaskFrameBySortNo.mockReset();
    });

    it('复制到上一帧前先保存当前源帧', async () => {
        const editor = createEditor(true);
        const wrapper = mount(CopyFrameMenu, {
            global: {
                provide: {
                    [bsContext as symbol]: editor,
                },
            },
        });

        await wrapper.findAll('button')[0].trigger('click');
        await flushPromises();

        expect(editor.saveObject).toHaveBeenCalledWith([editor.state.frames[1]]);
        expect(editor.dataManager.copyBackWard).toHaveBeenCalledTimes(1);
    });

    it('源帧保存失败时不执行复制', async () => {
        const editor = createEditor(false);
        const wrapper = mount(CopyFrameMenu, {
            global: {
                provide: {
                    [bsContext as symbol]: editor,
                },
            },
        });

        await wrapper.findAll('button')[1].trigger('click');
        await flushPromises();

        expect(editor.saveObject).toHaveBeenCalledWith([editor.state.frames[1]]);
        expect(editor.dataManager.copyForward).not.toHaveBeenCalled();
        expect(editor.showMsg).toHaveBeenCalledWith('error', '保存失败，已取消复制相邻帧');
    });

    it('源帧无变更时直接复制', async () => {
        const editor = createEditor(true);
        editor.state.frames[1].needSave = false;
        const wrapper = mount(CopyFrameMenu, {
            global: {
                provide: {
                    [bsContext as symbol]: editor,
                },
            },
        });

        await wrapper.findAll('button')[1].trigger('click');
        await flushPromises();

        expect(editor.saveObject).not.toHaveBeenCalled();
        expect(editor.dataManager.copyForward).toHaveBeenCalledTimes(1);
    });

    it('任务 sortNo 入口按总帧数启用复制到下一帧并补齐目标帧', async () => {
        const editor = createEditor(true);
        editor.state.frameIndex = 0;
        editor.state.frames = [
            {
                id: 'frame-2',
                datasetId: 'dataset-1',
                sortNo: 2,
                totalFrameCount: 3,
                needSave: false,
            },
        ];
        editor.isAnnotationTaskEntry.mockReturnValue(true);
        editor.getAnnotationTaskId.mockReturnValue('task-1');
        editor.getFrameTotal.mockReturnValue(3);
        editor.dataManager.copyForward.mockImplementation(async () => {
            editor.state.frameIndex = 1;
        });
        apiMocks.getAnnotationTaskFrameBySortNo.mockResolvedValue({
            taskId: 'task-1',
            datasetId: 'dataset-1',
            dataId: 'frame-3',
            frameNo: '0003',
            sortNo: 3,
            totalFrameCount: 3,
        });

        const wrapper = mount(CopyFrameMenu, {
            global: {
                provide: {
                    [bsContext as symbol]: editor,
                },
            },
        });

        const buttons = wrapper.findAll('button');
        expect(buttons[0].attributes('disabled')).toBeUndefined();
        expect(buttons[1].attributes('disabled')).toBeUndefined();

        await buttons[1].trigger('click');
        await flushPromises();

        expect(apiMocks.getAnnotationTaskFrameBySortNo).toHaveBeenCalledWith('task-1', 3);
        expect(editor.setFrames).toHaveBeenCalledWith([
            editor.state.frames[0],
            expect.objectContaining({ id: 'frame-3', sortNo: 3 }),
        ]);
        expect(editor.unlockCurrentRecord).toHaveBeenCalledTimes(1);
        expect(editor.dataManager.copyForward).toHaveBeenCalledTimes(1);
        expect(editor.syncAnnotationTaskFrameStart).toHaveBeenCalledWith(
            expect.objectContaining({ id: 'frame-3', sortNo: 3 }),
        );
    });
});
