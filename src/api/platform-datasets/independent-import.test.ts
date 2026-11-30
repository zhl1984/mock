// @vitest-environment node
import { describe, expect, it } from "vitest";
import { packOriginalFiles } from "./download";
import { readImportFiles } from "./import-files";
import { prepareImport, type ImportFormat } from "./prepare-import";

/** Run the independent parser with small synthetic inputs. */
async function run(format: ImportFormat, files: File[]) {
  return prepareImport(
    { name: "导入验证", description: "", format, files },
    "测试数据",
    "浏览器导入",
  );
}

const image = new File([Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)], "a.jpg");

describe("independent platform import", () => {
  it.each([
    ["text", [new File(["one\ntwo"], "records.txt")], "text", 2],
    ["images", [image], "image", 1],
    ["audio", [new File(["RIFF0000WAVE"], "clip.wav")], "audio", 1],
    ["video", [new File(["0000ftypisom"], "clip.mp4")], "video", 1],
    [
      "pairs",
      [
        new File(
          [JSON.stringify({ text: "道路", files: ["a.jpg"] })],
          "pairs.jsonl",
        ),
        image,
      ],
      "multimodal",
      1,
    ],
    ["other", [new File(["opaque payload"], "device.bin")], "other", 1],
  ] as const)(
    "prepends the initial snapshot for %s",
    async (format, files, modality, count) => {
      const { dataset, assets } = await run(format, [...files]);
      expect(dataset).toMatchObject({
        ownerId: "platform",
        modality,
        sampleCount: count,
      });
      expect(dataset.versions[0]).toMatchObject({ id: "v1", reason: "import" });
      expect(dataset.versions[0].samples).toHaveLength(count);
      expect(
        Object.values(assets).every((url) => /^data:.*;base64,/.test(url)),
      ).toBe(true);
    },
  );

  it("publishes imported COCO results with the correct image reference", async () => {
    const manifest = {
      images: [{ id: 7, file_name: "a.jpg" }],
      annotations: [{ image_id: 7, category_id: 1 }],
      categories: [{ id: 1, name: "car" }],
    };
    const { dataset } = await run("coco", [
      image,
      new File([JSON.stringify(manifest)], "labels.json"),
    ]);
    expect(dataset.versions[0].annotations).toEqual([
      {
        sampleId: "7",
        source: "coco",
        version: "1",
        result: {
          annotations: manifest.annotations,
          categories: manifest.categories,
        },
      },
    ]);
  });

  it("associates YOLO annotations with the matching image", async () => {
    const { dataset } = await run("yolo", [
      image,
      new File(["0 0.5 0.5 0.1 0.2"], "a.txt"),
    ]);
    expect(dataset.versions[0].annotations[0]).toMatchObject({
      source: "yolo",
      sampleId: "a.jpg",
      result: { objects: [{ category: 0 }] },
    });
  });

  it("reports an unmatched pairing without accepting a broken dataset", async () => {
    await expect(
      run("pairs", [
        new File(['{"text":"道路","files":["missing.jpg"]}'], "pairs.jsonl"),
      ]),
    ).rejects.toThrow("missing.jpg");
  });

  it("downloads original bytes in a ZIP that can be read again", async () => {
    const { dataset, assets } = await run("text", [
      new File(["原始数据"], "项目.txt"),
    ]);
    const archive = await packOriginalFiles(
      { assets, datasets: [dataset] },
      dataset.current.samples[0].files,
    );
    const [entry] = await readImportFiles([
      new File([archive], "originals.zip"),
    ]);
    expect(entry.path).toBe("项目.txt");
    expect(new TextDecoder().decode(entry.bytes)).toBe("原始数据");
  });
});
