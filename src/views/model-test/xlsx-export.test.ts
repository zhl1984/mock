import { describe, expect, it } from "vitest";
import { buildModelTestXlsx, loadImageForXlsx } from "./xlsx-export";

interface ParsedZipFile {
  name: string;
  data: Uint8Array;
}

/** 解析未压缩 ZIP 字节流以验证 OOXML 文件目录、XML 内容与图片媒体写入结果。 */
function parseStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8");
  const files = new Map<string, Uint8Array>();
  let offset = 0;

  while (offset + 4 <= bytes.length) {
    const signature = view.getUint32(offset, true);
    if (signature !== 0x04034b50) break;
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const data = bytes.subarray(dataStart, dataStart + compressedSize);
    files.set(name, data);
    offset = dataStart + compressedSize;
  }

  return files;
}

describe("model-test xlsx export", () => {
  it("生成合法 XLSX 归档并在 C/D 列精确嵌入原始图与带标注框图片", async () => {
    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const originalImage = {
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      ext: "jpeg" as const,
      width: 1280,
      height: 720,
    };
    const annotatedImage = await loadImageForXlsx(tinyPngDataUrl, true);
    expect(annotatedImage?.ext).toBe("png");

    const coco = JSON.stringify({
      images: [{ id: 1, file_name: "gate.png", width: 1280, height: 720 }],
      annotations: [
        {
          id: 1,
          image_id: 1,
          category_id: 1,
          labelName: "人体1",
          bbox: [100, 120, 200, 300],
          area: 60000,
          iscrowd: 0,
        },
      ],
      categories: [{ id: 1, name: "人体" }],
    });

    const xlsx = buildModelTestXlsx([
      {
        prompt: '请标注图中<主体> & 输出"JSON"',
        index: 1,
        originalImage,
        annotatedImage,
        annotationJson: coco,
        elapsedMsDisplay: "5.12 s",
      },
    ]);

    // 验证 ZIP 本地头与中央目录结束标识（EOCD）。
    expect(xlsx[0]).toBe(0x50);
    expect(xlsx[1]).toBe(0x4b);
    expect(xlsx[2]).toBe(0x03);
    expect(xlsx[3]).toBe(0x04);
    expect(xlsx[xlsx.length - 22]).toBe(0x50);
    expect(xlsx[xlsx.length - 21]).toBe(0x4b);
    expect(xlsx[xlsx.length - 20]).toBe(0x05);
    expect(xlsx[xlsx.length - 19]).toBe(0x06);

    const files = parseStoredZip(xlsx);
    const expectedEntries: Array<ParsedZipFile["name"]> = [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/_rels/sheet1.xml.rels",
      "xl/drawings/drawing1.xml",
      "xl/drawings/_rels/drawing1.xml.rels",
      "xl/media/image1.jpeg",
      "xl/media/image2.png",
    ];
    for (const entryName of expectedEntries) {
      expect(files.has(entryName)).toBe(true);
    }

    const decoder = new TextDecoder("utf-8");
    const sheetXml = decoder.decode(files.get("xl/worksheets/sheet1.xml")!);
    expect(sheetXml).toContain("提示词");
    expect(sheetXml).toContain("序号");
    expect(sheetXml).toContain("文件原始图片");
    expect(sheetXml).toContain("文件标注后图片（带框和属性）");
    expect(sheetXml).toContain("标注信息（json）");
    expect(sheetXml).toContain("耗时");
    expect(sheetXml).toContain(
      "请标注图中&lt;主体&gt; &amp; 输出&quot;JSON&quot;",
    );
    expect(sheetXml).toContain("&quot;images&quot;:");
    expect(sheetXml).toContain("5.12 s");
    expect(sheetXml).toContain('<drawing r:id="rId1"/>');

    const drawingXml = decoder.decode(files.get("xl/drawings/drawing1.xml")!);
    // 列索引 2（C 列）为原始图片，列索引 3（D 列）为标注图，行索引均为 1（数据第 1 行）。
    expect(drawingXml).toContain("<xdr:col>2</xdr:col><xdr:colOff>");
    expect(drawingXml).toContain("<xdr:col>3</xdr:col><xdr:colOff>");
    expect(drawingXml).toContain("<xdr:row>1</xdr:row>");
    expect(files.get("xl/media/image1.jpeg")).toEqual(originalImage.bytes);
    expect(files.get("xl/media/image2.png")).toEqual(annotatedImage!.bytes);
  });
});
