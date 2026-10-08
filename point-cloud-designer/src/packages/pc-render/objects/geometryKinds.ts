import * as THREE from 'three';

export type GeometryKind = 'cuboid' | 'cylinder' | 'cone' | 'prism';

const SEGMENTS = 16;

function lineDistanceFor(count: number) {
    const arr = new Float32Array(count);
    for (let i = 0; i < count; i++) arr[i] = i % 2;
    return arr;
}

function buildLineGeometry(positions: number[], indices: number[]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.Uint16BufferAttribute(indices, 1));
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('lineDistance', new THREE.Float32BufferAttribute(lineDistanceFor(positions.length / 3), 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}

/** Unit cuboid wireframe with heading arrow (legacy Box geometry). */
export function buildCuboidGeometry() {
    const arrowLen = 0.4;
    const arrowWidth = 0.15;
    const dirStartX = 0.25;
    const dirEndX = 1.0 + arrowLen;
    const indices = [
        0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7, 8, 9, 9, 10, 10, 11,
        11, 9, 9, 12, 13, 12, 13, 9,
    ];
    const positions = [
        1, 1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1, 1, 1, -1, -1, 1, -1, -1, -1, -1, 1, -1, -1, dirStartX,
        0, 0, dirEndX, 0, 0, 1.0, arrowWidth, 0, 1.0, -arrowWidth, 0, 1.0, 0, arrowWidth, 1.0, 0,
        -arrowWidth,
    ];
    positions.forEach((_, i) => {
        positions[i] *= 0.5;
    });
    return buildLineGeometry(positions, indices);
}

/** Cylinder: scale.x/y ≈ diameter, scale.z ≈ height */
export function buildCylinderGeometry(segments = SEGMENTS) {
    const positions: number[] = [];
    const indices: number[] = [];
    const r = 0.5;
    const z = 0.5;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const x0 = Math.cos(a0) * r;
        const y0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r;
        const y1 = Math.sin(a1) * r;
        const b0 = positions.length / 3;
        positions.push(x0, y0, z, x1, y1, z);
        indices.push(b0, b0 + 1);
        const b1 = positions.length / 3;
        positions.push(x0, y0, -z, x1, y1, -z);
        indices.push(b1, b1 + 1);
        if (i % 4 === 0) {
            const b2 = positions.length / 3;
            positions.push(x0, y0, z, x0, y0, -z);
            indices.push(b2, b2 + 1);
        }
    }
    // center axis
    const ax = positions.length / 3;
    positions.push(0, 0, -z, 0, 0, z);
    indices.push(ax, ax + 1);
    return buildLineGeometry(positions, indices);
}

/** Cone/Frustum: scale.x = bottom diameter, scale.y = top diameter, scale.z = height */
export function buildConeGeometry(segments = SEGMENTS) {
    const positions: number[] = [];
    const indices: number[] = [];
    const rb = 0.5;
    const rt = 0.15;
    const z = 0.5;
    for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const bx0 = Math.cos(a0) * rb;
        const by0 = Math.sin(a0) * rb;
        const bx1 = Math.cos(a1) * rb;
        const by1 = Math.sin(a1) * rb;
        const tx0 = Math.cos(a0) * rt;
        const ty0 = Math.sin(a0) * rt;
        const tx1 = Math.cos(a1) * rt;
        const ty1 = Math.sin(a1) * rt;
        let b = positions.length / 3;
        positions.push(bx0, by0, -z, bx1, by1, -z);
        indices.push(b, b + 1);
        b = positions.length / 3;
        positions.push(tx0, ty0, z, tx1, ty1, z);
        indices.push(b, b + 1);
        if (i % 4 === 0) {
            b = positions.length / 3;
            positions.push(bx0, by0, -z, tx0, ty0, z);
            indices.push(b, b + 1);
        }
    }
    return buildLineGeometry(positions, indices);
}

/** Hexagonal prism stub */
export function buildPrismGeometry(sides = 6) {
    const positions: number[] = [];
    const indices: number[] = [];
    const r = 0.5;
    const z = 0.5;
    for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2 + Math.PI / sides;
        const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / sides;
        const x0 = Math.cos(a0) * r;
        const y0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r;
        const y1 = Math.sin(a1) * r;
        let b = positions.length / 3;
        positions.push(x0, y0, z, x1, y1, z);
        indices.push(b, b + 1);
        b = positions.length / 3;
        positions.push(x0, y0, -z, x1, y1, -z);
        indices.push(b, b + 1);
        b = positions.length / 3;
        positions.push(x0, y0, z, x0, y0, -z);
        indices.push(b, b + 1);
    }
    return buildLineGeometry(positions, indices);
}

const cache: Partial<Record<GeometryKind, THREE.BufferGeometry>> = {};

export function getGeometryForKind(kind: GeometryKind): THREE.BufferGeometry {
    if (!cache[kind]) {
        if (kind === 'cylinder') cache[kind] = buildCylinderGeometry();
        else if (kind === 'cone') cache[kind] = buildConeGeometry();
        else if (kind === 'prism') cache[kind] = buildPrismGeometry();
        else cache[kind] = buildCuboidGeometry();
    }
    return cache[kind] as THREE.BufferGeometry;
}

export function normalizeGeometryKind(value?: string): GeometryKind {
    if (value === 'cylinder' || value === 'cone' || value === 'prism' || value === 'cuboid') {
        return value;
    }
    if (value === 'frustum' || value === '圆台' || value === '圆锥') return 'cone';
    if (value === '圆柱体' || value === '圆柱') return 'cylinder';
    if (value === '多棱柱') return 'prism';
    if (value === '立方体框' || value === '立方体') return 'cuboid';
    return 'cuboid';
}
