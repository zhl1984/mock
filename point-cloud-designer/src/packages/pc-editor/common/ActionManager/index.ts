import Editor from '../../Editor';
import * as Actions from './action';
import { IAction } from './type';
import { StatusType } from '../../type';
import { Box } from 'pc-render';

export type IActionName = keyof typeof Actions;

Object.keys(Actions).forEach((name) => {
    Actions[name as IActionName].name = name;
});

export let AllActions = Object.keys(Actions) as IActionName[];

interface IActionArgs {
    createAnnotation: { object: Box };
    projectObject2D: { updateFlag?: boolean; createFlag?: boolean; selectFlag?: boolean };
    [key: string]: any;
}

export default class ActionManager {
    // static Actions = Actions;
    editor: Editor;
    actions: Record<string, IAction>;
    currentAction: IAction | null = null;
    // 取消或切帧后旧异步动作不得结束新启动的同名动作。
    private executionId = 0;
    constructor(editor: Editor) {
        this.editor = editor;
        this.actions = { ...Actions };
    }

    registryAction(name: string, action: IAction) {
        this.actions[name] = action;
    }

    /** 连续绘制保持同一工具会话，切帧快捷键单独通过原加载流程取消草图。 */
    async execute<T extends IActionName>(name: T | T[], args?: IActionArgs[T]): Promise<any> {
        if (
            this.currentAction?.name === 'createObjectWith3' &&
            [StatusType.Default, StatusType.Create].includes(this.editor.state.status) &&
            (name === 'nextFrame' || name === 'preFrame')
        ) {
            return this.editor.loadFrame(
                this.editor.state.frameIndex + (name === 'nextFrame' ? 1 : -1),
            );
        }
        let action = null;
        if (Array.isArray(name)) {
            action = this.getEnableAction(name);
        } else {
            action = this.actions[name] as IAction;
        }

        if (!action) return;

        // 等待落点不独占动作管理器；临时执行有效操作后再恢复原绘制工具。
        const resumeDrawing =
            this.currentAction?.name === 'createObjectWith3' &&
            this.editor.state.status === StatusType.Default &&
            action.name !== 'createObjectWith3' &&
            action.valid(this.editor);
        if (resumeDrawing) this.stopCurrentAction();

        if (this.isBlocked()) {
            console.log(`action ${name} blocked`);
            return;
        }

        let result;
        if (action.valid(this.editor)) {
            console.log('action start:', action.name);

            this.currentAction = action;
            const executionId = ++this.executionId;
            try {
                do {
                    result = await action.execute(this.editor, args);
                } while (
                    action.repeatAfterComplete &&
                    result &&
                    this.editor.state.config.continuousAnnotation &&
                    executionId === this.executionId &&
                    this.currentAction === action &&
                    action.valid(this.editor)
                );
            } catch (e) {
                console.error('action error:', name);
                console.error(e);
            }
            // 旧请求完成时不清理后续工具、切帧或绘制会话。
            if (executionId !== this.executionId) return result;
            this.currentAction = null;
            action.end(this.editor);
            // A successful drawing can leave drawing mode without clearing the selected result.
            if (result && action.repeatAfterComplete && !this.editor.state.config.continuousAnnotation) {
                this.editor.state.config.activeSelect = true;
                this.editor.pc.render();
            }
            console.log('action end:', name);
            // 移动工具是明确的工具切换；其他操作完成后继续等待新对象落点。
            if (
                resumeDrawing &&
                action.name !== 'toggleTranslate' &&
                !this.isBlocked() &&
                !this.editor.state.config.activeTranslate
            ) {
                this.execute('createObjectWith3');
            }
        }

        return result;
    }

    isBlocked() {
        return this.currentAction || this.editor.state.status !== StatusType.Default;
    }

    getEnableAction(names: IActionName[]) {
        let config = this.editor.state.modeConfig;
        for (let i = 0; i < names.length; i++) {
            let name = names[i];
            let action = this.actions[name] as IAction;
            if (action && config.actions[name] && action.valid(this.editor)) return action;
        }

        return null;
    }

    /** 终止当前草图，并使尚未返回的异步绘制结果失效。 */
    stopCurrentAction() {
        if (!this.currentAction) return;

        this.executionId++;
        this.currentAction.end(this.editor);
        console.log(`stop action: ${this.currentAction.name}`);

        this.currentAction = null;
    }

    /** Esc取消草稿和对象选择，保持当前工具并让绘制工具继续等待落点。 */
    handleEsc() {
        let drawing: IActionName | undefined;
        if (this.currentAction) {
            const name = this.currentAction.name as IActionName;
            if (['createObjectWith3', 'create2DBox', 'create2DRect'].includes(name)) {
                drawing = name;
            }
            // 先回滚进行中的操作，使其旧异步结果失效，再清除选择。
            this.stopCurrentAction();
        }
        // 工具高亮与对象选择互相独立，移动/选择工具启用时也需要取消对象。
        if (this.editor.pc.selection.length > 0) this.editor.selectObject();
        // 清除旧轨迹后才恢复绘制，避免新对象沿用刚取消选择的轨迹。
        if (drawing) void this.execute(drawing);
        this.editor.pc.render();
    }

    handleTab() {
        let createActions: IActionName[] = [
            'create2DBox',
            'create2DRect',
            'createAnnotation',
            'createObjectWith3',
        ];

        let config = this.editor.state.config;
        if (this.currentAction) {
            let action = this.currentAction;
            let actionName = action.name as IActionName;

            if (createActions.indexOf(actionName) < 0) return;

            this.stopCurrentAction();

            switch (actionName) {
                case 'create2DBox':
                    config.active2DBox = false;
                case 'create2DRect':
                    config.activeRect = false;
                case 'createAnnotation':
                    config.activeAnnotation = false;
                case 'createObjectWith3':
                    config.active3DBox = false;
            }
        }
    }

    isActionValid(name: IActionName) {
        let action = this.actions[name] as IAction;
        if (!action) return false;

        return action.valid(this.editor);
    }
}
