import { afterEach, describe, expect, it, vi } from 'vitest';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import { bindOnlySelectedShortcuts } from '../../../src/common/onlySelectedShortcuts';

const cleanups: Array<() => void> = [];
/** 使用真实状态，确认快捷键不产生标注修改。 */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    const cleanup = bindOnlySelectedShortcuts(editor);
    cleanups.push(cleanup);
    return { editor, cleanup };
}
/** 派发可取消按键，用于校验输入和浏览器组合键保护。 */
function press(options: KeyboardEventInit = {}, target: EventTarget = document) {
    const event = new KeyboardEvent('keydown', {
        key: 'n',
        bubbles: true,
        cancelable: true,
        ...options,
    });
    target.dispatchEvent(event);
    return event;
}
afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    document.body.replaceChildren();
});
describe('仅显示选中快捷键', () => {
    it('默认关闭，N切换共享状态，质检也可切换且不修改标注', () => {
        const { editor } = setup();
        expect(editor.state.config.onlySelected).toBe(false);
        expect(press().defaultPrevented).toBe(true);
        expect(editor.state.config.onlySelected).toBe(true);
        editor.state.modeConfig = modes.qc;
        press({ key: 'N' });
        expect(editor.state.config.onlySelected).toBe(false);
        expect(editor.cmdManager.cmds).toHaveLength(0);
    });
    it.each(['repeat', 'isComposing', 'ctrlKey', 'metaKey', 'altKey', 'shiftKey'])(
        '忽略%s',
        (modifier) => {
            const { editor } = setup();
            expect(press({ [modifier]: true }).defaultPrevented).toBe(false);
            expect(editor.state.config.onlySelected).toBe(false);
        }
    );
    it('输入框及可见弹窗中不切换，卸载释放监听', () => {
        const { editor, cleanup } = setup();
        const input = document.createElement('input');
        document.body.append(input);
        input.focus();
        press({}, input);
        input.blur();
        const modal = document.createElement('div');
        modal.setAttribute('role', 'dialog');
        document.body.append(modal);
        vi.spyOn(modal, 'getClientRects').mockReturnValue([
            new DOMRect(),
        ] as unknown as DOMRectList);
        press();
        expect(editor.state.config.onlySelected).toBe(false);
        modal.remove();
        cleanup();
        press();
        expect(editor.state.config.onlySelected).toBe(false);
    });
});
