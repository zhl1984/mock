import { readLocalAsset } from "@/mock/shared/static-assets";
import type { CatalogStore } from ".";
import { assetUrl } from "./assets";
import type { SampleFile } from "./catalog";
import { cleanPath } from "./import-files";

/** 去重同一文件的行记录和多模态样本引用。 */
export function uniqueFiles(files: SampleFile[]): SampleFile[] {
  return [
    ...new Map(files.map((file) => [file.href ?? file.path, file])).values(),
  ];
}

/** 通过原文件引用读取附件，读取失败时由页面显示下载错误。 */
export async function readAsset(
  store: CatalogStore,
  file: SampleFile,
): Promise<ArrayBuffer> {
  const url = assetUrl(store, file);
  if (!url) throw new Error(file.path);
  const response = await readLocalAsset(url);
  if (!response.ok) throw new Error(file.path);
  return response.arrayBuffer();
}

/** 使用 ZIP 所需的 CRC-32 校验每份原文件字节。 */
function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

/** 按原路径打包文件，使用 ZIP 的存储模式保留原件内容。 */
export async function packOriginalFiles(
  store: CatalogStore,
  files: SampleFile[],
): Promise<Blob> {
  const parts: BlobPart[] = [],
    directory: BlobPart[] = [];
  let offset = 0,
    directoryLength = 0;
  for (const file of files) {
    const data = await readAsset(store, file);
    const bytes = new Uint8Array(data);
    const name = new TextEncoder().encode(cleanPath(file.path));
    const crc = crc32(bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x800, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, bytes.length, true);
    central.setUint32(24, bytes.length, true);
    central.setUint16(28, name.length, true);
    central.setUint32(42, offset, true);
    parts.push(local.buffer, name, data);
    directory.push(central.buffer, name);
    offset += 30 + name.length + bytes.length;
    directoryLength += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directoryLength, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end.buffer], {
    type: "application/zip",
  });
}

/** 让浏览器按指定文件名保存 Blob，并释放临时地址。 */
export function saveDownload(data: Blob, name: string): void {
  const href = URL.createObjectURL(data);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
