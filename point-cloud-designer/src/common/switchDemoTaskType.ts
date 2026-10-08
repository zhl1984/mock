import type Editor from './Editor';
import MockBusinessManager from './MockBusinessManager';
import { finishClipLoad } from './switchDemoClip';
import type { DemoTaskType } from './taskProfile';

export async function switchDemoTaskType(
    editor: Editor,
    taskType: DemoTaskType,
): Promise<boolean> {
    const bm = editor.businessManager as MockBusinessManager;
    if (!bm) return false;

    editor.showLoading(true);
    try {
        const saved = await editor.saveObject(editor.state.frames, true);
        if (!saved) {
            editor.showMsg('error', '保存失败，已取消切换任务类型');
            return false;
        }

        const url = new URL(location.href);
        url.searchParams.set('taskType', taskType === 'SINGLE_FRAME_3D' ? '3d' : '4d');
        history.replaceState({}, '', url.toString());
        editor.bsState.query = Object.fromEntries(url.searchParams.entries()) as any;
        (editor.bsState as any).demoTaskType = taskType;

        editor.reset();
        editor.clear();
        editor.trackManager.clear();
        editor.cmdManager.reset();

        await bm.bootstrap();
        await finishClipLoad(editor, bm);
        editor.showMsg('success', `已切换到 ${bm.taskName}`);
        return true;
    } catch (error: any) {
        console.error(error);
        editor.handleErr(error, '切换任务类型失败');
        return false;
    } finally {
        editor.showLoading(false);
    }
}
