import { watch } from 'vue';
import { Vector3 } from 'three';
import { OPType, StatusType } from 'pc-editor';
import type Editor from './Editor';
import { Box, Event, ResizeTransAction, type SideRenderView } from 'pc-render';

const ROTATION_STEP = Math.PI / 180;
const ROTATION_INTERVAL = 40;
const TRANSLATION_STEP = 0.02;
const INPUT_SELECTOR =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]';

/** 输入和浮层保留自身的键盘操作，不能穿透为画布编辑。 */
function hasKeyboardOverlay(target: EventTarget | null): boolean {
    if (
        target instanceof Element &&
        target.closest(`${INPUT_SELECTOR}, .ant-popover, [role="dialog"]`)
    )
        return true;
    return Array.from(
        document.querySelectorAll('.ant-modal-wrap, .ant-select-dropdown, .ant-popover'),
    ).some(
        (element) =>
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility !== 'hidden',
    );
}

/** 为三视图绑定按屏幕方向微调和悬停旋转，不改变视图以外的快捷键。 */
export function bindSideViewRotation(editor: Editor, view: SideRenderView): () => void {
    const region = view.container.parentElement || view.container;
    const action = view.getAction('resize-translate');
    if (!(action instanceof ResizeTransAction)) return () => {};
    let hovered = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let session:
        | { object: Box; frameIndex: number; key: string; angle: number; direction: number }
        | undefined;

    /** 每次重复都重新校验目标与权限，切帧或改选后绝不继续旋转旧对象。 */
    function canRotate(): boolean {
        const { state, pc } = editor;
        const object = view.object;
        return (
            hovered &&
            view.isEnable() &&
            region.getClientRects().length > 0 &&
            state.modeConfig.op === OPType.EXECUTE &&
            !!state.modeConfig.actions.rotationZLeft &&
            state.status === StatusType.Default &&
            !editor.bsState.saving &&
            !editor.bsState.submitting &&
            state.frames[state.frameIndex]?.loadState === 'complete' &&
            !state.config.showSingleImgView &&
            state.config.showSideView &&
            pc.selection.length === 1 &&
            object instanceof Box &&
            object.visible &&
            pc.selection[0] === object &&
            action.isEnable() &&
            action.editConfig.transform &&
            !hasKeyboardOverlay(document.activeElement) &&
            (!session || (session.object === object && session.frameIndex === state.frameIndex))
        );
    }

    /** 松键、离开或中断时先清定时器，再走原有旋转结束及相机归中流程。 */
    function stop(): void {
        if (timer !== undefined) clearInterval(timer);
        timer = undefined;
        if (!session) return;
        const rotating = session.key === 'q' || session.key === 'e';
        session = undefined;
        if (rotating) action.endRotation();
        else action.updateEnd();
    }

    /** 键盘旋转持续让相机跟随框体，保持投影框固定，只呈现内部点云的转动。 */
    function rotate(): void {
        if (!session || !canRotate()) {
            stop();
            return;
        }
        if ('wasd'.includes(session.key)) {
            // 相机局部X/Y正方向就是屏幕右/上；无论框朝向如何都遵循当前视图。
            const horizontal = session.key === 'd' ? 1 : session.key === 'a' ? -1 : 0;
            const vertical = session.key === 'w' ? 1 : session.key === 's' ? -1 : 0;
            const offset = new Vector3(horizontal, vertical, 0)
                .applyQuaternion(view.camera.quaternion)
                .multiplyScalar(TRANSLATION_STEP);
            action.updateChange({ position: session.object.position.clone().add(offset) }, 'move');
            return;
        }
        session.angle += session.direction * ROTATION_STEP;
        action.rotateByAngle(session.angle);
        // 手动拖动仍固定相机；仅键盘路径逐次适配相机，并将编辑控制保持水平。
        view.fitObject();
        action.rectTool.rotation = 0;
        action.rectTool.updateRotation();
        view.render();
    }

    /** 捕获Q/E/WASD避免旧局部轴平移同时执行；长按由固定频率定时器处理。 */
    function handleKeyDown(event: KeyboardEvent): void {
        const key = event.key.toLowerCase();
        if (
            session &&
            (key !== session.key ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey)
        )
            stop();
        if (
            !hovered ||
            !['q', 'e', 'w', 'a', 's', 'd'].includes(key) ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey ||
            event.isComposing
        )
            return;
        event.stopImmediatePropagation();
        // 不阻止文本的默认输入，同时阻断背后的对象平移。
        if (hasKeyboardOverlay(event.target)) return;
        event.preventDefault();
        if (
            event.repeat ||
            session ||
            !canRotate() ||
            action.isRotating ||
            !view.needFit ||
            ('wasd'.includes(key) && !action.editConfig.move)
        )
            return;
        session = {
            object: view.object as Box,
            frameIndex: editor.state.frameIndex,
            key,
            angle: 0,
            // 相机跟随对象旋转后，点云在屏幕上呈现Q顺时针、E逆时针。
            direction: key === 'q' ? 1 : -1,
        };
        if (key === 'q' || key === 'e') action.beginRotation();
        rotate();
        timer = setInterval(rotate, ROTATION_INTERVAL);
    }

    /** 松开当前旋转键后立即停止，原生keyup仍可供其他控件清理状态。 */
    function handleKeyUp(event: KeyboardEvent): void {
        if (event.key.toLowerCase() === session?.key) stop();
    }

    /** 悬停包含视图标题和编辑框，不依赖键盘焦点或之前点击过的视图。 */
    function handleEnter(): void {
        hovered = true;
    }
    /** 离开视图时结束本次操作，移入另一视图后须重新按键。 */
    function handleLeave(): void {
        hovered = false;
        stop();
    }
    /** 页面隐藏和失焦时终止长按，防止浏览器未派发keyup造成持续修改。 */
    function handleVisibility(): void {
        if (document.hidden) stop();
    }

    const unwatch = watch(
        () => [
            editor.state.frameIndex,
            editor.state.status,
            editor.state.modeConfig.op,
            editor.state.config.showSideView,
            editor.state.config.showSingleImgView,
            editor.bsState.saving,
            editor.bsState.submitting,
        ],
        stop,
        { flush: 'sync' },
    );
    region.addEventListener('mouseenter', handleEnter);
    region.addEventListener('mouseleave', handleLeave);
    region.addEventListener('mousedown', stop);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('focusin', stop);
    window.addEventListener('blur', handleLeave);
    editor.pc.addEventListener(Event.SELECT, stop);

    /** 卸载时释放监听与定时器，避免路由再次进入后按键执行多次。 */
    return () => {
        stop();
        unwatch();
        region.removeEventListener('mouseenter', handleEnter);
        region.removeEventListener('mouseleave', handleLeave);
        region.removeEventListener('mousedown', stop);
        document.removeEventListener('keydown', handleKeyDown, true);
        document.removeEventListener('keyup', handleKeyUp, true);
        document.removeEventListener('visibilitychange', handleVisibility);
        document.removeEventListener('focusin', stop);
        window.removeEventListener('blur', handleLeave);
        editor.pc.removeEventListener(Event.SELECT, stop);
    };
}
