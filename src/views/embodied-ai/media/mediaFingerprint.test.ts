// @vitest-environment node
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { mediaFingerprint } from "./mediaFingerprint";

/** 使用 Node 独立实现摘要，校验浏览器实现的块边界与清单编码。 */
function expectedFingerprint(bytes: Uint8Array): string {
  const parts = [];
  for (let i = 0; i < bytes.length; i += 4 * 1024 * 1024) {
    parts.push(
      createHash("sha256")
        .update(bytes.subarray(i, i + 4 * 1024 * 1024))
        .digest("hex"),
    );
  }
  return createHash("sha256")
    .update(["chunked-sha256-v1", String(bytes.length), ...parts].join("\n"))
    .digest("hex");
}
it("covers every block, including a changed final byte", async () => {
  const bytes = new Uint8Array(4 * 1024 * 1024 + 17).fill(31);
  const first = await mediaFingerprint(new Blob([bytes]));
  expect(first).toBe(expectedFingerprint(bytes));
  bytes[bytes.length - 1] = 32;
  const second = await mediaFingerprint(new Blob([bytes]));
  expect(second).toBe(expectedFingerprint(bytes));
  expect(second).not.toBe(first);
});
it("honors cancellation without reporting a fingerprint", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    mediaFingerprint(new Blob(["test"]), controller.signal),
  ).rejects.toThrow();
});
