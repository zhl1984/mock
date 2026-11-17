import * as THREE from 'three';
import { watch } from 'vue';
import { OPType, StatusType, type Editor } from 'pc-editor';
import { Box, Event, type MainRenderView } from 'pc-render';
import {
    CUBOID_CORNERS,
    faceAtLocalPoint,
    resizeCuboidFace,
    resizeCuboidCorner,
    snapshotCuboid,
    type ResizeSnapshot,
    type ResizeTarget,
} from './cuboidResizeGeometry';

type Session = {
    object: Box;
    frame: unknown;
    pointerId: number;
    start: ResizeSnapshot;
    target: ResizeTarget;
    screenStart: THREE.Vector2;
    direction: THREE.Vector2;
    worldPerPixel: number;
    orbitEnabled?: boolean;
};
const SVG_NS = 'http://www.w3.org/2000/svg';

/** 选择工具的主画布尺寸编辑；预览直接渲染，结束才提交一次原有几何命令。 */
export function bindCuboidResize(editor: Editor, view: MainRenderView): () => void {
    const container = view.container;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('pc-cuboid-resize');
    svg.setAttribute('aria-hidden', 'true');
    Object.assign(svg.style, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: '3',
        overflow: 'hidden',
    });
    const handles = CUBOID_CORNERS.map((_, index) => {
        const rect = document.createElementNS(SVG_NS, 'rect');
        // SVG描边居中，7px主体加1px描边的外尺寸与2D的8px控制点一致。
        rect.setAttribute('width', '7');
        rect.setAttribute('height', '7');
        rect.setAttribute('fill', '#fff');
        rect.setAttribute('stroke-width', '1');
        rect.dataset.corner = String(index);
        svg.append(rect);
        return rect;
    });
    container.append(svg);
    const raycaster = new THREE.Raycaster();
    let session: Session | undefined;
    let swallowClick = false;
    let clickTimer: ReturnType<typeof setTimeout> | undefined;

    /** 编辑权限与工具状态统一判断，忙碌、切模式及切帧不能继续修改旧对象。 */
    function selectedBox(): Box | undefined {
        const { state, pc } = editor;
        if (
            !state.config.activeSelect ||
            state.config.showSingleImgView ||
            state.modeConfig.op !== OPType.EXECUTE ||
            ![StatusType.Default, ...(session ? [StatusType.Pick] : [])].includes(state.status) ||
            state.frames[state.frameIndex]?.loadState !== 'complete' ||
            editor.bsState.saving ||
            editor.bsState.submitting ||
            !view.isEnable()
        )
            return;
        const box = pc.selection.length === 1 ? pc.selection[0] : undefined;
        return box instanceof Box &&
            box.visible &&
            box.editConfig.resize &&
            box.geometryKind === 'cuboid'
            ? box
            : undefined;
    }

    /** 世界点投影到主画布本地坐标，控制点跟随真实旋转、透视和缩放。 */
    function project(point: THREE.Vector3): THREE.Vector3 {
        const position = point.clone().project(view.camera);
        return position.set(
            ((position.x + 1) * container.clientWidth) / 2,
            ((1 - position.y) * container.clientHeight) / 2,
            position.z,
        );
    }

    /** 绘制八个角控制点；所有编辑覆盖层均不进入保存、拾取和点云数据。 */
    function updateHandles(): void {
        const box = selectedBox();
        svg.style.display = box ? 'block' : 'none';
        if (!box) return;
        box.updateMatrixWorld(true);
        CUBOID_CORNERS.forEach((corner, index) => {
            const pixel = project(corner.clone().multiplyScalar(0.5).applyMatrix4(box.matrixWorld));
            handles[index].setAttribute('x', String(pixel.x - 3.5));
            handles[index].setAttribute('y', String(pixel.y - 3.5));
            handles[index].setAttribute('stroke', `#${box.color.getHexString()}`);
            handles[index].style.display = Math.abs(pixel.z) <= 1 ? '' : 'none';
        });
    }

    /** 使用client坐标，避免SVG或子元素作为事件目标时offset坐标产生漂移。 */
    function cursor(event: PointerEvent): THREE.Vector2 {
        const rect = container.getBoundingClientRect();
        return new THREE.Vector2(event.clientX - rect.left, event.clientY - rect.top);
    }

    /** 先命中屏幕角点，再对选中框执行局部射线检测以确定正面。 */
    function pickTarget(point: THREE.Vector2, box: Box): ResizeTarget | undefined {
        box.updateMatrixWorld(true);
        let match: THREE.Vector3 | undefined;
        let best = 10 * 10;
        for (const corner of CUBOID_CORNERS) {
            const pixel = project(corner.clone().multiplyScalar(0.5).applyMatrix4(box.matrixWorld));
            if (Math.abs(pixel.z) > 1) continue;
            const distance = point.distanceToSquared(new THREE.Vector2(pixel.x, pixel.y));
            if (distance < best) {
                best = distance;
                match = corner;
            }
        }
        if (match) return { kind: 'corner', corner: match.clone() };
        raycaster.setFromCamera(
            new THREE.Vector2(
                (point.x / container.clientWidth) * 2 - 1,
                1 - (point.y / container.clientHeight) * 2,
            ),
            view.camera,
        );
        const ray = raycaster.ray.clone().applyMatrix4(box.matrixWorld.clone().invert());
        const hit = ray.intersectBox(
            new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)),
            new THREE.Vector3(),
        );
        return hit ? faceAtLocalPoint(hit) : undefined;
    }

    /** 捕获拖拽输入，防止轨道相机和框缩放同时响应同一手势。 */
    function consume(event: PointerEvent | MouseEvent): void {
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    /** 面沿自身法向、角沿对角线映射鼠标位移；近视轴方向使用垂直拖动。 */
    function begin(event: PointerEvent): void {
        const box = selectedBox();
        if (event.button !== 0 || !box || session) return;
        const point = cursor(event);
        const target = pickTarget(point, box);
        if (!target) return;
        consume(event);
        const start = snapshotCuboid(box);
        const local =
            target.kind === 'face'
                ? new THREE.Vector3()
                : start.scale.clone().multiply(target.corner);
        if (target.kind === 'face') local[target.axis] = 1;
        const world = local.applyQuaternion(start.quaternion);
        const center = project(start.position);
        const end = project(start.position.clone().add(world));
        const orbit = view.getAction('orbit-control') as
            | { control?: { enabled: boolean } }
            | undefined;
        session = {
            object: box,
            frame: editor.getCurrentFrame(),
            pointerId: event.pointerId,
            start,
            target,
            screenStart: point,
            direction: new THREE.Vector2(end.x - center.x, end.y - center.y),
            worldPerPixel:
                (2 *
                    view.camera.position.distanceTo(start.position) *
                    Math.tan((view.camera.fov * Math.PI) / 360)) /
                container.clientHeight,
            orbitEnabled: orbit?.control?.enabled,
        };
        if (orbit?.control) orbit.control.enabled = false;
        editor.state.status = StatusType.Pick;
        swallowClick = true;
        container.style.cursor = 'grabbing';
    }

    /** 预览仅变更几何，数据层的脏标记和关键帧提升留到最终命令。 */
    function move(event: PointerEvent): void {
        if (!session) return;
        if (event.pointerId !== session.pointerId) return;
        if (!validSession()) return finish(false);
        consume(event);
        const { start, target, direction, worldPerPixel } = session;
        const delta = cursor(event).sub(session.screenStart);
        const distance = direction.lengthSq();
        let transform;
        if (target.kind === 'face') {
            const amount =
                distance >= 36
                    ? delta.dot(direction) / distance
                    : -delta.y * worldPerPixel * target.sign;
            transform = resizeCuboidFace(start, target.axis, target.sign, amount);
        } else {
            const ratio =
                distance >= 36
                    ? 1 + delta.dot(direction) / distance
                    : 1 - (delta.y * worldPerPixel) / start.scale.length();
            transform = resizeCuboidCorner(start, target.corner, ratio);
        }
        editor.pc.updateObjectTransform(session.object, transform);
    }

    /** 悬停面与角给出可拖动光标，离开对象不抢占原有轨道浏览。 */
    function hover(event: PointerEvent): void {
        if (session) return;
        const box = selectedBox();
        const target = box ? pickTarget(cursor(event), box) : undefined;
        container.style.cursor = target?.kind === 'corner' ? 'nwse-resize' : target ? 'grab' : '';
    }
    /** 离开画布只清理悬停光标，拖动可继续在窗口范围内完成。 */
    function leave(): void {
        if (!session) container.style.cursor = '';
    }

    /** 中断条件逐次检查，选中引用相同但帧或模式已变化也必须取消。 */
    function validSession(): boolean {
        return (
            !!session &&
            selectedBox() === session.object &&
            editor.getCurrentFrame() === session.frame
        );
    }

    /** 先恢复起点再提交一次命令，让撤销捕获正确的原尺寸且不合并相邻拖动。 */
    function finish(commit: boolean): void {
        if (!session) return;
        const current = session;
        const end = {
            position: current.object.position.clone(),
            scale: current.object.scale.clone(),
        };
        session = undefined;
        const orbit = view.getAction('orbit-control') as
            | { control?: { enabled: boolean } }
            | undefined;
        if (orbit?.control && current.orbitEnabled !== undefined)
            orbit.control.enabled = current.orbitEnabled;
        editor.pc.updateObjectTransform(current.object, {
            position: current.start.position,
            scale: current.start.scale,
        });
        if (editor.state.status === StatusType.Pick) editor.state.status = StatusType.Default;
        if (
            commit &&
            (!end.position.equals(current.start.position) || !end.scale.equals(current.start.scale))
        ) {
            editor.cmdManager.withGroup(() =>
                editor.cmdManager.execute('update-transform', {
                    object: current.object,
                    transform: end,
                }),
            );
        }
        container.style.cursor = '';
        // 防止mouseup之后的click把刚编辑完的对象切换为其他重叠对象。
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
            swallowClick = false;
        }, 0);
        updateHandles();
    }

    /** 左键释放才提交；其他指针不能结束当前拖动。 */
    function end(event: PointerEvent): void {
        if (session && event.pointerId === session.pointerId) {
            consume(event);
            finish(validSession());
        }
    }
    /** Esc恢复未提交几何，继续交给工作台清理工具高亮。 */
    function keydown(event: KeyboardEvent): void {
        if (session && event.key === 'Escape') finish(false);
    }
    /** 失焦、指针取消或选中对象变化时只回滚。 */
    function cancel(): void {
        finish(false);
    }
    /** 拖拽过程中屏蔽兼容鼠标事件和完成后的click，其他区域仍可使用。 */
    function mouse(event: MouseEvent): void {
        if (session || (swallowClick && event.type === 'click')) consume(event);
    }
    /** 工具、模式、帧或加载状态改变立即取消，独立画布缩放不会改动标注。 */
    const stopWatch = watch(
        () => [
            editor.state.frameIndex,
            editor.state.frames,
            editor.state.status,
            editor.state.modeConfig.op,
            editor.state.config.activeSelect,
            editor.state.config.showSingleImgView,
            editor.bsState.saving,
            editor.bsState.submitting,
            editor.state.frames[editor.state.frameIndex]?.loadState,
        ],
        () => {
            if (session && !validSession()) cancel();
            updateHandles();
        },
        { flush: 'sync' },
    );
    container.addEventListener('pointerdown', begin, true);
    container.addEventListener('pointermove', hover);
    container.addEventListener('pointerleave', leave);
    container.addEventListener('mousedown', mouse, true);
    container.addEventListener('click', mouse, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    document.addEventListener('keydown', keydown, true);
    editor.pc.addEventListener(Event.SELECT, cancel);
    view.addEventListener(Event.RENDER_AFTER, updateHandles);
    updateHandles();

    /** 页面卸载回滚预览并移除所有DOM覆盖与监听。 */
    return () => {
        cancel();
        stopWatch();
        clearTimeout(clickTimer);
        svg.remove();
        container.removeEventListener('pointerdown', begin, true);
        container.removeEventListener('pointermove', hover);
        container.removeEventListener('pointerleave', leave);
        container.removeEventListener('mousedown', mouse, true);
        container.removeEventListener('click', mouse, true);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', end, true);
        window.removeEventListener('pointercancel', cancel);
        window.removeEventListener('blur', cancel);
        document.removeEventListener('keydown', keydown, true);
        editor.pc.removeEventListener(Event.SELECT, cancel);
        view.removeEventListener(Event.RENDER_AFTER, updateHandles);
    };
}
