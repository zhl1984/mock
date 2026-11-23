import {
  appendVersion,
  classifyModalities,
  platformOwnerId,
  type CatalogDataset,
  type CatalogSample,
  type PublishedAnnotation,
  type SampleFile,
} from "./catalog";
import {
  cleanPath,
  fileModality,
  fileType,
  parseCsv,
  parseJsonLines,
  parsePairs,
  readImportFiles,
  readText,
  type ImportEntry,
} from "./import-files";

import { labeledImageSamples } from "./image-label-import";

export const importFormats = [
  "text",
  "images",
  "coco",
  "voc",
  "yolo",
  "dicom",
  "audio",
  "video",
  "pairs",
  "kitti",
  "nuscenes",
  "other",
] as const;
export type ImportFormat = (typeof importFormats)[number];
export interface ImportInput {
  name: string;
  description: string;
  format: ImportFormat;
  files: File[];
}
export interface PreparedImport {
  dataset: CatalogDataset;
  assets: Record<string, string>;
}

/** 保存为安全 MIME 的数据附件，原件与版本记录分别保存。 */
function toDataUrl(entry: ImportEntry): string {
  let binary = "";
  for (let offset = 0; offset < entry.bytes.length; offset += 8192)
    binary += String.fromCharCode(
      ...entry.bytes.subarray(offset, offset + 8192),
    );
  return `data:${fileType(entry.path)[1]};base64,${btoa(binary)}`;
}

/** 产生文本样本，每条记录仍可下载完整源文件。 */
function textSamples(entry: ImportEntry, file: SampleFile): CatalogSample[] {
  const raw = readText(entry);
  const rows = /\.csv$/i.test(entry.path)
    ? parseCsv(raw).map((row) => JSON.stringify(row))
    : /\.jsonl$/i.test(entry.path)
      ? parseJsonLines(raw).map((row) => JSON.stringify(row))
      : raw.split(/\r?\n/);
  return rows
    .filter((row) => row.trim())
    .map((text, index) => ({
      id: `${entry.path}#${index + 1}`,
      name: `${entry.path} · ${index + 1}`,
      text,
      files: [file],
    }));
}

/** 读取 COCO 图片与标注，并保留该格式的类别字典。 */
function cocoSamples(
  entries: ImportEntry[],
  files: Map<string, SampleFile>,
  annotations: PublishedAnnotation[],
): CatalogSample[] {
  const manifest = entries.find(({ path }) => /\.json$/i.test(path));
  if (!manifest) throw new Error("COCO 导入需要 JSON 标注清单");
  const pack = JSON.parse(readText(manifest)) as {
    images?: { id?: unknown; file_name?: unknown }[];
    annotations?: { image_id?: unknown }[];
    categories?: unknown[];
  } | null;
  if (
    !pack ||
    !Array.isArray(pack.images) ||
    !Array.isArray(pack.annotations) ||
    !Array.isArray(pack.categories)
  )
    throw new Error("COCO 清单缺少 images、annotations 或 categories");
  const groups = new Map<unknown, { image_id?: unknown }[]>();
  for (const annotation of pack.annotations) {
    if (!annotation || annotation.image_id === undefined)
      throw new Error("COCO 标注缺少 image_id");
    const key = annotation.image_id;
    const group = groups.get(key) ?? [];
    group.push(annotation);
    groups.set(key, group);
  }
  const seen = new Set<unknown>();
  const samples = pack.images.map((image) => {
    if (
      !image ||
      (typeof image.id !== "number" && typeof image.id !== "string") ||
      typeof image.file_name !== "string" ||
      seen.has(image.id)
    )
      throw new Error("COCO 清单图片 ID 或路径无效");
    seen.add(image.id);
    const path = cleanPath(image.file_name);
    const candidates = [...files.values()].filter(
      (file) =>
        file.kind === "image" &&
        (file.path === path || file.path.endsWith(`/${path}`)),
    );
    if (candidates.length !== 1)
      throw new Error(`COCO 图片缺失或路径不唯一：${path}`);
    const sampleId = String(image.id);
    const objects = groups.get(image.id) ?? [];
    if (objects.length)
      annotations.push({
        sampleId,
        source: "coco",
        version: "1",
        result: { categories: pack.categories, annotations: objects },
      });
    return { id: sampleId, name: path, files: candidates };
  });
  if ([...groups.keys()].some((key) => !seen.has(key)))
    throw new Error("COCO 标注引用了清单中不存在的图片");
  return samples;
}

/** 从 KITTI 目录中按序列及帧编号组合相机与激光雷达。 */
function kittiSamples(files: Map<string, SampleFile>): CatalogSample[] {
  const frames = new Map<string, SampleFile[]>();
  for (const file of files.values()) {
    if (
      file.kind !== "image" &&
      !["bin", "pcd"].includes(file.path.split(".").at(-1)?.toLowerCase() ?? "")
    )
      continue;
    const match =
      /^(.*?)\b(?:image(?:_[a-z0-9]+)?|velodyne)(?:\/data)?\/([^/]+)\.[^.]+$/i.exec(
        file.path,
      );
    if (!match) continue;
    const id = `${match[1]}${match[2]}`;
    frames.set(id, [
      ...(frames.get(id) ?? []),
      { ...file, kind: file.kind === "image" ? "image" : "pointCloud" },
    ]);
  }
  if (!frames.size) throw new Error("未找到 KITTI 相机或 velodyne 帧目录");
  return [...frames].map(([id, files]) => ({ id, name: id, files }));
}

/** 按 nuScenes sample_data 的关键帧关联相机与 LIDAR_TOP。 */
function nuscenesSamples(
  entries: ImportEntry[],
  files: Map<string, SampleFile>,
): CatalogSample[] {
  const index = entries.find(({ path }) =>
    /(^|\/)sample_data\.json$/.test(path),
  );
  if (!index) throw new Error("nuScenes 导入需要 sample_data.json");
  const rows: unknown = JSON.parse(readText(index));
  if (!Array.isArray(rows))
    throw new Error("nuScenes 的 sample_data.json 必须是数组");
  const frames = new Map<string, SampleFile[]>();
  for (const row of rows as {
    sample_token?: string;
    filename?: string;
    is_key_frame?: boolean;
  }[]) {
    if (
      !row?.is_key_frame ||
      typeof row.sample_token !== "string" ||
      typeof row.filename !== "string" ||
      !/^samples\/(CAM_|LIDAR_TOP)/.test(row.filename)
    )
      continue;
    const path = cleanPath(row.filename);
    const direct = files.get(path);
    const file =
      direct ??
      [...files.values()].find((candidate) =>
        candidate.path.endsWith(`/${path}`),
      );
    if (!file) throw new Error(`nuScenes 缺少关键帧文件：${path}`);
    frames.set(row.sample_token, [
      ...(frames.get(row.sample_token) ?? []),
      { ...file, kind: /LIDAR_TOP/.test(path) ? "pointCloud" : "image" },
    ]);
  }
  return [...frames].map(([id, files]) => ({ id, name: id, files }));
}

/** 校验当前格式，生成样本和初始版本，未通过时不写入目录。 */
export async function prepareImport(
  input: ImportInput,
  businessType: string,
  source: string,
): Promise<PreparedImport> {
  const entries = await readImportFiles(input.files);
  const id = `PL-${crypto.randomUUID()}`;
  const assets: Record<string, string> = {};
  const files = new Map(
    entries.map((entry, index) => {
      const href = `${id}/${index}`;
      assets[href] = toDataUrl(entry);
      return [
        entry.path,
        {
          path: entry.path,
          kind: fileType(entry.path)[0],
          size: entry.bytes.length,
          href,
        },
      ] satisfies [string, SampleFile];
    }),
  );
  const annotations: PublishedAnnotation[] = [];
  let samples: CatalogSample[];
  if (input.format === "pairs") {
    const manifests = entries.filter(({ path }) => /\.jsonl$/i.test(path));
    if (manifests.length !== 1)
      throw new Error("请选择一份 JSONL 配对清单及对应素材");
    const manifest = manifests[0];
    const inventory = new Set(files.keys());
    inventory.delete(manifest.path);
    samples = parsePairs(readText(manifest), inventory).map((row, index) => ({
      id: String(index + 1),
      name: `#${index + 1}`,
      text: row.text,
      files: row.files
        .map((path) => files.get(path)!)
        .concat(files.get(manifest.path)!),
    }));
  } else if (input.format === "coco")
    samples = cocoSamples(entries, files, annotations);
  else if (input.format === "voc" || input.format === "yolo")
    samples = labeledImageSamples(input.format, entries, files, annotations);
  else if (input.format === "kitti") samples = kittiSamples(files);
  else if (input.format === "nuscenes")
    samples = nuscenesSamples(entries, files);
  else if (input.format === "text") {
    samples = entries.flatMap((entry) => {
      if (!/\.(txt|csv|jsonl)$/i.test(entry.path))
        throw new Error(`文本格式不受支持：${entry.path}`);
      return textSamples(entry, files.get(entry.path)!);
    });
  } else {
    const kinds = {
      images: "image",
      audio: "audio",
      video: "video",
      dicom: "dicom",
    } as const;
    samples = [...files.values()].map((file) => {
      if (
        input.format !== "other" &&
        file.kind !== kinds[input.format as keyof typeof kinds]
      )
        throw new Error(`文件与所选格式不匹配：${file.path}`);
      return { id: file.path, name: file.path, files: [file] };
    });
  }
  if (!samples.length) throw new Error("未解析到可用样本");
  const modality = classifyModalities(
    samples.map((sample) => [
      ...(sample.text ? ["text" as const] : []),
      ...sample.files.map(({ kind }) => fileModality(kind)),
    ]),
  );
  const timestamp = new Date().toISOString();
  const current = { samples, annotations };
  const dataset: CatalogDataset = {
    id,
    ownerId: platformOwnerId,
    ownerName: platformOwnerId,
    name: input.name,
    description: input.description,
    businessType,
    source,
    format: input.format,
    modality,
    updatedAt: timestamp,
    sampleCount: samples.length,
    current,
    versions: [],
  };
  return {
    dataset: appendVersion(dataset, id, "import", current, timestamp),
    assets,
  };
}
