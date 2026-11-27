import { describe, expect, it } from "vitest";
import { getModelConfigPageApi } from "./model-config";

describe("本地模型筛选", () => {
  it("先按关键字和两个自迭代开关筛选，再分页", async () => {
    const params = {
      keyword: "模型",
      selfIterationSupported: true,
      selfIterationEnabled: false,
      pageSize: 2,
    };
    const first = await getModelConfigPageApi(params);
    const second = await getModelConfigPageApi({ ...params, pageNo: 2 });
    expect(second.total).toBe(first.total);
    expect(second.list).toHaveLength(2);
    expect(
      first.list.some((row) =>
        second.list.some((next) => next.modelId === row.modelId),
      ),
    ).toBe(false);
    expect(
      [...first.list, ...second.list].every(
        (row) => row.selfIterationSupported && !row.selfIterationEnabled,
      ),
    ).toBe(true);
    expect(
      await getModelConfigPageApi({ ...params, keyword: "不存在的模型名" }),
    ).toMatchObject({ total: 0, list: [] });
  });
});
