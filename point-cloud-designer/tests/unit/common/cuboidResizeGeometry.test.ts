import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    CUBOID_CORNERS,
    faceAtLocalPoint,
    resizeCuboidCorner,
    resizeCuboidFace,
    snapshotCuboid,
} from '../../../src/common/cuboidResizeGeometry';

/** 旋转框用于验证局部轴缩放不会错误落在世界轴上。 */
function setup() {
    const object = new THREE.Object3D();
    object.position.set(8, -2, 1);
    object.scale.set(4, 2, 1.5);
    object.rotation.set(0.2, -0.1, Math.PI / 3);
    return snapshotCuboid(object);
}
/** 比较世界坐标，兼容浮点旋转误差。 */
function near(a: THREE.Vector3, b: THREE.Vector3) {
    expect(a.distanceTo(b)).toBeLessThan(1e-10);
}

describe('立体框尺寸调整', () => {
    it.each(['x', 'y', 'z'] as const)('%s正负面只沿法向移动，对面保持固定', (axis) => {
        const start = setup();
        for (const sign of [-1, 1]) {
            const delta = sign * 1.2;
            const next = resizeCuboidFace(start, axis, sign, delta);
            expect(next.scale[axis]).toBeCloseTo(start.scale[axis] + 1.2);
            const normal = new THREE.Vector3();
            normal[axis] = 1;
            const world = normal.applyQuaternion(start.quaternion);
            near(
                next.position.clone().sub(start.position),
                world.clone().multiplyScalar(delta / 2),
            );
            near(
                start.position.clone().addScaledVector(world, (-sign * start.scale[axis]) / 2),
                next.position.clone().addScaledVector(world, (-sign * next.scale[axis]) / 2),
            );
        }
    });
    it('八个角都以对角为锚点等比缩放，保持朝向和输入快照', () => {
        const start = setup();
        for (const corner of CUBOID_CORNERS) {
            const next = resizeCuboidCorner(start, corner, 1.75);
            near(next.scale, start.scale.clone().multiplyScalar(1.75));
            near(
                start.position
                    .clone()
                    .sub(
                        start.scale
                            .clone()
                            .multiply(corner)
                            .multiplyScalar(0.5)
                            .applyQuaternion(start.quaternion),
                    ),
                next.position
                    .clone()
                    .sub(
                        next.scale
                            .clone()
                            .multiply(corner)
                            .multiplyScalar(0.5)
                            .applyQuaternion(start.quaternion),
                    ),
            );
        }
        expect(start.scale.toArray()).toEqual([4, 2, 1.5]);
    });
    it('过度收缩不允许零尺寸、反转，角缩放下限仍保持比例', () => {
        const start = setup();
        expect(resizeCuboidFace(start, 'x', 1, -100).scale.x).toBeCloseTo(0.05);
        const next = resizeCuboidCorner(start, CUBOID_CORNERS[0], -10);
        expect(next.scale.z).toBeCloseTo(0.05);
        expect(next.scale.x / next.scale.y).toBeCloseTo(2);
    });
    it('局部命中确定六个面的法向与正负方向', () => {
        for (const axis of ['x', 'y', 'z'] as const)
            for (const sign of [-1, 1]) {
                const point = new THREE.Vector3(0.1, 0.2, 0.3);
                point[axis] = sign * 0.5;
                expect(faceAtLocalPoint(point)).toEqual({ kind: 'face', axis, sign });
            }
    });
});
