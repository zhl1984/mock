import type { Editor } from 'pc-editor';

const EDITING_SELECTOR =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], .ant-popover, .ant-select-dropdown';

/** 配置开关共用状态；输入及可见浮层保留原生N，不影响文字录入。 */
function isEditing(target: EventTarget | null): boolean {
    if (target instanceof Element && target.closest(EDITING_SELECTOR)) return true;
    return Array.from(
        document.querySelectorAll(
            '[role="dialog"], .ant-modal-wrap, .ant-popover, .ant-select-dropdown, .cuboid-tool-panel, .pc-ai-panel, .pc-workbench-settings-popover'
        )
    ).some(
        (element) =>
            element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
    );
}

/** N仅切换显示偏好，忽略组合键及长按，不产生标注和撤销记录。 */
export function bindOnlySelectedShortcuts(editor: Editor): () => void {
    function handleKeyDown(event: KeyboardEvent): void {
        if (
            event.key.toLowerCase() !== 'n' ||
            event.defaultPrevented ||
            event.repeat ||
            event.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey ||
            isEditing(event.target) ||
            isEditing(document.activeElement)
        )
            return;
        event.preventDefault();
        editor.state.config.onlySelected = !editor.state.config.onlySelected;
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
}
