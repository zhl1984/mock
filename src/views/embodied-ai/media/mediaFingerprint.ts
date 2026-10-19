const BLOCK_BYTES = 4 * 1024 * 1024;

/** 摘要使用十六进制稳定编码；不是标准整文件 SHA-256 的别名。 */
function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * 覆盖全部文件内容，逐块读取限制内存；重命名不改变内容身份。
 * 每块哈希完成后释放原始 buffer，只保留短摘要组成版本化清单。
 * 取消只影响当前计算，不生成部分指纹供关联使用。
 */
export async function mediaFingerprint(
  file: Blob,
  signal?: AbortSignal,
): Promise<string> {
  const hashes: string[] = [];
  for (let offset = 0; offset < file.size; offset += BLOCK_BYTES) {
    signal?.throwIfAborted();
    const bytes = await file.slice(offset, offset + BLOCK_BYTES).arrayBuffer();
    hashes.push(hex(await crypto.subtle.digest("SHA-256", bytes)));
  }
  signal?.throwIfAborted();
  const manifest = new TextEncoder().encode(
    ["chunked-sha256-v1", String(file.size), ...hashes].join("\n"),
  );
  return hex(await crypto.subtle.digest("SHA-256", manifest));
}
