import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import Editor from '../../../src/common/Editor';
import { Box, Image2DRenderView, MainRenderView, SelectAction } from 'pc-render';
import { setStackMode } from '../../../src/common/stackFrames';

function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    const boxes = [new Box(), new Box(), new Box()];
    boxes.forEach((box, i) => {
        box.userData.trackId = 'track-' + i;
    });
    boxes[2].visible = false;
    editor.pc.addObject(boxes);
    return { editor, pc: editor.pc, boxes };
}
describe('selected object display isolation', () => {
    it('filters rendering without changing the list, stored visibility, selection or history', () => {
        const { editor, pc, boxes } = setup();
        pc.selectObject(boxes[0]);
        expect(pc.getDisplayedAnnotate3D()).toEqual(boxes.slice(0, 2));
        pc.onlySelected = true;
        expect(pc.getDisplayedAnnotate3D()).toEqual([boxes[0]]);
        expect(Image2DRenderView.prototype.get3DObject.call({ pointCloud: pc })).toEqual([
            boxes[0],
        ]);
        pc.selectObject(boxes[1]);
        expect(pc.getDisplayedAnnotate3D()).toEqual([boxes[1]]);
        pc.onlySelected = false;
        expect(pc.getDisplayedAnnotate3D()).toEqual(boxes.slice(0, 2));
        expect(pc.getAnnotate3D()).toEqual(boxes);
        expect(boxes.map((box) => box.visible)).toEqual([true, true, false]);
        expect(pc.selection).toEqual([boxes[1]]);
        expect(editor.cmdManager.cmds).toHaveLength(0);
    });
    it('restores visible objects for deselection and a missing-frame selection', () => {
        const { pc, boxes } = setup();
        pc.onlySelected = true;
        for (const selection of [undefined, new Box()]) {
            pc.selectObject(selection);
            expect(pc.getIsolatedObject()).toBeUndefined();
            expect(pc.getDisplayedAnnotate3D()).toEqual(boxes.slice(0, 2));
        }
    });
    it('rejects hidden objects at main/camera rendering and main hit-testing entry points', () => {
        const { pc, boxes } = setup();
        pc.onlySelected = true;
        pc.selectObject(boxes[0]);
        const renderer = { render: vi.fn() };
        for (const box of [boxes[1], boxes[2]]) {
            MainRenderView.prototype.renderBox.call({ pointCloud: pc, renderer }, box);
            Image2DRenderView.prototype.renderBoxData.call(
                { pointCloud: pc, proxy: { renderer } },
                box
            );
        }
        expect(renderer.render).not.toHaveBeenCalled();
        const raycaster = { setFromCamera: vi.fn(), intersectObjects: vi.fn(() => []) };
        SelectAction.prototype.checkMainView.call(
            { renderView: { pointCloud: pc, camera: {} }, raycaster, getProjectPos: vi.fn() },
            {} as MouseEvent
        );
        expect(raycaster.intersectObjects).toHaveBeenCalledWith([boxes[0]]);
    });
    it('isolates same-track ghosts/trajectories and updates on list selection without changing data', async () => {
        const { editor, pc } = setup();
        editor.setFrames([{ id: 'a' }, { id: 'b' }] as any);
        editor.state.frameIndex = 0;
        pc.annotate3D.clear();
        const tracks = ['car', 'other'].map((trackId) =>
            editor.state.frames.map((frame, i) => {
                const box = editor.createAnnotate3D(
                    new THREE.Vector3(i, 0, 1),
                    new THREE.Vector3(4, 2, 2),
                    new THREE.Euler(),
                    { trackId }
                );
                editor.dataManager.addAnnotates(box, frame, false);
                return box;
            })
        );
        pc.addObject([tracks[0][0], tracks[1][0]]);
        pc.onlySelected = true;
        pc.selectObject(tracks[0][0]);
        expect((await setStackMode(editor, true)).trajectories).toBe(1);
        let group = pc.scene.getObjectByName('__demo_stack_traj__')!;
        expect(group.children.every((child) => child.userData.trackId === 'car')).toBe(true);
        pc.selectObject(tracks[1][0]);
        group = pc.scene.getObjectByName('__demo_stack_traj__')!;
        expect(group.children.every((child) => child.userData.trackId === 'other')).toBe(true);
        pc.selectObject();
        expect((await setStackMode(editor, true)).trajectories).toBe(0);
        expect(editor.dataManager.getFrameObject('a')).toHaveLength(2);
    });
});
