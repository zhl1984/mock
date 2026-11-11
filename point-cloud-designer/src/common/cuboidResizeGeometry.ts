import * as THREE from 'three';

export const MIN_CUBOID_SIZE = 0.05;
export const CUBOID_CORNERS = [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((y) => [-1, 1].map((z) => new THREE.Vector3(x, y, z))),
);
export type ResizeSnapshot = {
    position: THREE.Vector3;
    scale: THREE.Vector3;
    quaternion: THREE.Quaternion;
};
export type ResizeTarget =
    | { kind: 'face'; axis: 'x' | 'y' | 'z'; sign: number }
    | { kind: 'corner'; corner: THREE.Vector3 };

/** 复制起始几何，避免拖动预览改变下一次计算的基准。 */
export function snapshotCuboid(object: THREE.Object3D): ResizeSnapshot {
    return {
        position: object.position.clone(),
        scale: object.scale.clone(),
        quaternion: object.quaternion.clone(),
    };
}

/** 面位移只改变法向尺寸及半个位移的中心，对面固定，任何朝向均适用。 */
export function resizeCuboidFace(
    start: ResizeSnapshot,
    axis: 'x' | 'y' | 'z',
    sign: number,
    delta: number,
) {
    const scale = start.scale.clone();
    scale[axis] = Math.max(MIN_CUBOID_SIZE, scale[axis] + sign * delta);
    const actualDelta = (scale[axis] - start.scale[axis]) * sign;
    const offset = new THREE.Vector3();
    offset[axis] = actualDelta / 2;
    return {
        position: start.position.clone().add(offset.applyQuaternion(start.quaternion)),
        scale,
    };
}

/** 角缩放以对角为固定锚点，三个尺寸使用相同比例且不允许翻面。 */
export function resizeCuboidCorner(start: ResizeSnapshot, corner: THREE.Vector3, ratio: number) {
    const lower = MIN_CUBOID_SIZE / Math.min(start.scale.x, start.scale.y, start.scale.z);
    const factor = Math.max(lower, ratio);
    const scale = start.scale.clone().multiplyScalar(factor);
    const offset = start.scale
        .clone()
        .multiply(corner)
        .multiplyScalar((factor - 1) / 2);
    return {
        position: start.position.clone().add(offset.applyQuaternion(start.quaternion)),
        scale,
    };
}

/** 局部包围盒命中点确定实际被点击的面，不按世界坐标误判旋转对象。 */
export function faceAtLocalPoint(point: THREE.Vector3): ResizeTarget {
    const axes = ['x', 'y', 'z'] as const;
    const axis = axes.reduce((closest, candidate) =>
        Math.abs(Math.abs(point[candidate]) - 0.5) < Math.abs(Math.abs(point[closest]) - 0.5)
            ? candidate
            : closest,
    );
    return { kind: 'face', axis, sign: point[axis] >= 0 ? 1 : -1 };
}
