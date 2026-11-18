import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusType } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import { bindToolShortcuts } from '../../../src/common/toolShortcuts';

const cleanups: Array<() => void> = [];
function setup() {
    const editor = new Editor();
    editor.state.modeConfig = modes.execute;
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    vi.spyOn(editor, 'toggleTranslate').mockImplementation(() => {});
    cleanups.push(bindToolShortcuts(editor));
    return editor;
}
function press(key: string, options: KeyboardEventInit = {}, target: EventTarget = document) {
    const event = new KeyboardEvent('keydown', {
        key,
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
describe('数字工具快捷键', () => {
    it('2选择移动，重复2不取消；1选择选择工具，不移动观察相机', async () => {
        const editor = setup();
        const execute = vi.spyOn(editor.actionManager, 'execute');
        press('2');
        await Promise.resolve();
        expect(editor.state.config.activeTranslate).toBe(true);
        expect(editor.state.config.activeSelect).toBe(false);
        press('2');
        expect(editor.state.config.activeTranslate).toBe(true);
        press('1');
        expect(editor.state.config.activeSelect).toBe(true);
        expect(editor.state.config.activeTranslate).toBe(false);
        for (const key of ['3', '4', '5', '6']) expect(press(key).defaultPrevented).toBe(false);
        expect(execute.mock.calls.map(([name]) => name)).toEqual(['toggleTranslate']);
    });
    it.each(['saving', 'submitting', 'modal', 'input', 'ctrl', 'repeat'])(
        '%s不切换工具',
        (reason) => {
            const editor = setup();
            editor.state.config.activeSelect = false;
            if (reason === 'saving') editor.bsState.saving = true;
            if (reason === 'submitting') editor.bsState.submitting = true;
            if (reason === 'modal') editor.state.status = StatusType.Modal;
            const input = document.createElement('input');
            document.body.append(input);
            press(
                '1',
                { ctrlKey: reason === 'ctrl', repeat: reason === 'repeat' },
                reason === 'input' ? input : document,
            );
            expect(editor.state.config.activeSelect).toBe(false);
        },
    );
    it('审核模式只能选择，移动不越过工具权限', () => {
        const editor = setup();
        editor.state.modeConfig = modes.qc;
        press('2');
        expect(editor.state.config.activeTranslate).toBe(false);
        press('1');
        expect(editor.state.config.activeSelect).toBe(true);
    });
});
