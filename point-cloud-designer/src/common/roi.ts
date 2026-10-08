import * as THREE from 'three';
import type Editor from './Editor';
import { DEFAULT_ROI, loadRoiConfig, saveRoiConfig, type IRoiConfig } from './demoStore';

const ROI_GROUP_NAME = '__demo_roi_fence__';

export function getEditorRoi(editor: Editor): IRoiConfig {
    const cfg = (editor.state.config as any).roi as IRoiConfig | undefined;
    if (cfg) return cfg;
    const loaded = loadRoiConfig();
    (editor.state.config as any).roi = loaded;
    return loaded;
}

export function setEditorRoi(editor: Editor, roi: Partial<IRoiConfig>) {
    const next: IRoiConfig = {
        ...DEFAULT_ROI,
        ...getEditorRoi(editor),
        ...roi,
    };
    (editor.state.config as any).roi = next;
    saveRoiConfig(next);
    applyRoiVisualization(editor);
    return next;
}

function clearRoiGroup(editor: Editor) {
    const scene = editor.pc.scene;
    const existing = scene.getObjectByName(ROI_GROUP_NAME);
    if (existing) {
        scene.remove(existing);
        existing.traverse((obj) => {
            const mesh = obj as THREE.Mesh | THREE.LineSegments;
            if ((mesh as any).geometry) (mesh as any).geometry.dispose?.();
            const mat = (mesh as any).material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose?.());
            else mat?.dispose?.();
        });
    }
    if (editor.pc.trimBox) editor.pc.trimBox.visible = false;
}

/**
 * Draw annotation ROI as a ground-plane fence in ego/vehicle frame.
 * Convention: +X forward, +Y left, Z up.
 */
export function applyRoiVisualization(editor: Editor) {
    clearRoiGroup(editor);
    const roi = getEditorRoi(editor);
    const groundZ = Number(editor.state.config.pointGround) || 0;
    const height = 1.6;

    const xMin = -Math.max(0, roi.backward);
    const xMax = Math.max(0, roi.forward);
    const yMin = -Math.max(0, roi.right);
    const yMax = Math.max(0, roi.left);

    const corners = [
        new THREE.Vector3(xMin, yMin, groundZ),
        new THREE.Vector3(xMax, yMin, groundZ),
        new THREE.Vector3(xMax, yMax, groundZ),
        new THREE.Vector3(xMin, yMax, groundZ),
    ];

    const positions: number[] = [];
    // Ground rectangle
    for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    // Vertical posts + top ring (fence)
    corners.forEach((c) => {
        positions.push(c.x, c.y, c.z, c.x, c.y, c.z + height);
    });
    for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        positions.push(a.x, a.y, a.z + height, b.x, b.y, b.z + height);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({
        color: 0x3dd68c,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
    });
    const lines = new THREE.LineSegments(geometry, material);
    lines.name = ROI_GROUP_NAME;
    lines.userData.demoRoi = true;

    // Semi-transparent ground fill
    const fillGeom = new THREE.PlaneGeometry(xMax - xMin, yMax - yMin);
    fillGeom.rotateX(-Math.PI / 2);
    const fillMat = new THREE.MeshBasicMaterial({
        color: 0x3dd68c,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const fill = new THREE.Mesh(fillGeom, fillMat);
    fill.position.set((xMin + xMax) / 2, (yMin + yMax) / 2, groundZ + 0.02);
    fill.userData.demoRoi = true;

    const group = new THREE.Group();
    group.name = ROI_GROUP_NAME;
    group.userData.demoRoi = true;
    group.add(lines, fill);
    editor.pc.scene.add(group);

    // Also drive built-in trimBox for tools that look at it
    const box = new THREE.Box3(
        new THREE.Vector3(xMin, yMin, groundZ),
        new THREE.Vector3(xMax, yMax, groundZ + height),
    );
    editor.pc.trimBox.box.copy(box);
    editor.pc.trimBox.visible = false;

    editor.pc.render();
}
