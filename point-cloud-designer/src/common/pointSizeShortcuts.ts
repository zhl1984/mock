import type { Editor } from 'pc-editor';

const INPUT_SELECTOR =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], .ant-select-dropdown, .ant-popover';

/** 输入控件及打开的浮层保留原生按键，避免误调整背后的点云。 */
function isEditing(target: EventTarget | null): boolean {
    if (target instanceof Element && target.closest(INPUT_SELECTOR)) return true;
    return Array.from(
        document.querySelectorAll('.ant-modal-wrap, .ant-select-dropdown, .ant-popover'),
    ).some(
        (element) =>
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== 'hidden',
    );
}

/** 统一主键盘、小键盘和长按行为；仅调整显示偏好，不修改标注或撤销记录。 */
export function bindPointSizeShortcuts(editor: Editor): () => void {
    function handleKeyDown(event: KeyboardEvent): void {
        if (
            event.defaultPrevented ||
            event.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            isEditing(event.target) ||
            isEditing(document.activeElement)
        )
            return;
        const direction = ['+', '='].includes(event.key) ? 1 : event.key === '-' ? -1 : 0;
        if (!direction) return;
        event.preventDefault();
        const current = editor.state.config.pointSize;
        // 用整数刻度计算，避免连续按键后出现0.30000000004等浮点尾数。
        const next = Math.min(100, Math.max(1, Math.round(current * 10) + direction)) / 10;
        if (next === current) return;
        editor.state.config.pointSize = next;
        editor.pc.material.setUniforms({ pointSize: next * 10 });
        editor.pc.render();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
}
