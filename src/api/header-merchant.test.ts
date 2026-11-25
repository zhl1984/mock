import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/api/http", () => ({ default: http }));
vi.mock("ant-design-vue", () => ({ message: { error: vi.fn() } }));
import { getSwitchableAccountsApi, switchAccountApi } from "./header-merchant";

const account = {
  userId: 101,
  merchantId: 21,
  merchantName: "商户 A",
  userName: "张三",
  loginName: "user-a",
};
/** 生成真实接口业务包装，包含允许为空的 data。 */
function response(data: unknown, code: string | number = "0") {
  return { data: { code, message: "接口消息", data } };
}
beforeEach(() => vi.resetAllMocks());

describe("头部多商户 API", () => {
  it("转换展示字段并提交服务端分页与 trim 后的关键词", async () => {
    http.get.mockResolvedValue(
      response({
        currentAccount: account,
        accountPage: { pageNo: 2, pageSize: 10, total: 11, list: [account] },
      }),
    );
    const result = await getSwitchableAccountsApi({
      pageNo: 2,
      pageSize: 10,
      keyword: " 商户 ",
    });
    expect(http.get).toHaveBeenCalledWith("/auth/switchable-accounts", {
      params: { pageNo: 2, pageSize: 10, keyword: "商户" },
      redirectOnNotFound: false,
    });
    expect(result.currentAccount).toEqual({
      userId: 101,
      merchantId: 21,
      name: "商户 A",
      contact: "张三",
      loginName: "user-a",
    });
    expect(result.list).toEqual([result.currentAccount]);
    expect(result.total).toBe(11);
  });
  it("成功分页列表为空时安全返回空数组", async () => {
    http.get.mockResolvedValue(
      response({
        currentAccount: account,
        accountPage: { pageNo: 1, pageSize: 10, total: 0, list: null },
      }),
    );
    expect(
      (await getSwitchableAccountsApi({ pageNo: 1, pageSize: 10 })).list,
    ).toEqual([]);
  });
  it("业务失败不能读取 data，优先返回业务消息", async () => {
    http.get.mockResolvedValue(response(null, "100001"));
    await expect(
      getSwitchableAccountsApi({ pageNo: 1, pageSize: 10 }),
    ).rejects.toThrow("接口消息");
  });
  it("成功但缺失分页数据时拒绝畸形响应", async () => {
    http.get.mockResolvedValue(response(null));
    await expect(
      getSwitchableAccountsApi({ pageNo: 1, pageSize: 10 }),
    ).rejects.toThrow();
  });
  it.each(["0", 0])(
    "切换业务码 %j、data=null 时成功，仅提交目标用户 ID",
    async (code) => {
      http.post.mockResolvedValue(response(null, code));
      await expect(switchAccountApi(305)).resolves.toBeUndefined();
      expect(http.post).toHaveBeenCalledWith(
        "/auth/switch-account",
        { targetUserId: 305 },
        { redirectOnNotFound: false },
      );
    },
  );
  it("切换业务失败向调用方抛出消息", async () => {
    http.post.mockResolvedValue(response(null, "100103"));
    await expect(switchAccountApi(305)).rejects.toThrow("接口消息");
  });
});
