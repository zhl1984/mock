import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Box, ResizeTransAction, SideRenderView, type axisType } from 'pc-render';
import { StatusType, type IFrame } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import modes from '../../../src/config/mode';
import { bindSideViewRotation } from '../../../src/common/sideViewRotation';

const cleanups: Array<() => void> = [];

/** 使用真实对象、命令和旋转动作；仅以DOM容器替代WebGL渲染器。 */
function setup(axis: axisType = 'z') {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    editor.state.modeConfig = modes.execute;
    editor.state.isSeriesFrame = true;
    editor.setFrames(
        [0, 1].map(
            (index) =>
                ({
                    id: `frame-${index}`,
                    datasetId: 'test',
                    pointsUrl: '',
                    classifications: [],
                    loadState: 'complete',
                    needSave: false,
                }) as IFrame,
        ),
    );
    editor.state.frameIndex = 0;
    const box = editor.createAnnotate3D(
        new THREE.Vector3(4, 5, 2),
        new THREE.Vector3(4, 2, 1.5),
        new THREE.Euler(0.15, -0.2, 0.6),
        { trackId: 'car', trackName: '小轿车1' },
    );
    editor.dataManager.addAnnotates(box);
    editor.selectObject(box);
    editor.state.frames[0].needSave = false;
    const region = document.createElement('div');
    const container = document.createElement('div');
    region.append(container);
    document.body.append(region);
    vi.spyOn(region, 'getClientRects').mockReturnValue([
        new DOMRect(0, 0, 200, 250),
    ] as unknown as DOMRectList);
    const camera = new THREE.OrthographicCamera();
    const direction = new THREE.Vector3();
    direction[axis.replace('-', '') as 'x' | 'y' | 'z'] = axis.startsWith('-') ? -1 : 1;
    direction.applyQuaternion(box.quaternion);
    camera.position.copy(box.position).add(direction);
    camera.up
        .copy(
            new THREE.Vector3(
                ...((axis === 'z' ? [1, 0, 0] : [0, 0, 1]) as [number, number, number]),
            ),
        )
        .applyQuaternion(box.quaternion);
    camera.lookAt(box.position);
    camera.updateMatrixWorld();
    const localCamera = box.quaternion.clone().invert().multiply(camera.quaternion);
    const view: SideRenderView = Object.assign(Object.create(SideRenderView.prototype), {
        axis,
        container,
        pointCloud: editor.pc,
        object: box,
        camera,
        enabled: true,
        needFit: true,
        enableFit: true,
        actionMap: {},
        updateProjectRect: vi.fn(),
        fitObject: vi.fn(() => {
            // 模拟真实三视图的相机随框体适配，验证屏幕中的相对方向。
            camera.quaternion.copy(box.quaternion).multiply(localCamera);
            camera.position
                .copy(box.position)
                .add(new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion));
            camera.updateMatrixWorld();
        }),
        render: vi.fn(),
    });
    const action = new ResizeTransAction(view);
    view.actionMap['resize-translate'] = action;
    // 和真实视图注册时的hack相同，经命令更新以验证保存与撤销。
    action.updateChange = (data) => {
        if (data) editor.cmdManager.execute('update-transform', { object: box, transform: data });
    };
    const cleanup = bindSideViewRotation(editor, view);
    cleanups.push(cleanup);
    region.dispatchEvent(new MouseEvent('mouseenter'));
    return { editor, box, region, view, action, camera, cleanup };
}

/** 按真实DOM事件触发捕获监听，检查是否阻断旧Q/E平移。 */
function key(
    type: 'keydown' | 'keyup',
    value: string,
    options: KeyboardEventInit = {},
    target: EventTarget = document,
): KeyboardEvent {
    const event = new KeyboardEvent(type, {
        key: value,
        bubbles: true,
        cancelable: true,
        ...options,
    });
    target.dispatchEvent(event);
    return event;
}

beforeEach(() => {
    vi.useFakeTimers();
});
afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    document.body.replaceChildren();
    vi.useRealTimers();
});

describe('三视图Q/E旋转与WASD微调', () => {
    it.each(['z', '-y', '-x'] as axisType[])('%s视图WASD按屏幕方向微调，不改变大小朝向', (axis) => {
        const { editor, box, camera } = setup(axis);
        const initial = box.position.clone();
        const rotation = box.quaternion.clone();
        const scale = box.scale.clone();
        for (const [name, x, y] of [
            ['w', 0, 1],
            ['s', 0, -1],
            ['a', -1, 0],
            ['d', 1, 0],
        ] as const) {
            const before = box.position.clone();
            const expected = new THREE.Vector3(x, y, 0)
                .applyQuaternion(camera.quaternion)
                .multiplyScalar(0.02);
            const legacy = vi.fn();
            document.addEventListener('keydown', legacy);
            key('keydown', name);
            key('keyup', name);
            expect(box.position.clone().sub(before).distanceTo(expected)).toBeLessThan(1e-8);
            expect(legacy).not.toHaveBeenCalled();
            document.removeEventListener('keydown', legacy);
        }
        expect(box.position.distanceTo(initial)).toBeLessThan(1e-8);
        expect(box.quaternion.angleTo(rotation)).toBeCloseTo(0, 6);
        expect(box.scale.equals(scale)).toBe(true);
        expect(editor.state.frames[0].needSave).toBe(true);
    });

    it('W长按连续微调、松键停止，支持撤销恢复，移出不再移动', () => {
        const { editor, box, region, camera } = setup();
        const initial = box.position.clone();
        key('keydown', 'w');
        vi.advanceTimersByTime(160);
        key('keyup', 'w');
        const final = box.position.clone();
        const expected = new THREE.Vector3(0, 0.1, 0).applyQuaternion(camera.quaternion);
        expect(final.clone().sub(initial).distanceTo(expected)).toBeLessThan(1e-8);
        vi.advanceTimersByTime(200);
        expect(box.position.equals(final)).toBe(true);
        expect(editor.cmdManager.cmds).toHaveLength(1);
        editor.cmdManager.undo();
        expect(box.position.equals(initial)).toBe(true);
        editor.cmdManager.redo();
        expect(box.position.equals(final)).toBe(true);
        key('keydown', 'd');
        region.dispatchEvent(new MouseEvent('mouseleave'));
        const left = box.position.clone();
        vi.advanceTimersByTime(200);
        expect(box.position.equals(left)).toBe(true);
    });

    it.each(['readonly', 'loading', 'modal', 'saving', 'submitting', 'no selection'])(
        '%s时WASD不修改对象',
        (reason) => {
            const { editor, box } = setup();
            if (reason === 'readonly') editor.state.modeConfig = modes.qc;
            if (reason === 'loading') editor.state.status = StatusType.Loading;
            if (reason === 'modal') editor.state.status = StatusType.Modal;
            if (reason === 'saving') editor.bsState.saving = true;
            if (reason === 'submitting') editor.bsState.submitting = true;
            if (reason === 'no selection') editor.selectObject();
            const initial = box.position.clone();
            key('keydown', 'w');
            vi.advanceTimersByTime(120);
            key('keyup', 'w');
            expect(box.position.equals(initial)).toBe(true);
        },
    );

    it('WASD输入及组合键保护，切对象停止连续微调', () => {
        const { editor, box } = setup();
        const initial = box.position.clone();
        const input = document.createElement('input');
        document.body.append(input);
        input.focus();
        expect(key('keydown', 'w', {}, input).defaultPrevented).toBe(false);
        input.blur();
        key('keydown', 'd', { ctrlKey: true });
        expect(box.position.equals(initial)).toBe(true);
        key('keydown', 'a');
        editor.selectObject();
        const stopped = box.position.clone();
        vi.advanceTimersByTime(160);
        expect(box.position.equals(stopped)).toBe(true);
    });
    it.each(['z', '-y', '-x'] as axisType[])(
        '%s视图保持框固定，Q使点云顺时针、E逆时针且不改变尺寸位置',
        (axis) => {
            const { box, camera, action } = setup(axis);
            const initial = box.quaternion.clone();
            const position = box.position.clone();
            const scale = box.scale.clone();
            const screenAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
            const relative = camera.quaternion.clone().invert().multiply(box.quaternion);
            const point = new THREE.Vector3(1, 0, 0)
                .applyQuaternion(camera.quaternion)
                .add(box.position);
            key('keydown', 'q');
            const expected = new THREE.Quaternion()
                .setFromAxisAngle(screenAxis, Math.PI / 180)
                .multiply(initial);
            expect(box.quaternion.angleTo(expected)).toBeCloseTo(0, 6);
            expect(
                camera.quaternion.clone().invert().multiply(box.quaternion).angleTo(relative),
            ).toBeCloseTo(0, 6);
            const screenPoint = point
                .sub(camera.position)
                .applyQuaternion(camera.quaternion.clone().invert());
            expect(Math.atan2(screenPoint.y, screenPoint.x)).toBeCloseTo(-Math.PI / 180, 6);
            expect(action.rectTool.rotation).toBe(0);
            key('keyup', 'q');
            key('keydown', 'e');
            expect(box.quaternion.angleTo(initial)).toBeCloseTo(0, 6);
            expect(box.position.equals(position)).toBe(true);
            expect(box.scale.equals(scale)).toBe(true);
        },
    );

    it('长按连续旋转并合并为一次撤销，松键立即停止', () => {
        const { editor, box, action } = setup();
        const initial = box.quaternion.clone();
        key('keydown', 'q');
        vi.advanceTimersByTime(400);
        key('keydown', 'q', { repeat: true });
        expect(action.rotation).toBeCloseTo((11 * Math.PI) / 180);
        key('keyup', 'q');
        const rotated = box.quaternion.clone();
        vi.advanceTimersByTime(400);
        expect(box.quaternion.equals(rotated)).toBe(true);
        expect(editor.state.frames[0].needSave).toBe(true);
        expect(editor.cmdManager.cmds).toHaveLength(1);
        editor.cmdManager.undo();
        expect(box.quaternion.angleTo(initial)).toBeCloseTo(0, 6);
        editor.cmdManager.redo();
        expect(box.quaternion.angleTo(rotated)).toBeCloseTo(0, 6);
        expect(editor.pc.selection).toEqual([box]);
    });

    it.each(['z', '-y', '-x'] as axisType[])('%s手动旋转保持相机固定、框本身转动', (axis) => {
        const { action, view, box, camera } = setup(axis);
        const cameraStart = camera.quaternion.clone();
        const boxStart = box.quaternion.clone();
        action.beginRotation();
        action.rotateByAngle(Math.PI / 8);
        expect(camera.quaternion.angleTo(cameraStart)).toBeCloseTo(0, 6);
        expect(box.quaternion.angleTo(boxStart)).toBeCloseTo(Math.PI / 8, 6);
        expect(view.fitObject).not.toHaveBeenCalled();
        expect(view.needFit).toBe(false);
        action.endRotation();
        expect(view.fitObject).toHaveBeenCalledOnce();
    });

    it('只处理悬停视图，阻止旧平移，移出后停止且不自动续转', () => {
        const first = setup('z');
        first.region.dispatchEvent(new MouseEvent('mouseleave'));
        const second = setup('-y');
        const firstRotation = first.box.quaternion.clone();
        const legacy = vi.fn();
        document.addEventListener('keydown', legacy);
        key('keydown', 'q');
        vi.advanceTimersByTime(120);
        expect(first.box.quaternion.equals(firstRotation)).toBe(true);
        expect(legacy).not.toHaveBeenCalled();
        second.region.dispatchEvent(new MouseEvent('mouseleave'));
        const final = second.box.quaternion.clone();
        vi.advanceTimersByTime(120);
        expect(second.box.quaternion.equals(final)).toBe(true);
        second.region.dispatchEvent(new MouseEvent('mouseenter'));
        key('keydown', 'q', { repeat: true });
        expect(second.box.quaternion.equals(final)).toBe(true);
        key('keyup', 'q');
        second.region.dispatchEvent(new MouseEvent('mouseleave'));
        key('keydown', 'q');
        expect(legacy).toHaveBeenCalledOnce();
        document.removeEventListener('keydown', legacy);
    });

    it.each(['readonly', 'loading', 'modal', 'hidden', 'no selection'])(
        '%s状态不允许旋转',
        (reason) => {
            const { editor, box } = setup();
            if (reason === 'readonly') editor.state.modeConfig = modes.qc;
            if (reason === 'loading') editor.state.status = StatusType.Loading;
            if (reason === 'modal') editor.state.status = StatusType.Modal;
            if (reason === 'hidden') box.visible = false;
            if (reason === 'no selection') editor.selectObject();
            const initial = box.quaternion.clone();
            key('keydown', 'q');
            vi.advanceTimersByTime(200);
            expect(box.quaternion.equals(initial)).toBe(true);
            expect(editor.cmdManager.cmds).toHaveLength(0);
        },
    );

    it('输入框保留原生Q/E输入，组合快捷键不触发旋转', () => {
        const { box } = setup();
        const input = document.createElement('input');
        document.body.append(input);
        input.focus();
        const initial = box.quaternion.clone();
        expect(key('keydown', 'q', {}, input).defaultPrevented).toBe(false);
        input.blur();
        key('keydown', 'q', { ctrlKey: true });
        expect(box.quaternion.equals(initial)).toBe(true);
    });

    it.each(['frame', 'mode', 'selection', 'blur', 'dispose'])(
        '%s变化会结束长按并清理计时器',
        (reason) => {
            const { editor, box, cleanup } = setup();
            const intervals = vi.spyOn(globalThis, 'setInterval');
            const clearInterval = vi.spyOn(globalThis, 'clearInterval');
            key('keydown', 'e');
            const rotationTimer = intervals.mock.results[0].value;
            vi.advanceTimersByTime(80);
            const final = box.quaternion.clone();
            if (reason === 'frame') editor.state.frameIndex = 1;
            if (reason === 'mode') editor.state.modeConfig = modes.qc;
            if (reason === 'selection') editor.selectObject();
            if (reason === 'blur') window.dispatchEvent(new Event('blur'));
            if (reason === 'dispose') cleanup();
            vi.advanceTimersByTime(200);
            expect(box.quaternion.equals(final)).toBe(true);
            // 编辑器还有自己的异步任务，只核对本次旋转计时器已释放。
            expect(clearInterval).toHaveBeenCalledWith(rotationTimer);
        },
    );
});
