import { onBeforeUnmount, onMounted, ref, watch, type CSSProperties, type Ref } from 'vue';

type Position = { x: number; y: number };
type Drag = {
    pointerId: number;
    clientX: number;
    clientY: number;
    origin: Position;
    header: HTMLElement;
};

/** 在点云画布内拖动属性面板，仅保留当前组件会话的位置。 */
export function useDraggablePanel(panel: Ref<HTMLElement | undefined>, visible: () => boolean) {
    const style = ref<CSSProperties>();
    let position: Position | undefined;
    let drag: Drag | undefined;
    let observer: ResizeObserver | undefined;

    /** 拖动允许贴齐画布四边；仅初始位置留10px，长表单在面板内滚动。 */
    function updateLayout() {
        const element = panel.value;
        const area = element?.parentElement;
        if (!element || !area) return;
        const width = Math.min(330, area.clientWidth);
        const height = area.clientHeight;
        const maxX = Math.max(0, area.clientWidth - width);
        const maxY = Math.max(0, area.clientHeight - Math.min(element.offsetHeight, height));
        const x = Math.max(0, Math.min(maxX, position?.x ?? maxX - 10));
        const y = Math.max(0, Math.min(maxY, position?.y ?? 10));
        // 初次仍跟随右上角，只有拖动后才保留相对于画布的坐标。
        if (position) position = { x, y };
        style.value = {
            left: `${x}px`,
            top: `${y}px`,
            right: 'auto',
            bottom: 'auto',
            width: `${width}px`,
            maxHeight: `${height}px`,
        };
    }

    /** 移动主指针时更新位置；不向点云画布传播相机操作。 */
    function move(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        position = {
            x: drag.origin.x + event.clientX - drag.clientX,
            y: drag.origin.y + event.clientY - drag.clientY,
        };
        updateLayout();
    }

    /** 关闭、松开及卸载统一释放捕获与监听，避免遗留拖动状态。 */
    function stop() {
        const previous = drag;
        drag = undefined;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        if (previous?.header.hasPointerCapture(previous.pointerId)) {
            previous.header.releasePointerCapture(previous.pointerId);
        }
    }

    /** 仅结束当前拖动指针，忽略其他触点的抬起事件。 */
    function finish(event: PointerEvent) {
        if (event.pointerId === drag?.pointerId) stop();
    }

    /** 标题转交事件，表单、显隐及关闭图标由子组件排除。 */
    function start(event: PointerEvent) {
        const element = panel.value;
        const area = element?.parentElement;
        if (
            event.button !== 0 ||
            event.isPrimary === false ||
            !element ||
            !area ||
            !(event.currentTarget instanceof HTMLElement)
        )
            return;
        stop();
        event.preventDefault();
        event.stopPropagation();
        const box = element.getBoundingClientRect();
        const bounds = area.getBoundingClientRect();
        drag = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            origin: { x: box.left - bounds.left, y: box.top - bounds.top },
            header: event.currentTarget,
        };
        drag.header.setPointerCapture(event.pointerId);
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
    }

    onMounted(() => {
        const element = panel.value;
        const area = element?.parentElement;
        if (!element || !area) return;
        // 覆盖窗口、相机分区、时间轴和表单内容变化后的自动限位。
        observer = new ResizeObserver(updateLayout);
        observer.observe(area);
        observer.observe(element);
        updateLayout();
    });
    watch(
        visible,
        () => {
            stop();
            updateLayout();
        },
        { flush: 'post' },
    );
    onBeforeUnmount(() => {
        stop();
        observer?.disconnect();
    });

    return { style, start };
}
