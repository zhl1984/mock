import type { CatalogSample, PublishedAnnotation, SampleFile } from "./catalog";
import { cleanPath, readText, type ImportEntry } from "./import-files";

/** 按同一数据集分组和文件名匹配图片与标签，保留未标注的图片。 */
export function labeledImageSamples(
  format: "voc" | "yolo",
  entries: ImportEntry[],
  inventory: Map<string, SampleFile>,
  annotations: PublishedAnnotation[],
): CatalogSample[] {
  const images = [...inventory.values()].filter(({ kind }) => kind === "image");
  const normalize = (path: string) =>
    path
      .replace(/\b(?:JPEGImages|Annotations|images|labels)\//i, "")
      .replace(/\.[^.]+$/, "");
  const byLocation = new Map(
    images.map((image) => [normalize(image.path), image]),
  );
  const labeled = new Set<string>();
  const extension = format === "voc" ? /\.xml$/i : /\.txt$/i;
  for (const entry of entries.filter(({ path }) => extension.test(path))) {
    const raw = readText(entry);
    const exact = byLocation.get(normalize(entry.path));
    let file: SampleFile | undefined;
    let result: unknown;
    if (format === "voc") {
      const xml = new DOMParser().parseFromString(raw, "application/xml");
      if (
        xml.querySelector("parsererror") ||
        xml.documentElement.tagName !== "annotation"
      )
        throw new Error(`Pascal VOC 标注文件无效：${entry.path}`);
      const name = xml
        .querySelector("annotation > filename")
        ?.textContent?.trim();
      const path = name ? cleanPath(name) : undefined;
      const candidates = path
        ? images.filter(
            (image) => image.path === path || image.path.endsWith(`/${path}`),
          )
        : [];
      file = exact ?? (candidates.length === 1 ? candidates[0] : undefined);
      result = { format: "Pascal VOC", xml: raw };
    } else {
      // classes.txt 等说明不应被当作样本标注。孤立的 labels 条目须报错。
      if (!exact && !/(^|\/)labels\//i.test(entry.path)) continue;
      file = exact;
      const rows = raw.split(/\r?\n/).filter((line) => line.trim());
      const objects = rows.map((line, index) => {
        const values = line.trim().split(/\s+/).map(Number);
        const [category, ...coordinates] = values;
        if (
          !Number.isSafeInteger(category) ||
          category < 0 ||
          (coordinates.length !== 4 &&
            (coordinates.length < 6 || coordinates.length % 2 !== 0)) ||
          coordinates.some(
            (value) => !Number.isFinite(value) || value < 0 || value > 1,
          )
        )
          throw new Error(`YOLO 标注无效：${entry.path} 第 ${index + 1} 行`);
        return { category, coordinates };
      });
      if (!objects.length) continue;
      result = { format: "YOLO", objects };
    }
    if (!file || labeled.has(file.path))
      throw new Error(`标注对应图片缺失或重复：${entry.path}`);
    labeled.add(file.path);
    annotations.push({
      sampleId: file.path,
      source: format,
      version: "1",
      result,
    });
  }
  return images.map((file) => ({
    id: file.path,
    name: file.path,
    files: [file],
  }));
}
