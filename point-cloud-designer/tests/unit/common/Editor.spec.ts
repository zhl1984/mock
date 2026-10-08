import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IFrame } from '../../../src/packages/pc-editor/type';

const apiMocks = vi.hoisted(() => ({
    annotateData: vi.fn(),
    saveObject: vi.fn(),
    startAnnotationTaskFrame: vi.fn(),
    submitAnnotationTaskFrame: vi.fn(),
    unlockRecord: vi.fn(),
    updateAnnotationTaskCurrentFrame: vi.fn(),
}));
const validationMocks = vi.hoisted(() => ({
    validateBeforeSubmit: vi.fn(),
}));

vi.mock('../../../src/api', () => ({
    annotateData: apiMocks.annotateData,
    saveObject: apiMocks.saveObject,
    startAnnotationTaskFrame: apiMocks.startAnnotationTaskFrame,
    submitAnnotationTaskFrame: apiMocks.submitAnnotationTaskFrame,
    unlockRecord: apiMocks.unlockRecord,
    updateAnnotationTaskCurrentFrame: apiMocks.updateAnnotationTaskCurrentFrame,
}));

vi.mock('../../../src/common/submitValidation', () => ({
    validateBeforeSubmit: validationMocks.validateBeforeSubmit,
}));

import Editor from '../../../src/common/Editor';

function createFrame(overrides: Partial<IFrame> = {}): IFrame {
    return {
        id: 'frame-1',
        datasetId: 'dataset-1',
        pointsUrl: '',
        queryTime: '2026-05-26T00:00:00.000Z',
        loadState: '',
        classifications: [],
        needSave: true,
        dataStatus: 'VALID',
        annotationStatus: 'NOT_ANNOTATED',
        skipped: false,
        ...overrides,
    };
}

function createEditor() {
    const editor = new Editor();
    editor.bsState = {
        query: { taskId: 'task-1' },
        saving: false,
        saveFailed: false,
        drafting: false,
        validing: false,
        submitting: false,
        modifying: false,
        recordId: 'record-1',
        datasetId: 'dataset-1',
        datasetName: '',
        datasetType: '',
        user: {
            id: 'user-1',
            nickname: '标注员',
        },
    };
    vi.spyOn(editor, 'buildFrameSaveInfo').mockImplementation((frame: IFrame) => ({
        dataId: frame.id,
        objects: [],
        dataAnnotations: [],
    }));
    vi.spyOn(editor, 'updateBackId').mockImplementation(() => {});
    vi.spyOn(editor, 'showMsg').mockImplementation(() => {});
    return editor;
}

describe('Editor.saveObject', () => {
    beforeEach(() => {
        apiMocks.annotateData.mockReset();
        apiMocks.saveObject.mockReset();
        apiMocks.startAnnotationTaskFrame.mockReset();
        apiMocks.submitAnnotationTaskFrame.mockReset();
        apiMocks.unlockRecord.mockReset();
        apiMocks.updateAnnotationTaskCurrentFrame.mockReset();
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('正式保存成功后回填保存状态并提交任务帧', async () => {
        const editor = createEditor();
        const frame = createFrame();
        apiMocks.saveObject.mockResolvedValue({ 'frame-1': {} });
        apiMocks.submitAnnotationTaskFrame.mockResolvedValue({});

        const result = await editor.saveObject([frame]);

        expect(result).toBe(true);
        expect(apiMocks.saveObject).toHaveBeenCalledWith({
            datasetId: 'dataset-1',
            dataInfos: [{ dataId: 'frame-1', objects: [], dataAnnotations: [] }],
        });
        expect(apiMocks.submitAnnotationTaskFrame).toHaveBeenCalledWith('task-1', 'frame-1');
        expect(frame.needSave).toBe(false);
        expect(editor.bsState.saveFailed).toBe(false);
    });

    it('正式保存失败时保留未保存状态', async () => {
        const editor = createEditor();
        const frame = createFrame();
        apiMocks.saveObject.mockRejectedValue(new Error('save failed'));

        const result = await editor.saveObject([frame]);

        expect(result).toBe(false);
        expect(frame.needSave).toBe(true);
        expect(editor.bsState.saveFailed).toBe(true);
        expect(apiMocks.submitAnnotationTaskFrame).not.toHaveBeenCalled();
    });

    it('无变更帧不发送保存请求', async () => {
        const editor = createEditor();
        const frame = createFrame({ needSave: false });

        const result = await editor.saveObject([frame]);

        expect(result).toBe(true);
        expect(apiMocks.saveObject).not.toHaveBeenCalled();
    });
});

describe('Editor annotation task frame lifecycle', () => {
    beforeEach(() => {
        apiMocks.annotateData.mockReset();
        apiMocks.startAnnotationTaskFrame.mockReset();
        apiMocks.updateAnnotationTaskCurrentFrame.mockReset();
        apiMocks.unlockRecord.mockReset();
    });

    it('starts task frame after locking current frame and then updates current-frame', async () => {
        const editor = createEditor();
        const frame = createFrame({ needSave: false });
        apiMocks.annotateData.mockResolvedValue({ data: 321 });
        apiMocks.startAnnotationTaskFrame.mockResolvedValue(null);
        apiMocks.updateAnnotationTaskCurrentFrame.mockResolvedValue(null);

        await editor.syncAnnotationTaskFrameStart(frame);

        expect(apiMocks.annotateData).toHaveBeenCalledWith({
            datasetId: 'dataset-1',
            dataIds: ['frame-1'],
            operateItemType: 'SINGLE_DATA',
        });
        expect(apiMocks.startAnnotationTaskFrame).toHaveBeenCalledWith('task-1', 'frame-1');
        expect(apiMocks.updateAnnotationTaskCurrentFrame).toHaveBeenCalledWith('task-1', 'frame-1');
        expect(editor.bsState.recordId).toBe('321');
        expect(apiMocks.annotateData.mock.invocationCallOrder[0]).toBeLessThan(
            apiMocks.startAnnotationTaskFrame.mock.invocationCallOrder[0],
        );
        expect(apiMocks.startAnnotationTaskFrame.mock.invocationCallOrder[0]).toBeLessThan(
            apiMocks.updateAnnotationTaskCurrentFrame.mock.invocationCallOrder[0],
        );
    });

    it('unlocks current record and clears recordId after success', async () => {
        const editor = createEditor();
        apiMocks.unlockRecord.mockResolvedValue({ data: null });

        const result = await editor.unlockCurrentRecord();

        expect(result).toBe(true);
        expect(apiMocks.unlockRecord).toHaveBeenCalledWith('record-1');
        expect(editor.bsState.recordId).toBe('');
    });
});

describe('Editor.submitDemo', () => {
    it('shows failed validation as a persistent closable message capped at 300 characters', async () => {
        const editor = createEditor();
        validationMocks.validateBeforeSubmit.mockReturnValue(['问题'.repeat(200)]);

        const result = await editor.submitDemo();

        expect(result).toBe(false);
        expect(editor.showMsg).toHaveBeenCalledWith(
            'error',
            expect.stringContaining('提交校验未通过'),
            { persistent: true, closable: true, maxLength: 300 },
        );
    });

    it('shows successful validation as a persistent closable message', async () => {
        const editor = createEditor();
        validationMocks.validateBeforeSubmit.mockReturnValue([]);
        vi.spyOn(editor, 'saveObject').mockResolvedValue(true);

        const result = await editor.submitDemo();

        expect(result).toBe(true);
        expect(editor.showMsg).toHaveBeenCalledWith(
            'success',
            '提交校验通过，已标记为已保存',
            { persistent: true, closable: true, maxLength: 300 },
        );
    });
});
