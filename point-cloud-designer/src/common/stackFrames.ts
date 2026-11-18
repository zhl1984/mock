import * as THREE from 'three';
import { Box } from 'pc-render';
import type Editor from './Editor';

const STACK_GROUP_NAME = '__demo_stack_points__';
const TRAJ_GROUP_NAME = '__demo_stack_traj__';

function clearNamedGroup(parent: THREE.Object3D, name: string, flag = 'demoStack') {
    const remove: THREE.Object3D[] = [];
    parent.children.forEach((child) => {
        if ((child as any).userData?.[flag] || child.name === name) {
            remove.push(child);
        }
    });
    remove.forEach((obj) => {
        parent.remove(obj);
        obj.traverse((node) => {
            const geom = (node as any).geometry;
            if (geom) geom.dispose?.();
            const mat = (node as any).material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose?.());
            else mat?.dispose?.();
        });
    });
}

/** Remove legacy point overlays without touching the current frame's cloud. */
function clearStackPoints(editor: Editor) {
    const group = editor.pc.groupPoints;
    const remove: THREE.Object3D[] = [];
    group.children.forEach((child, index) => {
        if (index === 0) return;
        if ((child as any).userData?.demoStack || child.name === STACK_GROUP_NAME) {
            remove.push(child);
        }
    });
    remove.forEach((obj) => {
        group.remove(obj);
        const geom = (obj as THREE.Points).geometry;
        if (geom) geom.dispose();
        const mat = (obj as THREE.Points).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
    });
}

function clearTrajectories(editor: Editor) {
    clearNamedGroup(editor.pc.scene, TRAJ_GROUP_NAME, 'demoStackTraj');
}

/**
 * Connect only the selected current-frame track without projecting it onto the ground.
 * Neighbor wireframes retain label colors and vary only in opacity.
 */
function applyTrackTrajectories(editor: Editor) {
    clearTrajectories(editor);

    const frames = editor.state.frames;
    const frameIndex = editor.state.frameIndex;
    const neighbor = Math.max(1, Number((editor.state.config as any).stackNeighbor) || 3);

    type Sample = { index: number; pos: THREE.Vector3; box: Box; color: THREE.Color };
    const byTrack: Record<string, Sample[]> = {};
    // Stacking follows selection independently of the only-selected display preference.
    const selected = editor.pc.selection.find(
        (object) =>
            object instanceof Box && object.visible && editor.pc.getAnnotate3D().includes(object)
    );
    const selectedTrackId = selected?.userData.trackId;
    // A stale selection from another frame must never leave an old track visible.
    if (!selectedTrackId) return 0;

    frames.forEach((frame, index) => {
        const objs = editor.dataManager.getFrameObject(frame.id) || [];
        objs.forEach((obj) => {
            // Only 3D boxes have a spatial center and a neighbor wireframe.
            if (!(obj instanceof Box)) return;
            const trackId = obj.userData?.trackId;
            if (!trackId || !obj.position) return;
            if (trackId !== selectedTrackId) return;
            if (!byTrack[trackId]) byTrack[trackId] = [];
            // Resolve the same label palette as the main box, without selection highlights.
            const classConfig = editor.getClassType(obj.userData);
            byTrack[trackId].push({
                index,
                pos: obj.position.clone(),
                box: obj,
                color: classConfig ? new THREE.Color(classConfig.color) : obj.color.clone(),
            });
        });
    });

    const group = new THREE.Group();
    group.name = TRAJ_GROUP_NAME;
    group.userData.demoStackTraj = true;

    Object.keys(byTrack).forEach((trackId) => {
        const samples = byTrack[trackId].sort((a, b) => a.index - b.index);
        if (samples.length < 1) return;
        const color =
            samples.find((sample) => sample.index === frameIndex)?.color || samples[0].color;

        if (samples.length >= 2) {
            const pts: number[] = [];
            samples.forEach((s) => {
                pts.push(s.pos.x, s.pos.y, s.pos.z);
            });
            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
            const line = new THREE.Line(
                geom,
                new THREE.LineBasicMaterial({
                    color,
                    transparent: true,
                    opacity: 0.95,
                    depthWrite: false,
                    toneMapped: false,
                })
            );
            line.userData.demoStackTraj = true;
            line.userData.trackId = trackId;
            group.add(line);

            // Box positions are their geometric centers; preserve all three coordinates.
            samples.forEach((s) => {
                const dotGeom = new THREE.SphereGeometry(0.18, 8, 8);
                const dot = new THREE.Mesh(
                    dotGeom,
                    new THREE.MeshBasicMaterial({
                        color: s.color,
                        transparent: true,
                        opacity: s.index === frameIndex ? 1 : 0.55,
                        depthWrite: false,
                        toneMapped: false,
                    })
                );
                dot.position.copy(s.pos);
                dot.userData.demoStackTraj = true;
                dot.userData.trackId = trackId;
                group.add(dot);
            });
        }

        // Ghost wireframes for neighbor frames of this track
        samples.forEach((s) => {
            const dist = Math.abs(s.index - frameIndex);
            if (dist === 0 || dist > neighbor) return;
            const ghost = new Box(s.box.geometryKind);
            ghost.position.copy(s.box.position);
            ghost.rotation.copy(s.box.rotation);
            ghost.scale.copy(s.box.scale);
            ghost.material = new THREE.LineBasicMaterial({
                color: s.color,
                transparent: true,
                opacity: Math.max(0.15, 0.45 - dist * 0.08),
                depthWrite: false,
                toneMapped: false,
            });
            // Keep the box color consistent if another renderer uses its color property.
            ghost.color.copy(s.color);
            ghost.userData.demoStackTraj = true;
            ghost.userData.isGhost = true;
            ghost.userData.trackId = s.box.userData.trackId;
            ghost.userData.frameIndex = s.index;
            group.add(ghost);
        });
    });

    editor.pc.scene.add(group);
    return Object.keys(byTrack).length;
}

/** Show annotation ghosts and trajectories while keeping only the current frame point cloud. */
export async function applyStackFrames(editor: Editor) {
    clearStackPoints(editor);
    clearTrajectories(editor);

    const cfg = editor.state.config as { stackMode?: boolean };
    if (!cfg.stackMode) {
        editor.pc.render();
        return { trajectories: 0, pointStacks: 0 };
    }

    const trajectories = applyTrackTrajectories(editor);
    editor.pc.render();
    return { trajectories, pointStacks: 0, added: 0 };
}

/** Toggle only the annotation overlay; callers retain the existing asynchronous API. */
export function setStackMode(editor: Editor, on: boolean) {
    (editor.state.config as { stackMode?: boolean }).stackMode = on;
    return applyStackFrames(editor);
}
