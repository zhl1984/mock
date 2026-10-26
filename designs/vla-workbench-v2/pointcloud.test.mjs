import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { projectPoint } from "./pointcloud.mjs";
test("点云零旋转时保留横向比例，斜视与顶视产生不同投影", () => {
  assert.deepEqual(projectPoint(2, 3, 1, 0, 0, 5), { x: 10, y: -5 });
  const top = projectPoint(2, 3, 1, 0, Math.PI / 2, 5);
  assert.equal(top.x, 10);
  assert.ok(Math.abs(top.y - 15) < 1e-8);
  const rotated = projectPoint(2, 3, 1, Math.PI / 2, 0, 5);
  assert.ok(Math.abs(rotated.x + 15) < 1e-8);
});
test("点云源数据包含有限的三维坐标及强度，16组帧有真实变化", async () => {
  const a = await readFile(new URL("./assets/points-00.bin", import.meta.url));
  const b = await readFile(new URL("./assets/points-06.bin", import.meta.url));
  assert.ok(a.length > 100000);
  assert.equal(a.length % 16, 0);
  assert.notDeepEqual(a, b);
  const pts = new Float32Array(a.buffer, a.byteOffset, a.byteLength / 4);
  for (let i = 0; i < pts.length; i += 4) {
    assert.ok(
      Number.isFinite(pts[i]) &&
        Number.isFinite(pts[i + 1]) &&
        Number.isFinite(pts[i + 2]) &&
        Number.isFinite(pts[i + 3]),
    );
    assert.ok(pts[i] ** 2 + pts[i + 1] ** 2 <= 4901);
  }
});
