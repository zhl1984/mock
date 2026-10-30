import * as THREE from 'three';
import { Box } from 'pc-render';
import Editor from './Editor';

const STACK_GROUP_NAME = '__demo_stack_points__';
const TRAJ_GROUP_NAME = '__demo_stack_traj__';
// Invalidate pending neighbor loads when another frame or toggle refreshes the overlay.
const stackRevisions = new WeakMap<Editor, number>();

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

function makeStackPoints(positions: number[], color = 0x6aa8ff, opacity = 0.35) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
        color,
        size: 0.12,
        transparent: true,
        opacity,
        depthWrite: false,
        sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    points.name = STACK_GROUP_NAME;
    points.userData.demoStack = true;
    return points;
}

function toPositionArray(position: any): number[] | null {
    if (!position) return null;
    if (Array.isArray(position)) return position as number[];
    if (ArrayBuffer.isView(position)) return Array.from(position as unknown as ArrayLike<number>);
    if (position.array) return Array.from(position.array as ArrayLike<number>);
    return null;
}

/**
 * Connect actual 3D box centers without projecting trajectories onto the ground.
 * Neighbor wireframes retain label colors and vary only in opacity.
 */
function applyTrackTrajectories(editor: Editor) {
    clearTrajectories(editor);

    const frames = editor.state.frames;
    const frameIndex = editor.state.frameIndex;
    const neighbor = Math.max(1, Number((editor.state.config as any).stackNeighbor) || 3);

    type Sample = { index: number; pos: THREE.Vector3; box: Box; color: THREE.Color };
    const byTrack: Record<string, Sample[]> = {};

    frames.forEach((frame, index) => {
        const objs = editor.dataManager.getFrameObject(frame.id) || [];
        objs.forEach((obj) => {
            // Only 3D boxes have a spatial center and a neighbor wireframe.
            if (!(obj instanceof Box)) return;
            const trackId = obj.userData?.trackId;
            if (!trackId || !obj.position) return;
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
                }),
            );
            line.userData.demoStackTraj = true;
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
                    }),
                );
                dot.position.copy(s.pos);
                dot.userData.demoStackTraj = true;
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

/**
 * Optional light point-cloud stacking (secondary to trajectories).
 */
async function applyNeighborPointClouds(editor: Editor, revision: number) {
    clearStackPoints(editor);

    const neighbor = Math.max(1, Number((editor.state.config as any).stackNeighbor) || 3);
    // Keep PC overlay light — only ±1 for performance when trajectories are primary
    const pcNeighbor = Math.min(neighbor, 1);
    const { frameIndex, frames } = editor.state;
    const indices: number[] = [];
    for (let d = 1; d <= pcNeighbor; d++) {
        if (frameIndex - d >= 0) indices.push(frameIndex - d);
        if (frameIndex + d < frames.length) indices.push(frameIndex + d);
    }

    let added = 0;
    for (const idx of indices) {
        const frame = frames[idx];
        let resource = editor.dataResource.dataMap[frame.id];
        try {
            if (!resource) {
                resource = await editor.dataResource.loadDataConfig(frame);
                editor.dataResource.setResource(frame, resource);
            }
            if (!resource.pointsData?.position) {
                const pointsData = await editor.dataResource.loadPoints(resource.pointsUrl);
                resource.pointsData = pointsData;
                editor.dataResource.setResource(frame, resource);
            }
        } catch (e) {
            console.warn('stack frame load failed', frame.id, e);
            continue;
        }

        // A stale asynchronous load must not restore points after a newer refresh or close.
        if (stackRevisions.get(editor) !== revision) return added;
        const position = toPositionArray(resource.pointsData?.position);
        if (!position || !position.length) continue;

        const totalPoints = Math.floor(position.length / 3);
        const step = Math.max(1, Math.floor(totalPoints / 6000));
        const sampled: number[] = [];
        for (let i = 0; i < position.length; i += 3 * step) {
            sampled.push(position[i], position[i + 1], position[i + 2]);
        }
        const isPrev = idx < frameIndex;
        const dist = Math.abs(idx - frameIndex);
        const opacity = Math.max(0.12, 0.28 - dist * 0.06);
        editor.pc.groupPoints.add(
            makeStackPoints(sampled, isPrev ? 0x4d8dff : 0xff9a3c, opacity),
        );
        added += 1;
    }
    return added;
}

/**
 * Stack mode: show track trajectories (primary) + light neighbor point clouds.
 */
export async function applyStackFrames(editor: Editor) {
    const revision = (stackRevisions.get(editor) || 0) + 1;
    stackRevisions.set(editor, revision);
    clearStackPoints(editor);
    clearTrajectories(editor);

    const cfg = editor.state.config as any;
    if (!cfg.stackMode) {
        editor.pc.render();
        return { trajectories: 0, pointStacks: 0 };
    }

    const trajectories = applyTrackTrajectories(editor);
    const pointStacks = await applyNeighborPointClouds(editor, revision);
    editor.pc.render();
    return { trajectories, pointStacks, added: pointStacks };
}

export function setStackMode(editor: Editor, on: boolean) {
    (editor.state.config as any).stackMode = on;
    return applyStackFrames(editor);
}
