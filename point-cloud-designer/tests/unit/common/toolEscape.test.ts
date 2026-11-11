import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import Editor from '../../../src/common/Editor';

describe('Esc保留工具', () => {
    it('通过快捷键动作切到移动工具时退出直接缩放', async () => {
        const editor = new Editor();
        vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
        vi.spyOn(editor, 'toggleTranslate').mockImplementation(() => {});
        editor.state.config.activeSelect = true;
        await editor.actionManager.execute('toggleTranslate');
        expect(editor.state.config.activeSelect).toBe(false);
        expect(editor.state.config.activeTranslate).toBe(true);
    });
    it('保留选择或移动工具高亮以及已经选中的对象', () => {
        const editor = new Editor();
        vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
        const box = editor.createAnnotate3D(
            new THREE.Vector3(),
            editor.pc.scene.scale.clone(),
            editor.pc.scene.rotation.clone(),
        );
        editor.selectObject(box);
        for (const key of ['activeSelect', 'activeTranslate'] as const) {
            editor.state.config.activeSelect = false;
            editor.state.config.activeTranslate = false;
            editor.state.config[key] = true;
            editor.actionManager.handleEsc();
            expect(editor.state.config[key]).toBe(true);
            expect(editor.pc.selection).toContain(box);
        }
        editor.state.config.activeTranslate = false;
        editor.actionManager.handleEsc();
        expect(editor.pc.selection).toHaveLength(0);
    });
    it('取消草图后同一绘制工具继续等待落点', () => {
        const editor = new Editor();
        vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
        const execute = vi.fn(() => {
            editor.state.config.active3DBox = true;
            return new Promise(() => {});
        });
        const end = vi.fn(() => {
            editor.state.config.active3DBox = false;
        });
        editor.actionManager.registryAction('createObjectWith3', {
            name: 'createObjectWith3',
            valid: () => true,
            execute,
            end,
        });
        void editor.actionManager.execute('createObjectWith3');
        editor.actionManager.handleEsc();
        expect(end).toHaveBeenCalledTimes(1);
        expect(execute).toHaveBeenCalledTimes(2);
        expect(editor.state.config.active3DBox).toBe(true);
        expect(editor.actionManager.currentAction?.name).toBe('createObjectWith3');
    });
});
