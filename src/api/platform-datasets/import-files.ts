import type { FileKind, Modality } from "./catalog";

export const maxImportBytes = 12 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

/** 保留 CSV 内带引号的换行、逗号及双引号。 */
export function parseCsv(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < raw.length; i += 1) {
    const char = raw[i];
    if (char === '"' && (quoted || !value)) {
      if (quoted && raw[i + 1] === '"') {
        value += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (!quoted && char === ",") {
      row.push(value);
      value = "";
    } else if (!quoted && (char === "\r" || char === "\n")) {
      if (char === "\r" && raw[i + 1] === "\n") i += 1;
      rows.push([...row, value]);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("CSV 含未闭合的引号");
  if (row.length || value) rows.push([...row, value]);
  return rows;
}

/** 导入清单只允许引用本次选择的素材，拒绝 URL 和跨目录路径。 */
export function cleanPath(path: string): string {
  const clean = path.replace(/^\.\//, "");
  if (
    /[\\:]/u.test(clean) ||
    [...clean].some((char) => char.charCodeAt(0) < 32) ||
    clean.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw new Error(`文件路径无效：${path}`);
  return clean;
}

/** 按行解析 JSON，并将错误定位到原文件行号。 */
export function parseJsonLines(raw: string): unknown[] {
  return raw.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line) as unknown];
    } catch {
      throw new Error(`第 ${index + 1} 行的 JSON 无效`);
    }
  });
}

/** 将配对记录转换成窗口可显示的样本，并核对素材均来自当前文件集合。 */
export function parsePairs(
  raw: string,
  paths: Set<string>,
): { text: string; files: string[] }[] {
  return parseJsonLines(raw).map((row, index) => {
    const record = row as { text?: unknown; files?: unknown } | null;
    if (
      !record ||
      typeof record.text !== "string" ||
      !record.text.trim() ||
      !Array.isArray(record.files) ||
      !record.files.length
    )
      throw new Error(`第 ${index + 1} 条配对记录必须包含 text 和 files`);
    const files = record.files.map((path: unknown) => {
      if (typeof path !== "string")
        throw new Error(`第 ${index + 1} 条配对记录的素材路径无效`);
      const key = cleanPath(path);
      if (!paths.has(key))
        throw new Error(`第 ${index + 1} 条配对记录缺少素材：${key}`);
      return key;
    });
    return { text: record.text, files: [...new Set(files)] };
  });
}

export interface ImportEntry {
  path: string;
  bytes: Uint8Array<ArrayBuffer>;
}
const formats: Record<string, [FileKind, string]> = {
  txt: ["text", "text/plain"],
  csv: ["text", "text/csv"],
  jsonl: ["text", "text/plain"],
  json: ["text", "application/json"],
  png: ["image", "image/png"],
  jpg: ["image", "image/jpeg"],
  jpeg: ["image", "image/jpeg"],
  wav: ["audio", "audio/wav"],
  mp3: ["audio", "audio/mpeg"],
  flac: ["audio", "audio/flac"],
  mp4: ["video", "video/mp4"],
  dcm: ["dicom", "application/dicom"],
  dicom: ["dicom", "application/dicom"],
  pcd: ["pointCloud", "application/octet-stream"],
  bin: ["other", "application/octet-stream"],
};

/** 未识别或不可安全内联的格式仅作为附件下载。 */
export function fileType(path: string): [FileKind, string] {
  const ext = path.split(".").at(-1)?.toLowerCase() ?? "";
  return formats[ext] ?? ["other", "application/octet-stream"];
}

/** 影像及点云的显示格式独立于目录模态。 */
export function fileModality(kind: FileKind): Modality {
  return kind === "dicom" ? "image" : kind === "pointCloud" ? "other" : kind;
}

/** UTF-8 解码失败时让界面显示对应文件名。 */
export function readText(entry: ImportEntry): string {
  try {
    return decoder.decode(entry.bytes);
  } catch {
    throw new Error(`文件不是有效的 UTF-8：${entry.path}`);
  }
}

/** 读取 ZIP 中央目录以支持由数据描述符记录尺寸的常用压缩包。 */
async function unpackZip(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<ImportEntry[]> {
  const view = new DataView(bytes.buffer);
  let end = view.byteLength - 22;
  while (
    end >= 0 &&
    end >= view.byteLength - 65557 &&
    view.getUint32(end, true) !== 0x06054b50
  )
    end -= 1;
  if (
    end < 0 ||
    end + 22 > view.byteLength ||
    view.getUint32(end, true) !== 0x06054b50
  )
    throw new Error("ZIP 目录无效");
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true))
    throw new Error("暂不支持分卷 ZIP");
  const entries: ImportEntry[] = [];
  let offset = view.getUint32(end + 16, true),
    total = 0;
  for (let i = 0; i < view.getUint16(end + 10, true); i += 1) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50)
      throw new Error("ZIP 文件条目无效");
    const flags = view.getUint16(offset + 8, true),
      method = view.getUint16(offset + 10, true),
      size = view.getUint32(offset + 24, true);
    const compressed = view.getUint32(offset + 20, true),
      nameLength = view.getUint16(offset + 28, true),
      local = view.getUint32(offset + 42, true);
    const name = decoder.decode(
      bytes.subarray(offset + 46, offset + 46 + nameLength),
    );
    offset +=
      46 +
      nameLength +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
    if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
    if (
      flags & 1 ||
      ![0, 8].includes(method) ||
      local + 30 > end ||
      view.getUint32(local, true) !== 0x04034b50
    )
      throw new Error(`ZIP 文件条目无法解压：${name}`);
    total += size;
    if (total > maxImportBytes) throw new Error("解压后的文件大小超过 12 MB");
    const start =
      local +
      30 +
      view.getUint16(local + 26, true) +
      view.getUint16(local + 28, true);
    if (start + compressed > end) throw new Error(`ZIP 文件已损坏：${name}`);
    const content = bytes.slice(start, start + compressed);
    const data = method === 0 ? content : await inflate(content, size);
    if (data.byteLength !== size) throw new Error(`ZIP 文件大小不符：${name}`);
    entries.push({ path: cleanPath(name), bytes: data });
  }
  return entries;
}

/** 流式解压，按声明的大小及上限中断不符合的条目。 */
async function inflate(
  data: Uint8Array<ArrayBuffer>,
  size: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const output = new Uint8Array(size);
  let written = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (written + value.byteLength > size)
        throw new Error("ZIP 解压数据超过声明的大小");
      output.set(value, written);
      written += value.byteLength;
    }
  } finally {
    await reader.cancel();
  }
  return output.slice(0, written);
}

/** 读取浏览器选中的文件或一个 ZIP，保留相对路径与实际文件内容。 */
export async function readImportFiles(files: File[]): Promise<ImportEntry[]> {
  if (
    !files.length ||
    files.reduce((sum, file) => sum + file.size, 0) > maxImportBytes
  )
    throw new Error("请选择文件，所选文件总大小不能超过 12 MB");
  if (files.length > 1 && files.some((file) => /\.zip$/i.test(file.name)))
    throw new Error("ZIP 压缩包请单独选择");
  const entries =
    files.length === 1 && /\.zip$/i.test(files[0].name)
      ? await unpackZip(new Uint8Array(await files[0].arrayBuffer()))
      : await Promise.all(
          files.map(async (file) => ({
            path: cleanPath(file.webkitRelativePath || file.name),
            bytes: new Uint8Array(await file.arrayBuffer()),
          })),
        );
  if (
    !entries.length ||
    new Set(entries.map(({ path }) => path)).size !== entries.length
  )
    throw new Error("导入内容为空或含有重名文件");
  return entries;
}
