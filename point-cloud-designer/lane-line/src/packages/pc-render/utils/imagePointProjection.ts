import * as THREE from 'three';

/** Cache camera-space projections once per cloud/calibration, rather than per mouse event. */
export class ImagePointProjection {
    private pixels: Float64Array;

    constructor(
        private cloud: THREE.Points,
        camera: THREE.PerspectiveCamera,
        size: THREE.Vector2,
    ) {
        const position = cloud.geometry.getAttribute('position');
        this.pixels = new Float64Array(position.count * 3).fill(Infinity);
        cloud.updateWorldMatrix(true, false);
        const transform = new THREE.Matrix4()
            .copy(camera.matrixWorldInverse)
            .multiply(cloud.matrixWorld);
        const point = new THREE.Vector3();
        for (let index = 0; index < position.count; index++) {
            point.fromBufferAttribute(position, index).applyMatrix4(transform);
            // Perspective cameras look along -Z; exclude points behind the photo.
            if (point.z >= -0.01) continue;
            const depth = -point.z;
            point.applyMatrix4(camera.projectionMatrix);
            const x = ((point.x + 1) * size.x) / 2;
            const y = ((1 - point.y) * size.y) / 2;
            if (x < 0 || y < 0 || x >= size.x || y >= size.y) continue;
            this.pixels.set([x, y, depth], index * 3);
        }
    }

    /** Pick a real return near the image cursor; equal projections prefer the front surface. */
    find(pixel: THREE.Vector2, radius: number): THREE.Vector3 | null {
        let best = radius * radius;
        let depth = Infinity;
        let match = -1;
        for (let offset = 0; offset < this.pixels.length; offset += 3) {
            const dx = this.pixels[offset] - pixel.x;
            const dy = this.pixels[offset + 1] - pixel.y;
            const distance = dx * dx + dy * dy;
            if (distance > best) continue;
            if (distance === best && this.pixels[offset + 2] >= depth) continue;
            best = distance;
            depth = this.pixels[offset + 2];
            match = offset / 3;
        }
        if (match < 0) return null;
        return new THREE.Vector3()
            .fromBufferAttribute(this.cloud.geometry.getAttribute('position'), match)
            .applyMatrix4(this.cloud.matrixWorld);
    }
}
