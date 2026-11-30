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

            const dataset = bm.datasetKey || (editor.bsState as any).demoDataset || 'trial';
        } catch (error: any) {
            console.error(error);
            editor.handleErr(error, 'Demo 数据加载失败');
        }
        editor.showLoading(false);
    }

    function onAction(action: IAction) {
        if ((editor.bsState as any).qcMode || editor.bsState.sampleSubmitted) return;
        switch (action) {
            case 'save':
                editor.saveObject();
                break;
        }
    }

    return { init, onAction };
}
