import { useInjectEditor } from '../state';
import { OPType, StatusType } from 'pc-editor';
import { IBsUIType } from '../config/ui';

export default function useUI() {
    let editor = useInjectEditor();
    let state = editor.state;

    function canEdit() {
        return state.modeConfig.op === OPType.EXECUTE || state.modeConfig.name === 'all';
    }
    function canAnnotate() {
        return state.modeConfig.op === OPType.VERIFY || state.modeConfig.name === 'all';
    }

    function canOperate() {
        return state.status !== StatusType.Create;
    }

    /** 立体框工具允许切帧，由加载流程取消草图并恢复绘制；其他编辑仍沿用原限制。 */
    function canChangeFrame() {
        return canOperate() || editor.actionManager.currentAction?.name === 'createObjectWith3';
    }

    function isPlay() {
        return state.status === StatusType.Play;
    }
    function isCheck() {
        return state.config.showCheckView;
    }
    function isQcMode() {
        return state.modeConfig?.name === 'qc';
    }

    function has(name: IBsUIType | string) {
        return state.modeConfig.ui[name];
    }

    return {
        canEdit,
        canAnnotate,
        canOperate,
        canChangeFrame,
        isPlay,
        isCheck,
        isQcMode,
        has,
    };
}
