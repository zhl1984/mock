import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { IFrame } from 'pc-editor';
import Editor from '../../../src/common/Editor';
import { applyStackFrames, setStackMode } from '../../../src/common/stackFrames';

/** Keep real annotation geometry and resource spies, without creating a WebGL renderer. */
function setup() {
    const editor = new Editor();
    vi.spyOn(editor.pc, 'render').mockImplementation(() => {});
    const loadConfig = vi.spyOn(editor.dataResource, 'loadDataConfig');
    const loadPoints = vi.spyOn(editor.dataResource, 'loadPoints');
    editor.setFrames(Array.from({ length: 3 }, (_, index) => ({ id: `frame-${index}` }) as IFrame));
    editor.state.frameIndex = 1;
    Object.assign(editor.state.config, { stackNeighbor: 1 });
    const cloud = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    editor.pc.groupPoints.add(cloud);
    return { editor, cloud, loadConfig, loadPoints };
}

describe('annotation-only frame stacking', () => {
    it('does not load or add neighboring clouds when there are no annotations', async () => {
        const { editor, cloud, loadConfig, loadPoints } = setup();
        await setStackMode(editor, true);
        expect(editor.pc.groupPoints.children).toEqual([cloud]);
        expect(loadConfig).not.toHaveBeenCalled();
        expect(loadPoints).not.toHaveBeenCalled();
        await setStackMode(editor, false);
        expect(editor.pc.groupPoints.children).toEqual([cloud]);
    });

    it('keeps neighbor ghosts, all center points, the full track and object selection', async () => {
        const { editor, cloud, loadConfig, loadPoints } = setup();
        const boxes = editor.state.frames.map((frame, index) => {
            const box = editor.createAnnotate3D(
                new THREE.Vector3(index * 3, 2, 1),
                new THREE.Vector3(4, 2, 2),
                new THREE.Euler(),
                { trackId: 'car', trackName: 'car' },
            );
            editor.dataManager.addAnnotates(box, frame, false);
            return box;
        });
        editor.selectObject(boxes[1]);
        const result = await setStackMode(editor, true);
        const overlay = editor.pc.scene.getObjectByName('__demo_stack_traj__')!;
        expect(result.pointStacks).toBe(0);
        expect(overlay.children.filter((child) => child.userData.isGhost)).toHaveLength(2);
        const centers = overlay.children.filter((child) => child instanceof THREE.Mesh);
        expect(centers.map((child) => child.position.toArray())).toEqual(
            boxes.map((box) => box.position.toArray()),
        );
        const line = overlay.children.find((child) => child instanceof THREE.Line) as THREE.Line;
        expect(line.geometry.getAttribute('position').count).toBe(3);
        expect(editor.pc.selection).toEqual([boxes[1]]);
        expect(editor.pc.groupPoints.children).toEqual([cloud]);
        expect(loadConfig).not.toHaveBeenCalled();
        expect(loadPoints).not.toHaveBeenCalled();

        // Refresh on a different frame and repeated toggles must never accumulate overlays.
        editor.state.frameIndex = 2;
        await applyStackFrames(editor);
        expect(
            editor.pc.scene.children.filter((child) => child.name === overlay.name),
        ).toHaveLength(1);
        await setStackMode(editor, false);
        expect(editor.pc.scene.getObjectByName(overlay.name)).toBeUndefined();
        expect(editor.pc.groupPoints.children).toEqual([cloud]);
    });

    it('cleans legacy point overlays and disposes their resources', async () => {
        const { editor, cloud } = setup();
        const legacy = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
        legacy.name = '__demo_stack_points__';
        legacy.userData.demoStack = true;
        const disposeGeometry = vi.spyOn(legacy.geometry, 'dispose');
        const disposeMaterial = vi.spyOn(legacy.material, 'dispose');
        editor.pc.groupPoints.add(legacy);
        await setStackMode(editor, true);
        expect(editor.pc.groupPoints.children).toEqual([cloud]);
        expect(disposeGeometry).toHaveBeenCalledOnce();
        expect(disposeMaterial).toHaveBeenCalledOnce();
    });
});
