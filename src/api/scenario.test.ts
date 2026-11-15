import { beforeEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";

const requests = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: requests,
}));

import {
  createScenarioApi,
  deleteScenarioApi,
  getScenarioListApi,
} from "@/api/scenario";

const sceneDto = {
  id: 7,
  sceneName: "医学影像",
  description: null,
  createdAt: "2026-11-03T09:00:00+08:00",
};

/** 模拟 Axios 外壳和后端业务包装，不省略业务码。 */
function success(data: unknown) {
  return { data: { code: "0", message: "success", data } };
}

beforeEach(() => vi.resetAllMocks());

describe("业务场景接口", () => {
  it("将新列表协议转换为稳定业务模型，不附加页面统计字段", async () => {
    requests.get.mockResolvedValueOnce(
      success({ pageNo: 1, pageSize: 1000, total: 1, list: [sceneDto] }),
    );
    await expect(
      getScenarioListApi({ page: 1, pageSize: 1000 }),
    ).resolves.toEqual({
      page: 1,
      pageSize: 1000,
      total: 1,
      list: [
        {
          id: 7,
          name: "医学影像",
          description: "",
          createdAt: "2026-11-03T09:00:00+08:00",
        },
      ],
    });
    expect(requests.get).toHaveBeenCalledWith("/business-scenes", {
      params: { pageNo: 1, pageSize: 1000 },
      redirectOnNotFound: false,
    });
  });

  it("转换新增参数并清理首尾空白", async () => {
    requests.post.mockResolvedValueOnce(
      success({ ...sceneDto, description: "CT" }),
    );
    await expect(
      createScenarioApi({ name: " 医学影像 ", description: " CT " }),
    ).resolves.toMatchObject({ id: 7, name: "医学影像", description: "CT" });
    expect(requests.post).toHaveBeenCalledWith(
      "/business-scenes",
      { sceneName: "医学影像", description: "CT" },
      { redirectOnNotFound: false },
    );
  });

  it("空白名称不得发送创建请求", async () => {
    await expect(
      createScenarioApi({ name: "  ", description: "" }),
    ).rejects.toThrow();
    expect(requests.post).not.toHaveBeenCalled();
  });

  it("删除接受成功业务码和空 data", async () => {
    requests.delete.mockResolvedValueOnce({ data: { code: 0, data: null } });
    await expect(deleteScenarioApi(7)).resolves.toBeUndefined();
    expect(requests.delete).toHaveBeenCalledWith("/business-scenes/7", {
      redirectOnNotFound: false,
    });
  });

  it.each([
    [
      {
        message: "外层错误",
        data: { code: "400", message: "名称重复", data: null },
      },
      "名称重复",
    ],
    [{ message: "外层错误", data: { code: "400", data: null } }, "外层错误"],
  ])(
    "HTTP fulfilled 仍按业务码拒绝并优先采用业务 message",
    async (response, expected) => {
      requests.get.mockResolvedValueOnce(response);
      await expect(getScenarioListApi()).rejects.toThrow(expected);
    },
  );

  it.each([null, { pageNo: 1, pageSize: 1000, total: 0, list: null }])(
    "成功码但列表数据缺失时安全返回空集合",
    async (data) => {
      requests.get.mockResolvedValueOnce(success(data));
      await expect(
        getScenarioListApi({ page: 1, pageSize: 1000 }),
      ).resolves.toEqual({ page: 1, pageSize: 1000, total: 0, list: [] });
    },
  );

  it.each([
    { list: {} },
    { list: [null] },
    { list: [{ ...sceneDto, id: "7" }] },
  ])("拒绝非法列表结构，不能作为成功空列表缓存", async (data) => {
    requests.get.mockResolvedValueOnce(success(data));
    await expect(getScenarioListApi()).rejects.toThrow();
  });
});

it("业务失败提示响应消息一次，HTTP rejected 不重复提示", async () => {
  const showError = vi.spyOn(message, "error");
  requests.get.mockResolvedValueOnce({
    data: { code: "1", message: "名称重复", data: null },
  });
  await expect(getScenarioListApi()).rejects.toThrow("名称重复");
  expect(showError).toHaveBeenCalledWith("名称重复");
  requests.get.mockRejectedValueOnce(new Error("network"));
  await expect(getScenarioListApi()).rejects.toThrow("network");
  expect(showError).toHaveBeenCalledTimes(1);
  showError.mockRestore();
});
