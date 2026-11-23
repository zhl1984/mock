import hotkeys from 'hotkeys-js';
import Editor from '../../Editor';
import hotkeyConfig from '../../config/hotkey';
import type { IHotkeyConfig } from './type';
import { IActionName } from '../ActionManager';

export default class HotkeyManager {
    editor: Editor;
    hotkeyConfigs: IHotkeyConfig[];
    constructor(editor: Editor) {
        this.editor = editor;
        this.hotkeyConfigs = [...hotkeyConfig];
        // this.initHotkey();
    }

    initHotkey() {
        hotkeyConfig.forEach((config) => {
            this.bindConfig(config);
        });
    }

    registryHotkey(configs: IHotkeyConfig<any>[]) {
        this.hotkeyConfigs = [...this.hotkeyConfigs, ...configs];
    }

    setHotKeyFromAction(actions: Record<IActionName, boolean>) {
        hotkeys.unbind();

        let filterConfig = this.hotkeyConfigs.filter((e) => {
            return Array.isArray(e.action) ? validActions(actions, e.action) : actions[e.action];
        });
        filterConfig.forEach((config) => {
            this.bindConfig(config);
        });

        this.bindEsc();
    }

    /** 输入及浮层优先关闭；普通工作区的Esc交由统一动作流程取消选择。 */
    bindEsc() {
        hotkeys('esc', (event) => {
            const target = event.target;
            const hasOverlay = Array.from(
                document.querySelectorAll(
                    '.ant-modal-wrap, .ant-select-dropdown, .ant-popover, .cuboid-tool-panel, .pc-ai-panel',
                ),
            ).some(
                (element) =>
                    element.getClientRects().length > 0 &&
                    getComputedStyle(element).visibility !== 'hidden',
            );
            // 即使焦点仍在画布，打开的配置和确认面板也不能被后台取消选择干扰。
            if (
                event.defaultPrevented ||
                event.repeat ||
                event.isComposing ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                hasOverlay ||
                (target instanceof HTMLElement &&
                    (target.isContentEditable ||
                        target.closest(
                            'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [role="dialog"]',
                        )))
            )
                return;
            event.preventDefault();
            this.editor.actionManager.handleEsc();
        });
    }

    bindTab() {
        hotkeys('tab', (event, handler) => {
            event.preventDefault();
            console.log('tab', '--> ');
            this.editor.actionManager.handleTab();
        });
    }

    /** 属性面板快捷键保留输入、浮层及组合输入行为，并忽略长按重复切换。 */
    bindConfig(config: IHotkeyConfig) {
        hotkeys(config.key, (event, handler) => {
            // Object shortcuts must preserve native text/field editing and modal focus.
            const clipboardAction = String(config.action);
            if (clipboardAction === 'copyObject' || clipboardAction === 'pasteObject') {
                const target = event.target;
                const hasModal = Array.from(document.querySelectorAll('.ant-modal-wrap')).some(
                    (element) => element.getClientRects().length > 0,
                );
                if (
                    event.defaultPrevented ||
                    event.repeat ||
                    event.isComposing ||
                    hasModal ||
                    (target instanceof HTMLElement &&
                        (target.isContentEditable ||
                            target.closest(
                                'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [role="dialog"], .ant-popover',
                            )))
                )
                    return;
            }
            if (config.action === 'toggleClassView') {
                const target = event.target;
                // 弹窗打开时，即使焦点仍在画布上，也不能切换其背后的属性面板。
                const hasModal = Array.from(document.querySelectorAll('.ant-modal-wrap')).some(
                    (element) => element.getClientRects().length > 0,
                );
                if (
                    event.defaultPrevented ||
                    event.repeat ||
                    event.isComposing ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.altKey ||
                    event.shiftKey ||
                    hasModal ||
                    !this.editor.pc.selection.length ||
                    (target instanceof HTMLElement &&
                        (target.isContentEditable ||
                            target.closest(
                                'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [role="dialog"], .ant-select-dropdown, .ant-popover',
                            )))
                )
                    return;
            }
            event.preventDefault();
            console.log(config.key, '--> action:', config.action);

            if (config.viewType) {
                if (this.editor.activeView && this.editor.activeView instanceof config.viewType) {
                    this.editor.actionManager.execute(config.action);
                }
            } else {
                this.editor.actionManager.execute(config.action);
            }
        });
    }
}

function validActions(actionMap: Record<IActionName, boolean>, actions: IActionName[]) {
    for (let i = 0; i < actions.length; i++) {
        let action = actions[i];
        if (actionMap[action]) return true;
    }

    return false;
}
