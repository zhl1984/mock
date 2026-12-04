import { describe, expect, it } from "vitest";
import { getDatasetCatalogMock } from "@/api/dataset-catalog";
import { filterDatasetCatalog } from "@/views/dataset/utils";

describe("数据集目录筛选", () => {
  it("按类型、归属及忽略大小写的 ID 共同筛选", () => {
    const rows = filterDatasetCatalog(
      getDatasetCatalogMock(),
      "img-0001",
      "image",
      "示例商户 A",
    );
    expect(rows.map((row) => row.id)).toEqual(["IMG-0001"]);
    expect(
      filterDatasetCatalog(
        getDatasetCatalogMock(),
        "img-0001",
        "image",
        "示例商户 B",
      ),
    ).toEqual([]);
  });

  it("清空筛选后恢复全部数据且按名称匹配", () => {
    const records = getDatasetCatalogMock();
    expect(filterDatasetCatalog(records, "", "", "")).toHaveLength(8);
    expect(filterDatasetCatalog(records, "图文检索", "", "")[0]?.id).toBe(
      "TEXT-0001",
    );
  });
});
