/** Decode the common uncompressed little-endian, monochrome DICOM preview. */
export function dicomPixels(buffer: ArrayBuffer): ImageData {
  const view = new DataView(buffer);
  const decode = new TextDecoder();
  const bytes = new Uint8Array(buffer);
  if (decode.decode(bytes.subarray(128, 132)) !== "DICM")
    throw new Error("DICOM preamble");
  let offset = 132,
    rows = 0,
    columns = 0,
    bits = 0,
    signed = false,
    invert = false,
    samples = 1;
  let explicit = true;
  while (offset + 8 <= bytes.length) {
    const group = view.getUint16(offset, true),
      tag = view.getUint16(offset + 2, true);
    const vr = decode.decode(bytes.subarray(offset + 4, offset + 6));
    const usesVr = group === 2 || explicit;
    const wide =
      usesVr &&
      [
        "OB",
        "OD",
        "OF",
        "OL",
        "OV",
        "OW",
        "SQ",
        "UC",
        "UN",
        "UR",
        "UT",
      ].includes(vr);
    if (wide && offset + 12 > bytes.length) break;
    const start = offset + (wide ? 12 : 8);
    const size = !usesVr
      ? view.getUint32(offset + 4, true)
      : wide
        ? view.getUint32(offset + 8, true)
        : view.getUint16(offset + 6, true);
    if (start + size > bytes.length) throw new Error("DICOM tag length");
    if (group === 2 && tag === 0x10) {
      const syntax = decode
        .decode(bytes.subarray(start, start + size))
        .replaceAll("\0", "")
        .trim();
      if (syntax !== "1.2.840.10008.1.2" && syntax !== "1.2.840.10008.1.2.1")
        throw new Error("DICOM transfer syntax");
      explicit = syntax.endsWith(".1");
    }
    if (group === 0x28 && size >= 2) {
      const value = view.getUint16(start, true);
      if (tag === 0x10) rows = value;
      if (tag === 0x11) columns = value;
      if (tag === 0x100) bits = value;
      if (tag === 0x103) signed = value === 1;
      if (tag === 2) samples = value;
      if (tag === 4)
        invert =
          decode.decode(bytes.subarray(start, start + size)).trim() ===
          "MONOCHROME1";
    }
    if (group === 0x7fe0 && tag === 0x10) {
      const count = rows * columns,
        stride = bits / 8;
      if (
        !count ||
        count > 4_194_304 ||
        samples !== 1 ||
        ![1, 2].includes(stride) ||
        size < count * stride
      )
        throw new Error("DICOM pixel layout");
      const read = (index: number) =>
        stride === 1
          ? signed
            ? view.getInt8(start + index)
            : view.getUint8(start + index)
          : signed
            ? view.getInt16(start + index * 2, true)
            : view.getUint16(start + index * 2, true);
      let min = Infinity,
        max = -Infinity;
      for (let i = 0; i < count; i += 1) {
        const value = read(i);
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
      const result = new ImageData(columns, rows);
      for (let i = 0; i < count; i += 1) {
        const gray = Math.round(((read(i) - min) * 255) / (max - min || 1));
        const shade = invert ? 255 - gray : gray;
        const pixel = i * 4;
        result.data[pixel] = shade;
        result.data[pixel + 1] = shade;
        result.data[pixel + 2] = shade;
        result.data[pixel + 3] = 255;
      }
      return result;
    }
    offset = start + size;
  }
  throw new Error("DICOM pixel data");
}

/** Project actual point data from standard KITTI/nuScenes binary or PCD ASCII/binary. */
export function pointCoordinates(
  buffer: ArrayBuffer,
  path: string,
): number[][] {
  const points: number[][] = [];
  const view = new DataView(buffer);
  if (!/\.pcd$/i.test(path)) {
    const stride = /\.pcd\.bin$/i.test(path) ? 20 : 16;
    for (
      let offset = 0,
        skip = Math.max(1, Math.floor(buffer.byteLength / stride / 18000));
      offset + stride <= buffer.byteLength;
      offset += stride * skip
    )
      points.push([
        view.getFloat32(offset, true),
        view.getFloat32(offset + 4, true),
      ]);
  } else {
    const decode = new TextDecoder();
    const header = decode.decode(
      new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 4096)),
    );
    const data = /^DATA (ascii|binary)\r?\n/m.exec(header);
    const fields = /^FIELDS (.+)$/m.exec(header)?.[1].trim().split(/\s+/) ?? [];
    const sizes =
      /^SIZE (.+)$/m.exec(header)?.[1].trim().split(/\s+/).map(Number) ?? [];
    const counts =
      /^COUNT (.+)$/m.exec(header)?.[1].trim().split(/\s+/).map(Number) ??
      fields.map(() => 1);
    const x = fields.indexOf("x"),
      y = fields.indexOf("y");
    if (
      !data ||
      x < 0 ||
      y < 0 ||
      sizes.length !== fields.length ||
      counts.length !== fields.length ||
      sizes.some((size) => !size) ||
      counts.some((count) => !count)
    )
      throw new Error("PCD fields");
    const offset = new TextEncoder().encode(
      header.slice(0, data.index + data[0].length),
    ).length;
    if (data[1] === "ascii") {
      const xIndex = counts.slice(0, x).reduce((sum, value) => sum + value, 0),
        yIndex = counts.slice(0, y).reduce((sum, value) => sum + value, 0);
      const rows = decode.decode(new Uint8Array(buffer, offset)).split(/\r?\n/);
      for (
        let row = 0, skip = Math.max(1, Math.floor(rows.length / 18000));
        row < rows.length;
        row += skip
      ) {
        const values = rows[row].trim().split(/\s+/);
        if (values.length > Math.max(xIndex, yIndex))
          points.push([Number(values[xIndex]), Number(values[yIndex])]);
      }
    } else {
      const widths = sizes.map((size, index) => size * counts[index]);
      const stride = widths.reduce((sum, value) => sum + value, 0);
      const xOffset = widths.slice(0, x).reduce((sum, value) => sum + value, 0),
        yOffset = widths.slice(0, y).reduce((sum, value) => sum + value, 0);
      if (sizes[x] !== 4 || sizes[y] !== 4) throw new Error("PCD float size");
      for (
        let pos = offset,
          skip = Math.max(
            1,
            Math.floor((buffer.byteLength - offset) / stride / 18000),
          );
        pos + stride <= buffer.byteLength;
        pos += stride * skip
      )
        points.push([
          view.getFloat32(pos + xOffset, true),
          view.getFloat32(pos + yOffset, true),
        ]);
    }
  }
  return points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
}

/** Render an orthographic point-cloud preview fitted to its actual bounds. */
export function drawPointCloud(
  canvas: HTMLCanvasElement,
  points: number[][],
): void {
  if (!points.length) throw new Error("Empty point cloud");
  canvas.width = 720;
  canvas.height = 480;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  let lowX = Infinity,
    highX = -Infinity,
    lowY = Infinity,
    highY = -Infinity;
  for (const [x, y] of points) {
    lowX = Math.min(lowX, x);
    highX = Math.max(highX, x);
    lowY = Math.min(lowY, y);
    highY = Math.max(highY, y);
  }
  const scale = Math.min(680 / (highX - lowX || 1), 440 / (highY - lowY || 1));
  context.fillStyle = "#101820";
  context.fillRect(0, 0, 720, 480);
  const xOrigin = (highX + lowX) / 2,
    yOrigin = (highY + lowY) / 2;
  context.fillStyle = "#8edac9";
  for (const [x, y] of points)
    context.fillRect(
      360 + (x - xOrigin) * scale,
      240 - (y - yOrigin) * scale,
      2,
      2,
    );
}
