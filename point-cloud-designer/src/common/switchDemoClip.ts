import type Editor from './Editor';
import MockBusinessManager from './MockBusinessManager';
import { getStackMode, loadRoiConfig } from './demoStore';
import { applyStackFrames } from './stackFrames';
import { applyRoiVisualization } from './roi';
import { readPointCloudProgress, savePointCloudProgress, type SampleProgress } from '../../../src/api/point-cloud-qc-mock';
import modes from '../config/mode';
import { findNextPendingSample } from '@/components/annotation/sampleWorkflow';

export function applySampleMode(editor: Editor) {
    editor.setMode(editor.bsState.qcMode ? modes.qc : editor.bsState.sampleSubmitted ? modes.submitted : modes.execute);
}

export async function updateSampleProgress(editor: Editor, patch: SampleProgress) {
    const bm = editor.businessManager;
    await savePointCloudProgress(bm.datasetKey, editor.bsState.seriesFrameId || '', patch);
    if ('submitted' in patch) editor.bsState.sampleSubmitted = patch.submitted;
    if ('reviewDecision' in patch) editor.bsState.sampleReviewDecision = patch.reviewDecision;
    applySampleMode(editor);
}

export async function advancePendingClip(editor: Editor, review: boolean) {
    const bm = editor.businessManager;
    try {
        const index = await findNextPendingSample(bm.clipIndex, bm.clips.length, review, (index) =>
            readPointCloudProgress(bm.datasetKey, bm.clips[index].id),
        );
        if (index !== undefined) return await switchDemoClip(editor, index, true);
        editor.showMsg('success', '后续暂无待处理样本');
    } catch (error) {
        editor.handleErr(error, '读取样本状态失败');
    }
    return false;
}

async function finishClipLoad(editor: Editor, bm: MockBusinessManager) {
    const progress = await readPointCloudProgress(bm.datasetKey, editor.bsState.seriesFrameId || '');
    editor.bsState.sampleSubmitted = !!progress.submitted;
    editor.bsState.sampleReviewDecision = progress.reviewDecision;
    applySampleMode(editor);
    (editor.state.config as any).stackMode = getStackMode();
    (editor.state.config as any).stackNeighbor = bm.manifest?.stackNeighbor ?? 3;
    (editor.state.config as any).roi = loadRoiConfig();

    if (editor.state.isSeriesFrame) {
        await editor.loadManager.loadAllObjects();
    }
    await editor.loadFrame(0, false, true);
    applyRoiVisualization(editor);

    editor.setSources([
        {
            name: '人工标注',
            sourceId: editor.state.config.withoutTaskId,
            sourceType: 'DATA_FLOW' as any,
        },
    ]);

    if ((editor.state.config as any).stackMode) {
        await applyStackFrames(editor);
    }
}

/** Switch clip within the current demo task; persists current annotations first. */
export async function switchDemoClip(editor: Editor, clipIndex: number, alreadySaved = false): Promise<boolean> {
    const bm = editor.businessManager as MockBusinessManager;
    if (!bm?.clips?.length) return false;
    if (clipIndex === bm.clipIndex) return true;
    if (clipIndex < 0 || clipIndex >= bm.clips.length) return false;

    editor.showLoading(true);
    try {
        const saved = alreadySaved || editor.bsState.qcMode || editor.bsState.sampleSubmitted || await editor.saveObject(editor.state.frames, true);
        if (!saved) {
            editor.showMsg('error', '保存失败，已取消切换 Clip');
            return false;
        }

        bm.applyClip(clipIndex, true);
        await finishClipLoad(editor, bm);

        const clip = bm.currentClip;
        editor.showMsg(
            'success',
            `已切换到 ${clip?.name || clip?.id || 'Clip'}（${bm.clipIndex + 1}/${bm.clipCount}）`,
        );
        return true;
    } catch (error: any) {
        console.error(error);
        editor.handleErr(error, '切换 Clip 失败');
        return false;
    } finally {
        editor.showLoading(false);
    }
}

export { finishClipLoad };
