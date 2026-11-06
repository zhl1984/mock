/** macOS压缩附带目录和资源叉不是业务图片，不应作为坏图展示。 */
export function isMacImportMetadata(path: string): boolean {
  const parts = path.split("/");
  const filename = parts.at(-1) ?? "";
  return (
    parts.includes("__MACOSX") ||
    filename.startsWith("._") ||
    filename === ".DS_Store"
  );
}
