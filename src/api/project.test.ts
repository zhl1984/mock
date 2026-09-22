import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectApi, type CreateProjectParams } from "@/api/project";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: { post },
}));
const params: CreateProjectParams = {
  projectName: "测试项目",
  projectDesc: "",
  ownerUserId: 1,
  deadline: "2099-01-01",
  annotationTypeId: 2,
  sceneId: 3,
  datasetId: 4,
  dataType: "IMAGE",
  batchSize: 10,
  annotatorUserIds: [5],
  qualityUserIds: { "1": [6] },
  iterationEnabled: false,
  iterationConfig: {},
};

beforeEach(() => {
  post.mockReset();
});
describe("创建项目接口", () => {
  it.each(["0", 0])(
    "业务码 %s 且明确 true 才成功，载荷保持现有契约",
    async (code) => {
      post.mockResolvedValue({ data: { code, data: true } });
      await expect(createProjectApi(params)).resolves.toBe(true);
      expect(post).toHaveBeenCalledWith("/projects", params);
    },
  );
  it.each([false, null, undefined])(
    "成功码但返回 %s 不误判创建成功",
    async (data) => {
      post.mockResolvedValue({ data: { code: "0", data } });
      await expect(createProjectApi(params)).resolves.toBe(false);
    },
  );
  it.each([200, 400])("HTTP %s 的业务失败优先返回内层错误", async (status) => {
    post.mockResolvedValue({
      status,
      message: "外层错误",
      data: { code: "1", data: true, message: "业务错误" },
    });
    await expect(createProjectApi(params)).rejects.toThrow("业务错误");
  });
  it("空业务包装使用外层消息，避免空值访问异常", async () => {
    post.mockResolvedValue({ message: "服务不可用", data: null });
    await expect(createProjectApi(params)).rejects.toThrow("服务不可用");
  });
  it("网络失败继续向页面抛出，不转成成功", async () => {
    post.mockRejectedValue(new Error("网络失败"));
    await expect(createProjectApi(params)).rejects.toThrow("网络失败");
  });
});
