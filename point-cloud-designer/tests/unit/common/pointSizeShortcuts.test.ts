import { afterEach, describe, expect, it, vi } from 'vitest';
import Editor from '../../../src/common/Editor';
import { bindPointSizeShortcuts } from '../../../src/common/pointSizeShortcuts';

const cleanups: Array<() => void> = [];

/** 使用真实配置与材质，跳过WebGL渲染以验证键盘和点大小的共享状态。 */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    const update = vi.spyOn(editor.pc.material, 'setUniforms');
    const cleanup = bindPointSizeShortcuts(editor);
    cleanups.push(cleanup);
    return { editor, update, cleanup };
}

/** 派发真实键盘事件，保留输入框及浏览器组合键默认行为的断言。 */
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

describe('点大小快捷键', () => {
    it('主键盘和小键盘同步配置与实际材质，连续调整没有浮点尾数', () => {
        const { editor, update } = setup();
        press('+', { shiftKey: true, code: 'Equal' });
        press('=');
        press('+', { code: 'NumpadAdd' });
        expect(editor.state.config.pointSize).toBe(0.4);
        expect(update).toHaveBeenLastCalledWith({ pointSize: 4 });
        press('-', { code: 'NumpadSubtract' });
        expect(editor.state.config.pointSize).toBe(0.3);
        expect(update).toHaveBeenLastCalledWith({ pointSize: 3 });
        expect(editor.cmdManager.cmds).toHaveLength(0);
    });

    it('长按可重复，始终限制在0.1到10，读取滑块最新数值', () => {
        const { editor } = setup();
        editor.state.config.pointSize = 9.9;
        press('+', { repeat: true });
        press('+', { repeat: true });
        expect(editor.state.config.pointSize).toBe(10);
        editor.state.config.pointSize = 0.2;
        press('-', { repeat: true });
        press('-');
        expect(editor.state.config.pointSize).toBe(0.1);
    });

    it('输入框、弹窗与下拉面板保留原生输入', () => {
        const { editor } = setup();
        const input = document.createElement('input');
        document.body.append(input);
        input.focus();
        expect(press('+', {}, input).defaultPrevented).toBe(false);
        input.blur();
        const modal = document.createElement('div');
        modal.className = 'ant-modal-wrap';
        document.body.append(modal);
        vi.spyOn(modal, 'getClientRects').mockReturnValue([
            new DOMRect(),
        ] as unknown as DOMRectList);
        expect(press('-').defaultPrevented).toBe(false);
        expect(editor.state.config.pointSize).toBe(0.1);
    });

    it.each(['ctrlKey', 'metaKey', 'altKey', 'isComposing'])('%s不触发点大小调整', (modifier) => {
        const { editor } = setup();
        expect(press('+', { [modifier]: true }).defaultPrevented).toBe(false);
        expect(editor.state.config.pointSize).toBe(0.1);
    });

    it('卸载后不再响应按键', () => {
        const { editor, cleanup } = setup();
        cleanup();
        press('+');
        expect(editor.state.config.pointSize).toBe(0.1);
    });
});
