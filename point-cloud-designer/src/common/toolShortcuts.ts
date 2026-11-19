import { StatusType } from 'pc-editor';
import type Editor from './Editor';

const EDITING_SELECTOR =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], .ant-popover, .ant-select-dropdown';

/** 数字键与工具栏共用工具状态；输入、浮层及忙碌状态保留原有键盘行为。 */
export function bindToolShortcuts(editor: Editor): () => void {
    function handleKeyDown(event: KeyboardEvent): void {
        const key = event.key;
        if (
            (key !== '1' && key !== '2') ||
            event.defaultPrevented ||
            event.repeat ||
            event.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey ||
            ![StatusType.Default, StatusType.Create].includes(editor.state.status) ||
            editor.bsState.saving ||
            editor.bsState.submitting ||
            editor.state.config.showSingleImgView ||
            (event.target instanceof Element && event.target.closest(EDITING_SELECTOR)) ||
            document.activeElement?.closest(EDITING_SELECTOR) ||
            Array.from(
                document.querySelectorAll(
                    '[role="dialog"], .ant-modal-wrap, .ant-popover, .ant-select-dropdown, .cuboid-tool-panel, .pc-ai-panel, .pc-workbench-settings-popover',
                ),
            ).some(
                (element) =>
                    element.getClientRects().length > 0 &&
                    getComputedStyle(element).visibility !== 'hidden',
            ) ||
            (key === '2' && !editor.state.modeConfig.ui.translate)
        )
            return;

        event.preventDefault();
        editor.actionManager.stopCurrentAction();
        const config = editor.state.config;
        if (key === '1') {
            editor.toggleTranslate(false);
            config.activeTranslate = false;
            config.active3DBox = false;
            config.activeSelect = true;
            editor.pc.render();
        } else if (!config.activeTranslate) {
            editor.actionManager.execute('toggleTranslate');
        }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
}
