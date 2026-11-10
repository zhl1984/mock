import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ImagePointProjection } from '../../../src/packages/pc-render/utils/imagePointProjection';

/** Known optical setup: horizontal/vertical focal length 50px, principal point (100, 50). */
function setup(values: number[], translation = 0) {
    const cloud = new THREE.Points(
        new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(values, 3),
        ),
    );
    cloud.position.x = translation;
    const camera = new THREE.PerspectiveCamera(90, 2, 0.01, 1000);
    camera.updateMatrixWorld();
    const projection = new ImagePointProjection(cloud, camera, new THREE.Vector2(200, 100));
    return projection;
}

describe('image to lidar matching', () => {
    it('returns the actual 3D point at the calibrated pixel', () => {
        const projection = setup([2, 0, -10]);
        expect(projection.find(new THREE.Vector2(110, 50), 1)?.toArray()).toEqual([2, 0, -10]);
    });

    it('excludes points behind the camera and outside the photo', () => {
        const projection = setup([0, 0, 10, 200, 0, -10]);
        expect(projection.find(new THREE.Vector2(100, 50), 10)).toBeNull();
    });

    it('does not invent a location in empty regions', () => {
        const projection = setup([2, 0, -10]);
        expect(projection.find(new THREE.Vector2(150, 90), 8)).toBeNull();
    });

    it('prefers the near surface when two points project to the same pixel', () => {
        const projection = setup([0, 0, -20, 0, 0, -5]);
        expect(projection.find(new THREE.Vector2(100, 50), 1)?.toArray()).toEqual([0, 0, -5]);
    });

    it('accounts for the point cloud world transform', () => {
        const projection = setup([0, 0, -10], 2);
        expect(projection.find(new THREE.Vector2(110, 50), 1)?.toArray()).toEqual([2, 0, -10]);
    });
});
