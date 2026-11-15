import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: httpMock,
}));
vi.mock("@/router", () => ({ toLogin: vi.fn() }));

import { getMerchantListApi, resetMerchantPasswordApi } from "@/api/merchant";

const merchant = {
  id: 7,
  merchantName: "测试商户",
  expireDate: "2026-10-08",
  contact: "联系人",
  contactWay: "13800138000",
  loginName: "merchant",
  loginPassword: null,
};

function success<T>(data: T, code: string | number = "0") {
  return { data: { code, message: "success", data } };
}

beforeEach(() => {
  Object.values(httpMock).forEach((mock) => mock.mockReset());
});

describe("商户列表 API", () => {
  it.each([undefined, true, false])(
    "透传分页、关键词和日期排序参数 %j",
    async (ascSort) => {
      const query = {
        pageNo: 1,
        pageSize: 10,
        keyword: "测试",
        ...(ascSort === undefined
          ? {}
          : { sortField: "expireDate" as const, ascSort }),
      };
      httpMock.get.mockResolvedValueOnce(
        success({ pageNo: 1, pageSize: 10, total: 1, list: [merchant] }),
      );

      await expect(getMerchantListApi(query)).resolves.toEqual({
        pageNo: 1,
        pageSize: 10,
        total: 1,
        list: [merchant],
      });
      expect(httpMock.get).toHaveBeenCalledWith("/merchants", {
        params: query,
      });
    },
  );
});

describe("商户密码重置 API", () => {
  it.each(["0", 0])("业务码 %j 且 data=null 时成功", async (code) => {
    httpMock.patch.mockResolvedValueOnce(success(null, code));

    await expect(resetMerchantPasswordApi(7)).resolves.toBeUndefined();
    expect(httpMock.patch).toHaveBeenCalledWith(
      "/merchants/7/password/reset",
      {},
    );
  });

  it("业务失败时优先抛出后端消息", async () => {
    httpMock.patch.mockResolvedValueOnce({
      data: { code: "1", message: "商户不存在或已删除", data: null },
    });

    await expect(resetMerchantPasswordApi(7)).rejects.toThrow(
      "商户不存在或已删除",
    );
  });
});
