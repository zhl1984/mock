export interface XlsxEmbeddedImage {
  bytes: Uint8Array;
  ext: "png" | "jpeg";
  width: number;
  height: number;
}

export interface ModelTestXlsxRow {
  prompt: string;
  index: number;
  originalImage?: XlsxEmbeddedImage;
  annotatedImage?: XlsxEmbeddedImage;
  annotationJson: string;
  elapsedMsDisplay: string;
}

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

interface DrawingPlacement {
  relId: string;
  picId: number;
  name: string;
  col: number;
  row: number;
  cx: number;
  cy: number;
}

const EMU_PER_PX = 9525;
const MAX_DRAW_WIDTH_PX = 180;
const MAX_DRAW_HEIGHT_PX = 140;
const CELL_OFFSET_EMU = 6 * EMU_PER_PX;
const EXCEL_CELL_MAX_CHARS = 32760;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let value = i;
    for (let bit = 0; bit < 8; bit++) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

/** 计算标准 IEEE 802.3 CRC-32 校验值，供 ZIP Store 条目头复用。 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = (CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8)) >>> 0;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** 清理 XML 1.0 非法控制字符并转义标签保留字，防止生成损坏工作表。 */
export function escapeXml(text: string): string {
  // 按 Excel 单单元格上限截断超长文本，避免打开工作簿时报错。
  const safe =
    text.length > EXCEL_CELL_MAX_CHARS
      ? text.slice(0, EXCEL_CELL_MAX_CHARS)
      : text;
  let result = "";
  for (let i = 0; i < safe.length; i++) {
    const code = safe.charCodeAt(i);
    if (
      code !== 0x09 &&
      code !== 0x0a &&
      code !== 0x0d &&
      (code < 0x20 || code === 0x7f)
    ) {
      continue;
    }
    const ch = safe[i]!;
    if (ch === "&") result += "&amp;";
    else if (ch === "<") result += "&lt;";
    else if (ch === ">") result += "&gt;";
    else if (ch === '"') result += "&quot;";
    else if (ch === "'") result += "&apos;";
    else result += ch;
  }
  return result;
}

/** 将 UTF-8 字符串编码为字节数组。 */
function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * 打包无压缩（Store，Method 0）ZIP 归档。
 * 设置 UTF-8 文件名标志位以确保跨平台 Excel / WPS 识别一致。
 */
export function buildZipArchive(
  entries: readonly ZipEntry[],
): Uint8Array<ArrayBuffer> {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.name);
    const checksum = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0x5421, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, size, true);
    localView.setUint32(22, size, true);
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x5421, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, size, true);
    centralView.setUint32(24, size, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);
  eocdView.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

/** 将 Base64 字符串解码为二进制字节数组。 */
function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 使用标准 DataURL 加载或降维缩放到 Excel 兼容的 PNG/JPEG 字节。 */
export async function loadImageForXlsx(
  url: string,
  preferPng: boolean,
): Promise<XlsxEmbeddedImage | undefined> {
  if (!url) return undefined;

  const hasCanvas2d =
    typeof document !== "undefined" &&
    typeof Image !== "undefined" &&
    !!document.createElement("canvas").getContext("2d");

  // 在无 Canvas 2D 渲染能力的环境（如 jsdom 单元测试）直接解码 PNG/JPEG DataURL，避免 Image.onload 永不触发。
  if (!hasCanvas2d) {
    const match = /^data:image\/(png|jpeg|jpg);base64,(.+)$/i.exec(url);
    if (!match?.[2]) return undefined;
    const ext = match[1]!.toLowerCase() === "png" ? "png" : "jpeg";
    return {
      bytes: decodeBase64(match[2]),
      ext,
      width: 480,
      height: 360,
    };
  }

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.crossOrigin = "anonymous";
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Image load failed"));
      element.src = url;
    });
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    if (!naturalWidth || !naturalHeight) return undefined;

    // 限制嵌入式缩略图长边上限（480px），兼顾 Excel 放大清晰度与文件体积。
    const scale = Math.min(1, 480 / Math.max(naturalWidth, naturalHeight));
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    if (!preferPng) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(image, 0, 0, width, height);

    const ext: "png" | "jpeg" = preferPng ? "png" : "jpeg";
    const mime = preferPng ? "image/png" : "image/jpeg";
    const dataUrl = canvas.toDataURL(mime, preferPng ? undefined : 0.88);
    const base64 = dataUrl.split(",")[1];
    if (!base64) return undefined;

    return {
      bytes: decodeBase64(base64),
      ext,
      width,
      height,
    };
  } catch {
    return undefined;
  }
}

/** 将图片原始尺寸等比缩放至单元格内展示尺寸，并换算为 EMU 单位。 */
function computeDrawingExtents(image: XlsxEmbeddedImage): {
  cx: number;
  cy: number;
} {
  const safeW = image.width > 0 ? image.width : MAX_DRAW_WIDTH_PX;
  const safeH = image.height > 0 ? image.height : MAX_DRAW_HEIGHT_PX;
  const scale = Math.min(MAX_DRAW_WIDTH_PX / safeW, MAX_DRAW_HEIGHT_PX / safeH);
  return {
    cx: Math.max(1, Math.round(safeW * scale * EMU_PER_PX)),
    cy: Math.max(1, Math.round(safeH * scale * EMU_PER_PX)),
  };
}

/** 构造 inlineStr 文本单元格 XML。 */
function inlineStringCell(
  cellRef: string,
  styleIndex: number,
  text: string,
): string {
  return `<c r="${cellRef}" t="inlineStr" s="${styleIndex}"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;
}

/** 生成最小合法样式表（含居中表头、换行正文与居中数值/短文本样式）。 */
function buildStylesXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<fonts count="2">',
    '<font><sz val="11"/><name val="Microsoft YaHei"/></font>',
    '<font><b/><sz val="11"/><name val="Microsoft YaHei"/></font>',
    "</fonts>",
    '<fills count="3">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF5F7FA"/></patternFill></fill>',
    "</fills>",
    '<borders count="1">',
    "<border><left/><right/><top/><bottom/><diagonal/></border>",
    "</borders>",
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="4">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    "</cellXfs>",
    "</styleSheet>",
  ].join("");
}

/** 生成 DrawingML 图形锚点 XML，将原图与标注图精确绑定到第 C、D 列对应行。 */
function buildDrawingXml(placements: readonly DrawingPlacement[]): string {
  const anchors = placements
    .map((item) =>
      [
        "<xdr:oneCellAnchor>",
        `<xdr:from><xdr:col>${item.col}</xdr:col><xdr:colOff>${CELL_OFFSET_EMU}</xdr:colOff><xdr:row>${item.row}</xdr:row><xdr:rowOff>${CELL_OFFSET_EMU}</xdr:rowOff></xdr:from>`,
        `<xdr:ext cx="${item.cx}" cy="${item.cy}"/>`,
        "<xdr:pic>",
        "<xdr:nvPicPr>",
        `<xdr:cNvPr id="${item.picId}" name="${escapeXml(item.name)}"/>`,
        '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>',
        "</xdr:nvPicPr>",
        "<xdr:blipFill>",
        `<a:blip r:embed="${item.relId}"/>`,
        "<a:stretch><a:fillRect/></a:stretch>",
        "</xdr:blipFill>",
        "<xdr:spPr>",
        `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${item.cx}" cy="${item.cy}"/></a:xfrm>`,
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>',
        "</xdr:spPr>",
        "</xdr:pic>",
        "<xdr:clientData/>",
        "</xdr:oneCellAnchor>",
      ].join(""),
    )
    .join("");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    anchors,
    "</xdr:wsDr>",
  ].join("");
}

/**
 * 构建包含内嵌图片的标准 Excel `.xlsx` 字节流（零第三方依赖）。
 * 列顺序：A 提示词、B 序号、C 文件原始图片、D 文件标注后图片（带框和属性）、E 标注信息（json）、F 耗时。
 */
export function buildModelTestXlsx(
  rows: readonly ModelTestXlsxRow[],
): Uint8Array<ArrayBuffer> {
  const mediaEntries: ZipEntry[] = [];
  const drawingRels: string[] = [];
  const placements: DrawingPlacement[] = [];
  const usedExtensions = new Set<"png" | "jpeg">();

  let imageCounter = 0;
  const registerImage = (
    image: XlsxEmbeddedImage,
    col: number,
    excelZeroBasedRow: number,
  ): void => {
    imageCounter += 1;
    const relId = `rId${imageCounter}`;
    const filename = `image${imageCounter}.${image.ext}`;
    usedExtensions.add(image.ext);
    mediaEntries.push({
      name: `xl/media/${filename}`,
      data: image.bytes,
    });
    drawingRels.push(
      `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${filename}"/>`,
    );
    const { cx, cy } = computeDrawingExtents(image);
    placements.push({
      relId,
      picId: imageCounter,
      name: filename,
      col,
      row: excelZeroBasedRow,
      cx,
      cy,
    });
  };

  const headers = [
    "提示词",
    "序号",
    "文件原始图片",
    "文件标注后图片（带框和属性）",
    "标注信息（json）",
    "耗时",
  ];
  const colLetters = ["A", "B", "C", "D", "E", "F"] as const;
  const headerXml = `<row r="1" ht="28" customHeight="1">${headers
    .map((label, idx) => inlineStringCell(`${colLetters[idx]}1`, 1, label))
    .join("")}</row>`;

  const dataRowsXml = rows
    .map((row, rowIndex) => {
      const excelRow = rowIndex + 2;
      const zeroBasedRow = rowIndex + 1;
      if (row.originalImage) {
        registerImage(row.originalImage, 2, zeroBasedRow);
      }
      if (row.annotatedImage) {
        registerImage(row.annotatedImage, 3, zeroBasedRow);
      }
      return [
        `<row r="${excelRow}" ht="116" customHeight="1">`,
        inlineStringCell(`A${excelRow}`, 2, row.prompt),
        `<c r="B${excelRow}" s="3"><v>${row.index}</v></c>`,
        `<c r="C${excelRow}" s="3"/>`,
        `<c r="D${excelRow}" s="3"/>`,
        inlineStringCell(`E${excelRow}`, 2, row.annotationJson),
        inlineStringCell(`F${excelRow}`, 3, row.elapsedMsDisplay),
        "</row>",
      ].join("");
    })
    .join("");

  const hasDrawings = placements.length > 0;

  const sheetXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    "<cols>",
    '<col min="1" max="1" width="44" customWidth="1"/>',
    '<col min="2" max="2" width="10" customWidth="1"/>',
    '<col min="3" max="3" width="28" customWidth="1"/>',
    '<col min="4" max="4" width="28" customWidth="1"/>',
    '<col min="5" max="5" width="56" customWidth="1"/>',
    '<col min="6" max="6" width="14" customWidth="1"/>',
    "</cols>",
    `<sheetData>${headerXml}${dataRowsXml}</sheetData>`,
    hasDrawings ? '<drawing r:id="rId1"/>' : "",
    "</worksheet>",
  ].join("");

  const imageDefaultTypes = Array.from(usedExtensions)
    .map(
      (ext) =>
        `<Default Extension="${ext}" ContentType="image/${ext === "png" ? "png" : "jpeg"}"/>`,
    )
    .join("");

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    imageDefaultTypes,
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    hasDrawings
      ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
      : "",
    "</Types>",
  ].join("");

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    "</Relationships>",
  ].join("");

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets><sheet name="模型测试结果" sheetId="1" r:id="rId1"/></sheets>',
    "</workbook>",
  ].join("");

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    "</Relationships>",
  ].join("");

  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: encodeUtf8(contentTypesXml) },
    { name: "_rels/.rels", data: encodeUtf8(rootRelsXml) },
    { name: "xl/workbook.xml", data: encodeUtf8(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", data: encodeUtf8(workbookRelsXml) },
    { name: "xl/styles.xml", data: encodeUtf8(buildStylesXml()) },
    { name: "xl/worksheets/sheet1.xml", data: encodeUtf8(sheetXml) },
  ];

  if (hasDrawings) {
    const sheetRelsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>',
      "</Relationships>",
    ].join("");
    const drawingRelsXml = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      drawingRels.join(""),
      "</Relationships>",
    ].join("");
    entries.push(
      {
        name: "xl/worksheets/_rels/sheet1.xml.rels",
        data: encodeUtf8(sheetRelsXml),
      },
      {
        name: "xl/drawings/drawing1.xml",
        data: encodeUtf8(buildDrawingXml(placements)),
      },
      {
        name: "xl/drawings/_rels/drawing1.xml.rels",
        data: encodeUtf8(drawingRelsXml),
      },
      ...mediaEntries,
    );
  }

  return buildZipArchive(entries);
}
