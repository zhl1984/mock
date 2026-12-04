import { describe, expect, it } from "vitest";
import {
  createDatasetCatalogMock,
  getDatasetCatalogMock,
} from "@/api/dataset-catalog";

describe("数据集目录模拟导入", () => {
  it("保存文件元信息并按格式映射类型，返回目录时可读取", () => {
    const initialCount = getDatasetCatalogMock().length;
    const created = createDatasetCatalogMock({
      name: "  测试导入  ",
      format: "coco",
      description: " 测试描述 ",
      sourceFileName: "sample.json",
    });
    expect(created).toMatchObject({
      name: "测试导入",
      type: "image",
      owner: "平台自有",
      sampleCount: 0,
      description: "测试描述",
      sourceFileName: "sample.json",
    });
    const records = getDatasetCatalogMock();
    expect(records).toHaveLength(initialCount + 1);
    expect(records[0]).toEqual(created);
    records[0]!.name = "已修改的快照";
    expect(getDatasetCatalogMock()[0]?.name).toBe("测试导入");
  });
});
