import { IAction, IPageHandler } from '../type';
import { useInjectEditor } from '../state';
import modes from '../config/mode';
import MockBusinessManager from '../common/MockBusinessManager';
import { finishClipLoad, switchDemoClip } from '../common/switchDemoClip';
import { isQcWorkbench } from '../common/workbenchMode';

export { switchDemoClip };

export function demo(): IPageHandler {
    const editor = useInjectEditor();

    async function init() {
        const qcMode = isQcWorkbench(editor.bsState.query || {});
        (editor.bsState as any).qcMode = qcMode;
        // QC: view-only editor mode; annotate: full execute.
        editor.setMode(qcMode ? modes.qc : modes.execute);
        editor.showLoading(true);
        try {
            const bm = editor.businessManager as MockBusinessManager;
            await bm.bootstrap();
            // demoMode / recordId / clipCount are set inside bootstrap so Header reacts immediately.
            (editor.bsState as any).demoMode = true;
            (editor.bsState as any).qcMode = qcMode;
            await finishClipLoad(editor, bm);

            const dataset =
                bm.datasetKey || (editor.bsState as any).demoDataset || 'trial';
            const profile = bm.taskType;
            const navTip =
                profile === 'SINGLE_FRAME_3D'
                    ? '顶部可切换任务类型；样本导航：上一样本 / 下一样本'
                    : '顶部可切换任务类型；Clip 导航：上一段 / 下一段';
            const clipTip =
                bm.clipCount > 1 ? `当前任务含 ${bm.clipCount} 个${profile === 'SINGLE_FRAME_3D' ? '样本' : 'Clip'}。` : '';
            const modeTip = qcMode
                ? `质检工作台（只读标注）。可对 Clip / 对象发表质检评论。切回标注：去掉 mode=qc 或 ?mode=annotate`
                : `${bm.taskName}。${navTip} ${clipTip}`.trim();
            editor.showMsg('success', modeTip.trim());
        } catch (error: any) {
            console.error(error);
            editor.handleErr(error, 'Demo 数据加载失败');
        }
        editor.showLoading(false);
    }

    function onAction(action: IAction) {
        if ((editor.bsState as any).qcMode) return;
        switch (action) {
            case 'save':
                editor.saveObject();
                break;
        }
    }

    return { init, onAction };
}
