import type {
  DynamicJsonTableData,
  ModelTestTableRow,
  ParsedAnnotationTarget,
} from "./types";

interface ImageDimensions {
  width: number;
  height: number;
}

const BOX_PALETTE = [
  "#1677ff",
  "#52c41a",
  "#fa8c16",
  "#eb2f96",
  "#722ed1",
  "#13c2c2",
];

/** 判断值是否为普通键值对象（排除 null 与数组）。 */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** 剥离模型可能输出的 Markdown JSON 代码块包装。 */
function unwrapMarkdownJson(raw: string): string {
  return raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
}

/** 判断坐标值是否为有限数值。 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** 构建 COCO category_id 到类别名称的映射。 */
function buildCocoCategoryMap(
  categories: unknown,
): Map<number | string, string> {
  const map = new Map<number | string, string>();
  if (!Array.isArray(categories)) return map;
  for (const item of categories) {
    if (!isPlainRecord(item)) continue;
    const id = item.id;
    const name = item.name;
    if (
      (typeof id === "number" || typeof id === "string") &&
      typeof name === "string" &&
      name.trim()
    ) {
      map.set(id, name.trim());
    }
  }
  return map;
}

/** 兼容多种常见模型返回包装及标准 COCO JSON，提取结构化对象数组。 */
function extractObjectArray(parsed: unknown): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.filter(isPlainRecord);
  }
  if (!isPlainRecord(parsed)) return [];
  if (Array.isArray(parsed.annotations)) {
    const categoryMap = buildCocoCategoryMap(parsed.categories);
    return parsed.annotations.filter(isPlainRecord).map((annotation) => {
      const categoryId = annotation.category_id;
      const categoryName =
        typeof categoryId === "number" || typeof categoryId === "string"
          ? categoryMap.get(categoryId)
          : undefined;
      return categoryName && annotation.categoryName === undefined
        ? { ...annotation, categoryName }
        : annotation;
    });
  }
  const candidateKeys = ["objects", "detections", "results", "items", "data"];
  for (const key of candidateKeys) {
    const nested = parsed[key];
    if (Array.isArray(nested)) {
      return nested.filter(isPlainRecord);
    }
  }
  return [parsed];
}

/** 解析标准 JSON 文本，兼容常见的 bbox_2d 缺左括号异常。 */
function parseSanitizedJson(raw: string): unknown {
  if (!raw.trim()) return undefined;
  const sanitized = unwrapMarkdownJson(raw).replace(
    /("bbox_2d"\s*:\s*)(?=-?\d[^{}[\]"]*\])|"(?:[^"\\]|\\.)*"/g,
    (token, prefix: string | undefined) => (prefix ? `${prefix}[` : token),
  );
  try {
    return JSON.parse(sanitized) as unknown;
  } catch {
    return undefined;
  }
}

/** 尝试解析模型返回文本为 JSON 对象数组，兼容常见的 bbox_2d 缺括号异常。 */
export function parseRawJsonObjects(raw: string): Record<string, unknown>[] {
  const parsed = parseSanitizedJson(raw);
  if (parsed === undefined) {
    // 非法 JSON 文本不阻断页面展示，返回空列表由原始视图兜底。
    return [];
  }
  return extractObjectArray(parsed);
}

/** 格式化标量或嵌套属性值为可读文本。 */
function stringifyAttributeValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

/** 从单条记录提取纯展示用的属性键值对列表。 */
function buildTargetAttributes(
  restFields: Record<string, unknown>,
  attributes: unknown,
): Array<readonly [string, string]> {
  const mergedAttributes = {
    ...restFields,
    ...(isPlainRecord(attributes) ? attributes : {}),
  };
  return Object.entries(mergedAttributes)
    .filter(([, value]) => value != null)
    .map(([key, value]) => [key, stringifyAttributeValue(value)] as const);
}

/** 解析标准 COCO JSON 对象（bbox 为原图 [x, y, width, height]）为绘制目标列表。 */
function parseCocoTargets(
  parsed: Record<string, unknown>,
  imageSize: ImageDimensions,
): ParsedAnnotationTarget[] {
  const annotations = Array.isArray(parsed.annotations)
    ? parsed.annotations
    : [];
  const images = Array.isArray(parsed.images) ? parsed.images : [];
  const firstImage = isPlainRecord(images[0]) ? images[0] : undefined;
  const cocoWidth = isFiniteNumber(firstImage?.width)
    ? firstImage.width
    : imageSize.width;
  const cocoHeight = isFiniteNumber(firstImage?.height)
    ? firstImage.height
    : imageSize.height;
  if (
    cocoWidth <= 0 ||
    cocoHeight <= 0 ||
    imageSize.width <= 0 ||
    imageSize.height <= 0
  ) {
    return [];
  }
  const scaleX = imageSize.width / cocoWidth;
  const scaleY = imageSize.height / cocoHeight;
  const categoryMap = buildCocoCategoryMap(parsed.categories);

  const targets: ParsedAnnotationTarget[] = [];
  for (const item of annotations) {
    if (!isPlainRecord(item)) continue;
    const {
      bbox,
      labelName,
      category_id: categoryId,
      image_id: imageId,
      id: annotationId,
      area,
      iscrowd,
      attributes,
      ...restFields
    } = item;
    // 跳过内部引用字段未使用的警告绑定。
    void imageId;
    void annotationId;
    void area;
    void iscrowd;
    if (!Array.isArray(bbox) || bbox.length !== 4) continue;
    const [rawX, rawY, rawW, rawH] = bbox;
    if (
      !isFiniteNumber(rawX) ||
      !isFiniteNumber(rawY) ||
      !isFiniteNumber(rawW) ||
      !isFiniteNumber(rawH) ||
      rawW <= 0 ||
      rawH <= 0
    ) {
      continue;
    }
    const x1 = Math.max(0, Math.min(imageSize.width, rawX * scaleX));
    const y1 = Math.max(0, Math.min(imageSize.height, rawY * scaleY));
    const x2 = Math.max(0, Math.min(imageSize.width, (rawX + rawW) * scaleX));
    const y2 = Math.max(0, Math.min(imageSize.height, (rawY + rawH) * scaleY));
    if (x1 >= x2 || y1 >= y2) continue;

    const mappedCategory =
      typeof categoryId === "number" || typeof categoryId === "string"
        ? categoryMap.get(categoryId)
        : undefined;
    const resolvedLabel =
      (typeof labelName === "string" && labelName.trim()) ||
      mappedCategory ||
      "";

    targets.push({
      label: resolvedLabel,
      bbox: [Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)],
      attributes: buildTargetAttributes(restFields, attributes),
      raw: item,
    });
  }
  return targets;
}

/** 将模型返回的 JSON（支持原模型输出及标准 COCO JSON）解析为可绘制的目标框及属性列表。 */
export function parseModelAnnotationTargets(
  output: string,
  imageSize: ImageDimensions = { width: 1280, height: 720 },
  grid?: number,
): ParsedAnnotationTarget[] {
  const parsed = parseSanitizedJson(output);
  if (
    isPlainRecord(parsed) &&
    Array.isArray(parsed.annotations) &&
    Array.isArray(parsed.images)
  ) {
    return parseCocoTargets(parsed, imageSize);
  }

  const objects = parsed !== undefined ? extractObjectArray(parsed) : [];
  if (!objects.length) return [];

  const maxX = grid ?? imageSize.width;
  const maxY = grid ?? imageSize.height;
  if (maxX <= 0 || maxY <= 0) return [];

  const targets: ParsedAnnotationTarget[] = [];
  for (const item of objects) {
    const {
      bbox,
      bbox_2d: bbox2d,
      box,
      labelName,
      label,
      category,
      name,
      attributes,
      ...restFields
    } = item;
    const rawCoords = bbox ?? bbox2d ?? box;
    if (!Array.isArray(rawCoords) || rawCoords.length !== 4) continue;
    const [rawX1, rawY1, rawX2, rawY2] = rawCoords;
    if (
      !isFiniteNumber(rawX1) ||
      !isFiniteNumber(rawY1) ||
      !isFiniteNumber(rawX2) ||
      !isFiniteNumber(rawY2)
    ) {
      continue;
    }

    // 当使用归一化网格（如 1000）或 0~1 比例坐标时，按实际图片尺寸还原为像素坐标。
    const isNormalizedUnit =
      grid === undefined &&
      rawX1 >= 0 &&
      rawY1 >= 0 &&
      rawX2 <= 1 &&
      rawY2 <= 1 &&
      rawX2 > rawX1 &&
      rawY2 > rawY1;
    const scaleX = grid
      ? imageSize.width / grid
      : isNormalizedUnit
        ? imageSize.width
        : 1;
    const scaleY = grid
      ? imageSize.height / grid
      : isNormalizedUnit
        ? imageSize.height
        : 1;

    const x1 = Math.max(0, Math.min(imageSize.width, rawX1 * scaleX));
    const y1 = Math.max(0, Math.min(imageSize.height, rawY1 * scaleY));
    const x2 = Math.max(0, Math.min(imageSize.width, rawX2 * scaleX));
    const y2 = Math.max(0, Math.min(imageSize.height, rawY2 * scaleY));
    // 过滤面积无效的退化矩形框，避免渲染零宽高伪框。
    if (x1 >= x2 || y1 >= y2) continue;

    const resolvedLabel = [labelName, label, category, name].find(
      (candidate): candidate is string =>
        typeof candidate === "string" && candidate.trim().length > 0,
    );

    targets.push({
      label: resolvedLabel?.trim() || "",
      bbox: [Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2)],
      attributes: buildTargetAttributes(restFields, attributes),
      raw: item,
    });
  }
  return targets;
}

/** 加载图片对象用于离屏 Canvas 绘制。 */
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });
}

/** 构造框上方/内部的简洁标签与属性摘要文字。 */
function buildTargetCaption(
  target: ParsedAnnotationTarget,
  index: number,
): string {
  const title = target.label || `#${index + 1}`;
  if (!target.attributes.length) return title;
  // 最多展示前 2 个核心属性，防止多框密集时文字溢出遮挡画面。
  const attrSummary = target.attributes
    .slice(0, 2)
    .map(([key, value]) => `${key}:${value}`)
    .join(" · ");
  return `${title} | ${attrSummary}`;
}

/**
 * 使用离屏 Canvas 在原始图片上绘制检测框、类别标签与属性文字，生成预览 DataURL。
 * 在无 Canvas 上下文或图片加载失败时安全回退为原始图片 URL。
 */
export async function renderAnnotatedImageDataUrl(
  imageUrl: string,
  targets: ParsedAnnotationTarget[],
  declaredSize?: ImageDimensions,
): Promise<string> {
  if (
    !targets.length ||
    typeof document === "undefined" ||
    typeof Image === "undefined"
  ) {
    return imageUrl;
  }
  try {
    const image = await loadImageElement(imageUrl);
    const width = image.naturalWidth || image.width || declaredSize?.width || 0;
    const height =
      image.naturalHeight || image.height || declaredSize?.height || 0;
    if (!width || !height) return imageUrl;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return imageUrl;

    context.drawImage(image, 0, 0, width, height);

    // 若声明尺寸与图片真实宽高不一致，按真实比例换算像素框位置。
    const ratioX =
      declaredSize?.width && declaredSize.width !== width
        ? width / declaredSize.width
        : 1;
    const ratioY =
      declaredSize?.height && declaredSize.height !== height
        ? height / declaredSize.height
        : 1;

    const strokeWidth = Math.max(2, Math.round(Math.min(width, height) / 280));
    const fontSize = Math.max(12, Math.round(Math.min(width, height) / 42));
    context.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.textBaseline = "top";

    targets.forEach((target, index) => {
      const color = BOX_PALETTE[index % BOX_PALETTE.length];
      const [bx1, by1, bx2, by2] = target.bbox;
      const x = Math.round(bx1 * ratioX);
      const y = Math.round(by1 * ratioY);
      const boxWidth = Math.max(4, Math.round((bx2 - bx1) * ratioX));
      const boxHeight = Math.max(4, Math.round((by2 - by1) * ratioY));

      context.strokeStyle = color;
      context.lineWidth = strokeWidth;
      context.strokeRect(x, y, boxWidth, boxHeight);

      // 填充轻微半透明框底色，强化目标区域边界可读性。
      context.save();
      context.globalAlpha = 0.12;
      context.fillStyle = color;
      context.fillRect(x, y, boxWidth, boxHeight);
      context.restore();

      const caption = buildTargetCaption(target, index);
      const textPaddingX = 6;
      const textPaddingY = 4;
      const measured = context.measureText(caption);
      const tagWidth = Math.min(
        width - x,
        Math.ceil(measured.width) + textPaddingX * 2,
      );
      const tagHeight = fontSize + textPaddingY * 2;
      // 优先置于框体上方；若接近顶部边缘则贴框内左上角绘制，避免被裁剪。
      const tagY = y >= tagHeight + 2 ? y - tagHeight : y;

      context.fillStyle = color;
      context.fillRect(x, tagY, Math.max(tagWidth, 24), tagHeight);
      context.fillStyle = "#ffffff";
      context.fillText(
        caption,
        x + textPaddingX,
        tagY + textPaddingY,
        Math.max(12, width - x - textPaddingX * 2),
      );
    });

    return canvas.toDataURL("image/png");
  } catch {
    return imageUrl;
  }
}

/** 格式化 JSON 文本；当输出为非 JSON 纯文本时保留原始内容。 */
export function formatJsonOutput(raw: string): string {
  const trimmed = unwrapMarkdownJson(raw);
  if (!trimmed) return "";
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return raw.trim();
  }
}

/** 提取单行紧凑 JSON 摘要，便于在表格列中快速预览。 */
export function summarizeJsonOutput(raw: string, maxLength = 120): string {
  const formatted = formatJsonOutput(raw).replace(/\s+/g, " ").trim();
  if (!formatted) return "-";
  if (formatted.length <= maxLength) return formatted;
  return `${formatted.slice(0, maxLength)}...`;
}

/**
 * 按模型返回的 JSON 对象数组动态提取列与扁平化行数据，
 * 将嵌套的 `attributes` 键提升为独立列以便在详情弹窗表格中直观查看。
 */
export function buildDynamicJsonTable(raw: string): DynamicJsonTableData {
  const objects = parseRawJsonObjects(raw);
  if (!objects.length) {
    return { columns: [], rows: [] };
  }

  const orderedKeys: string[] = [];
  const keySet = new Set<string>();
  const registerKey = (key: string) => {
    if (!keySet.has(key)) {
      keySet.add(key);
      orderedKeys.push(key);
    }
  };

  const normalizedRows = objects.map((item, rowIndex) => {
    const flatRow: Record<string, string | number> = {
      __rowIndex: rowIndex + 1,
    };
    for (const [key, value] of Object.entries(item)) {
      if (key === "attributes" && isPlainRecord(value)) {
        for (const [attrKey, attrValue] of Object.entries(value)) {
          const columnKey = `attr_${attrKey}`;
          registerKey(columnKey);
          flatRow[columnKey] =
            attrValue == null ? "-" : stringifyAttributeValue(attrValue);
        }
        continue;
      }
      registerKey(key);
      flatRow[key] = value == null ? "-" : stringifyAttributeValue(value);
    }
    return flatRow;
  });

  const columns = orderedKeys.map((key) => ({
    key,
    dataIndex: key,
    title: key.startsWith("attr_") ? `${key.slice(5)} (属性)` : key,
  }));

  return { columns, rows: normalizedRows };
}

/** 格式化耗时显示文本（低于 1000ms 显示 ms，以上显示 s）。 */
export function formatElapsedDisplay(elapsedMs: number | null): string {
  if (elapsedMs === null || !Number.isFinite(elapsedMs)) return "-";
  if (elapsedMs < 1000) return `${Math.round(elapsedMs)} ms`;
  return `${(elapsedMs / 1000).toFixed(2)} s`;
}

/** 格式化本地图片字节大小为易读文本。 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** 按 RFC 4180 转义 CSV 单元格，包含逗号、双引号或换行符时加双引号包裹。 */
function escapeCsvCell(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * 将测试结果导出为带 UTF-8 BOM 的 CSV 文本（适配 Excel 直接打开）。
 * 按要求将「提示词」置于「序号」前一列，标注信息列输出标准 COCO JSON。
 */
export function buildModelTestCsv(rows: readonly ModelTestTableRow[]): string {
  const header = [
    "提示词",
    "序号",
    "模型名称",
    "图片名称",
    "标注信息（json）",
    "耗时",
  ];
  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((row, index) =>
      [
        row.prompt,
        String(index + 1),
        row.modelName,
        row.filePath,
        row.annotationJson,
        row.elapsedMsDisplay,
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
