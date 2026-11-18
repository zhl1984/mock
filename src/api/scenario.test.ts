import { beforeEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";

const requests = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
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
  updateScenarioApi,
  getScenarioOptionsApi,
} from "@/api/scenario";

const sceneDto = {
  id: 7,
  sceneName: "医学影像",
  description: null,
  createdAt: "2026-11-03T09:00:00+08:00",
  updatedAt: "2026-11-17T09:00:00+08:00",
  datasetCount: 2,
  projectCount: 3,
  taskCount: 16,
};

/** 模拟 Axios 外壳和后端业务包装，不省略业务码。 */
function success(data: unknown) {
  return { data: { code: "0", message: "success", data } };
}

beforeEach(() => vi.resetAllMocks());

describe("业务场景接口", () => {
  it("服务尚未返回统计及更新时间时仍展示场景，不伪造零值", async () => {
    const scene = {
      id: 12,
      sceneName: "医疗test01",
      description: "some text...",
      createdAt: "2026-11-18T10:44:16.837+08:00",
    };
    requests.get.mockResolvedValueOnce(
      success({
        pageNo: 1,
        pageSize: 1000,
        total: 1,
        list: [scene],
      }),
    );
    const result = await getScenarioListApi();
    expect(result.list).toHaveLength(1);
    expect(result.list[0]).toMatchObject(scene);
    expect(result.list[0]?.datasetCount).toBeUndefined();
    expect(result.list[0]?.projectCount).toBeUndefined();
    expect(result.list[0]?.taskCount).toBeUndefined();
  });

  it("将新列表协议转换为稳定业务模型，保留后端真实统计字段", async () => {
    requests.get.mockResolvedValueOnce(
      success({ pageNo: 1, pageSize: 1000, total: 1, list: [sceneDto] }),
    );
    await expect(
      getScenarioListApi({ pageNo: 1, pageSize: 1000 }),
    ).resolves.toEqual({
      pageNo: 1,
      pageSize: 1000,
      total: 1,
      list: [
        {
          id: 7,
          sceneName: "医学影像",
          description: "",
          createdAt: "2026-11-03T09:00:00+08:00",
          updatedAt: "2026-11-17T09:00:00+08:00",
          datasetCount: 2,
          projectCount: 3,
          taskCount: 16,
        },
      ],
    });
    expect(requests.get).toHaveBeenCalledWith("/business-scenes", {
      params: { pageNo: 1, pageSize: 1000 },
      redirectOnNotFound: false,
    });
  });

  it("转换新增参数并清理首尾空白", async () => {
    requests.post.mockResolvedValueOnce(success(null));
    await expect(
      createScenarioApi({ sceneName: " 医学影像 ", description: " CT " }),
    ).resolves.toBeUndefined();
    expect(requests.post).toHaveBeenCalledWith(
      "/business-scenes",
      { sceneName: "医学影像", description: "CT" },
      { redirectOnNotFound: false },
    );
  });

  it("空白名称不得发送创建请求", async () => {
    await expect(
      createScenarioApi({ sceneName: "  ", description: "" }),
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
        getScenarioListApi({ pageNo: 1, pageSize: 1000 }),
      ).resolves.toEqual({ pageNo: 1, pageSize: 1000, total: 0, list: [] });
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

// 覆盖新协议的空成功响应，避免写入已成功却被前端判定失败。
it.each([undefined, null, "   "])(
  "编辑允许清空描述并接受空成功响应",
  async (description) => {
    requests.put.mockResolvedValueOnce(success(null));
    await expect(
      updateScenarioApi(7, { sceneName: " 医学影像 ", description }),
    ).resolves.toBeUndefined();
    expect(requests.put).toHaveBeenCalledWith(
      "/business-scenes/7",
      { sceneName: "医学影像", description: null },
      { redirectOnNotFound: false },
    );
  },
);
it("下拉选项保留场景名称和 ID", async () => {
  const options = [{ id: 7, sceneName: "医学影像" }];
  requests.get.mockResolvedValueOnce(success(options));
  await expect(getScenarioOptionsApi()).resolves.toEqual(options);
  expect(requests.get).toHaveBeenCalledWith("/business-scenes/options", {
    redirectOnNotFound: false,
  });
});
it("分页查询传递页码和清理后的关键词", async () => {
  requests.get.mockResolvedValueOnce(
    success({ pageNo: 2, pageSize: 10, total: 0, list: [] }),
  );
  await getScenarioListApi({ pageNo: 2, pageSize: 10, keyword: " 医学 " });
  expect(requests.get).toHaveBeenCalledWith("/business-scenes", {
    params: { pageNo: 2, pageSize: 10, keyword: "医学" },
    redirectOnNotFound: false,
  });
});
