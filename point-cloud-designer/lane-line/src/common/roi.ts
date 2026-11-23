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

/** Resolve vehicle heading from the front camera's optical axis, projected onto XY. */
function getVehicleHeading(editor: Editor): number {
    // The fusion sample's cam_0 is the forward-facing camera; other views may face sideways.
    const front = editor.state.imgViews.find((view) =>
        /^(cam_0|front|camera_front)$/i.test(view.name),
    );
    if (!front || front.cameraExternal.length !== 16) return 0;
    const external = new THREE.Matrix4().fromArray(front.cameraExternal).transpose();
    // Invalid calibration must not turn a previously valid fence into NaN geometry.
    if (!external.elements.every(Number.isFinite) || Math.abs(external.determinant()) < 1e-8)
        return 0;
    const forward = new THREE.Vector3(0, 0, 1).transformDirection(external.invert());
    if (Math.hypot(forward.x, forward.y) < 1e-6) return 0;
    return Math.atan2(forward.y, forward.x);
}

/** Draw a vehicle-aligned fence using the configured horizontal distances and height limits. */
export function applyRoiVisualization(editor: Editor) {
    clearRoiGroup(editor);
    const roi = getEditorRoi(editor);
    const [bottomZ, topZ] = editor.state.config.heightRange;
    // Point bounds are not initialized until the first cloud has loaded.
    if (
        !editor.pc.groupPoints.children.length ||
        !Number.isFinite(bottomZ) ||
        !Number.isFinite(topZ) ||
        bottomZ > topZ
    )
        return;
    const heading = getVehicleHeading(editor);

    const xMin = -Math.max(0, roi.backward);
    const xMax = Math.max(0, roi.forward);
    const yMin = -Math.max(0, roi.right);
    const yMax = Math.max(0, roi.left);

    const corners = [
        new THREE.Vector3(xMin, yMin, bottomZ),
        new THREE.Vector3(xMax, yMin, bottomZ),
        new THREE.Vector3(xMax, yMax, bottomZ),
        new THREE.Vector3(xMin, yMax, bottomZ),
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
        positions.push(c.x, c.y, bottomZ, c.x, c.y, topZ);
    });
    for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        positions.push(a.x, a.y, topZ, b.x, b.y, topZ);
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
    // PlaneGeometry already lies in XY; Z is the point cloud's vertical axis.
    const fillMat = new THREE.MeshBasicMaterial({
        color: 0x3dd68c,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    const fill = new THREE.Mesh(fillGeom, fillMat);
    fill.position.set((xMin + xMax) / 2, (yMin + yMax) / 2, bottomZ + 0.02);
    fill.userData.demoRoi = true;

    const group = new THREE.Group();
    group.name = ROI_GROUP_NAME;
    group.userData.demoRoi = true;
    // 保留范围计算，但不把原点云的围栏绘到车道线主图上。
    group.visible = false;
    group.add(lines, fill);
    group.rotation.z = heading;
    editor.pc.scene.add(group);

    // Also drive built-in trimBox for tools that look at it
    const box = new THREE.Box3(
        new THREE.Vector3(xMin, yMin, bottomZ),
        new THREE.Vector3(xMax, yMax, topZ),
    );
    // trimBox is an invisible axis-aligned helper, so keep its world bounds consistent.
    group.updateMatrixWorld(true);
    box.applyMatrix4(group.matrixWorld);
    editor.pc.trimBox.box.copy(box);
    editor.pc.trimBox.visible = false;

    editor.pc.render();
}
