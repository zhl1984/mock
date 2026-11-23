import type Editor from './Editor';
import MockBusinessManager from './MockBusinessManager';
import { getStackMode, loadRoiConfig } from './demoStore';
import { applyStackFrames } from './stackFrames';
import { applyRoiVisualization } from './roi';

async function finishClipLoad(editor: Editor, bm: MockBusinessManager) {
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
export async function switchDemoClip(editor: Editor, clipIndex: number): Promise<boolean> {
    const bm = editor.businessManager as MockBusinessManager;
    if (!bm?.clips?.length) return false;
    if (clipIndex === bm.clipIndex) return true;
    if (clipIndex < 0 || clipIndex >= bm.clips.length) return false;

    editor.showLoading(true);
    try {
        const saved = await editor.saveObject(editor.state.frames, true);
        if (!saved) {
            editor.showMsg('error', '保存失败，已取消切换 Clip');
            return false;
        }

        await bm.applyClip(clipIndex, true);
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
