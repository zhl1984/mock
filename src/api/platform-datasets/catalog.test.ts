import { describe, expect, it } from "vitest";
import {
  appendVersion,
  classifyModalities,
  queryCatalog,
  type CatalogDataset,
} from "./catalog";
import { parseCsv, parsePairs } from "./import-files";

const dataset: CatalogDataset = {
  id: "ds-1",
  name: "城市道路",
  ownerId: "merchant-1",
  ownerName: "示例商户甲",
  modality: "image",
  businessType: "2D图像",
  format: "PNG",
  source: "上传",
  description: "",
  sampleCount: 0,
  updatedAt: "2026-11-18T00:00:00Z",
  versions: [],
  current: { samples: [], annotations: [] },
};

describe("platform dataset catalog", () => {
  it("filters by owner, ID or name and paginates by most recently updated", () => {
    const second = {
      ...dataset,
      id: "ds-2",
      updatedAt: "2026-11-19T00:00:00Z",
    };
    const platform = { ...dataset, id: "ds-3", ownerId: "platform" };
    expect(
      queryCatalog([dataset, second, platform], {
        ownerId: "merchant-1",
        keyword: "道路",
        page: 1,
        pageSize: 1,
      }).items,
    ).toEqual([second]);
    expect(
      queryCatalog([dataset, second, platform], {
        keyword: "DS-3",
        page: 1,
        pageSize: 10,
      }).items,
    ).toEqual([platform]);
  });

  it("records import, sample and publication snapshots once per event", () => {
    const imported = appendVersion(
      dataset,
      "i-1",
      "import",
      dataset.current,
      dataset.updatedAt,
    );
    const changed = appendVersion(
      imported,
      "i-2",
      "samples",
      {
        ...imported.current,
        samples: [{ id: "s1", name: "frame.png", files: [] }],
      },
      dataset.updatedAt,
    );
    const published = appendVersion(
      changed,
      "a-1",
      "annotation",
      {
        ...changed.current,
        annotations: [
          {
            sampleId: "s1",
            source: "coco",
            version: "1",
            result: { boxes: [] },
          },
        ],
      },
      dataset.updatedAt,
    );
    expect(
      published.versions.map(({ reason, samples, annotations }) => [
        reason,
        samples.length,
        annotations.length,
      ]),
    ).toEqual([
      ["annotation", 1, 1],
      ["samples", 1, 0],
      ["import", 0, 0],
    ]);
    expect(
      appendVersion(
        published,
        "a-1",
        "annotation",
        published.current,
        dataset.updatedAt,
      ),
    ).toBe(published);
  });

  it("classifies point-only data as other and combinations as multimodal", () => {
    expect(classifyModalities([["other"]])).toBe("other");
    expect(classifyModalities([["other", "image"]])).toBe("multimodal");
    expect(classifyModalities([["image"], ["image"]])).toBe("image");
  });

  it("preserves CSV quoted records and checks each paired asset", () => {
    expect(parseCsv('id,text\r\n1,"a,b\nc"\r\n')).toEqual([
      ["id", "text"],
      ["1", "a,b\nc"],
    ]);
    const input = '{"text":"一辆车","files":["images/a.jpg"]}';
    expect(parsePairs(input, new Set(["images/a.jpg"]))[0].text).toBe("一辆车");
    expect(() => parsePairs(input, new Set())).toThrow("images/a.jpg");
  });
});
