/**
 * Generate small ASCII PCD clips for the car-demo workbench.
 * Creates ground plane + a few moving object clusters per frame.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/demo/pcd');

const FRAME_COUNT = 6;

function cluster(cx, cy, cz, sx, sy, sz, density, intensity) {
    const pts = [];
    const n = Math.max(40, Math.floor(density * sx * sy * sz * 8));
    for (let i = 0; i < n; i++) {
        const x = cx + (Math.random() - 0.5) * sx;
        const y = cy + (Math.random() - 0.5) * sy;
        const z = cz + (Math.random() - 0.5) * sz;
        pts.push([x, y, z, intensity]);
    }
    return pts;
}

function groundPlane(size = 40, step = 0.8) {
    const pts = [];
    for (let x = -size; x <= size; x += step) {
        for (let y = -size; y <= size; y += step) {
            const z = -0.05 + (Math.random() - 0.5) * 0.02;
            pts.push([x, y, z, 5 + Math.random() * 10]);
        }
    }
    return pts;
}

function framePoints(frameIndex) {
    const t = frameIndex / (FRAME_COUNT - 1);
    const pts = [...groundPlane()];

    // Car A moving along +X
    pts.push(...cluster(-8 + t * 16, 2.5, 0.8, 4.2, 1.8, 1.6, 12, 80));
    // Car B moving along -X / +Y
    pts.push(...cluster(10 - t * 14, -3 + t * 2, 0.75, 4.0, 1.7, 1.5, 12, 70));
    // Pedestrian
    pts.push(...cluster(-2 + t * 4, 6, 0.9, 0.6, 0.6, 1.7, 20, 40));
    // Static pole
    pts.push(...cluster(0, -8, 1.5, 0.3, 0.3, 3.0, 30, 90));
    // Cyclist
    pts.push(...cluster(5 - t * 3, 8 - t * 1, 0.85, 1.6, 0.6, 1.5, 18, 55));

    return pts;
}

function toPcd(points) {
    const header = [
        '# .PCD v0.7 - Point Cloud Data file format',
        'VERSION 0.7',
        'FIELDS x y z intensity',
        'SIZE 4 4 4 4',
        'TYPE F F F F',
        'COUNT 1 1 1 1',
        `WIDTH ${points.length}`,
        'HEIGHT 1',
        'VIEWPOINT 0 0 0 1 0 0 0',
        `POINTS ${points.length}`,
        'DATA ascii',
    ].join('\n');
    const body = points.map((p) => p.map((n) => n.toFixed(4)).join(' ')).join('\n');
    return `${header}\n${body}\n`;
}

fs.mkdirSync(outDir, { recursive: true });
for (let i = 0; i < FRAME_COUNT; i++) {
    const file = path.join(outDir, `frame_${String(i + 1).padStart(2, '0')}.pcd`);
    fs.writeFileSync(file, toPcd(framePoints(i)), 'utf8');
    console.log('wrote', file);
}
console.log(`Generated ${FRAME_COUNT} PCD files in ${outDir}`);
