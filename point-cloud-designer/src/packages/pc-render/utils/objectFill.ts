import * as THREE from 'three';
import Box from '../objects/Box';
import type { GeometryKind } from '../objects/geometryKinds';

// 各视图共用临时面网格，不挂到标注树，避免被拾取、保存或叠帧复制。
const faces: Record<GeometryKind, THREE.BufferGeometry> = {
    cuboid: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 16).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    cone: new THREE.CylinderGeometry(0.15, 0.5, 1, 16).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    prism: new THREE.CylinderGeometry(0.5, 0.5, 1, 6)
        .rotateX(Math.PI / 2)
        .rotateZ(Math.PI / 2 + Math.PI / 6),
};
const fillMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    toneMapped: false,
});
const fillMesh = new THREE.Mesh(faces.cuboid, fillMaterial);
fillMesh.matrixAutoUpdate = false;

/** 只给可见的当前对象绘制标签色淡填充，幽影始终空心。 */
export function renderObjectFill(
    box: Box,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    active: boolean,
): void {
    // 隐藏、未激活以及叠帧对象不产生填充，也不改变源对象材质。
    if (!active || !box.visible || box.userData.isGhost) return;
    box.updateWorldMatrix(true, false);
    fillMesh.geometry = faces[box.geometryKind];
    fillMesh.matrix.copy(box.matrixWorld);
    // 渲染器直接渲染Mesh时不自动更新世界矩阵，必须同步后再绘制。
    fillMesh.updateMatrixWorld(true);
    fillMaterial.color.copy(box.color);
    renderer.render(fillMesh, camera);
}
