import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createProjectApi,
  getProjectMembersApi,
  type CreateProjectInput,
  type ProjectMember,
} from "@/api/project";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: { get, post },
}));
const input: CreateProjectInput = {
  projectName: "测试项目",
  sceneCode: "MEDICAL_IMAGING",
  annotationTypeId: 2,
  dateRange: ["2099-01-01", "2099-01-02"],
  projectDesc: "",
  datasetId: 4,
  batchSize: 10,
  labelTemplateId: 1,
  qualitySchemeId: 7,
  annotatorUserIds: [5],
  qualityUserIds: { "1": [6] },
  prelabelEnabled: false,
  iterationEnabled: false,
};

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});
describe("创建项目接口", () => {
  it.each(["0", 0])(
    "业务码 %s 即创建成功，日期区间拆分且关闭迭代提交空配置",
    async (code) => {
      post.mockResolvedValue({ data: { code, data: null } });
      await expect(createProjectApi(input)).resolves.toBeUndefined();
      expect(post).toHaveBeenCalledWith(
        "/projects",
        {
          projectName: "测试项目",
          sceneCode: "MEDICAL_IMAGING",
          annotationTypeId: 2,
          startTime: "2099-01-01",
          deadline: "2099-01-02",
          projectDesc: "",
          datasetId: 4,
          batchSize: 10,
          labelTemplateId: 1,
          qualitySchemeId: 7,
          annotatorUserIds: [5],
          qualityUserIds: { "1": [6] },
          prelabelEnabled: false,
          iterationEnabled: false,
          iterationConfig: {},
        },
        { redirectOnNotFound: false },
      );
    },
  );
  it("开启自迭代时携带已填配置提交", async () => {
    post.mockResolvedValue({ data: { code: "0", data: null } });
    await createProjectApi({
      ...input,
      iterationEnabled: true,
      targetAccuracy: 95,
      maxRounds: 4,
    });
    expect(post).toHaveBeenCalledWith(
      "/projects",
      expect.objectContaining({
        iterationEnabled: true,
        iterationConfig: { targetAccuracy: 95, maxRounds: 4 },
      }),
      { redirectOnNotFound: false },
    );
  });
  it.each([
    ["缺少场景编码", { sceneCode: "" }],
    ["无标注员", { annotatorUserIds: [] }],
    ["质检层级缺人", { qualityUserIds: { "1": [] } }],
    [
      "日期顺序颠倒",
      { dateRange: ["2099-01-02", "2099-01-01"] as [string, string] },
    ],
  ])("结构非法（%s）在 API 边界拒绝且不发起请求", async (_, override) => {
    await expect(createProjectApi({ ...input, ...override })).rejects.toThrow(
      "请检查并补全项目配置",
    );
    expect(post).not.toHaveBeenCalled();
  });
  it("开启自迭代但配置缺失时在 API 边界拒绝", async () => {
    await expect(
      createProjectApi({ ...input, iterationEnabled: true }),
    ).rejects.toThrow("请检查并补全项目配置");
    expect(post).not.toHaveBeenCalled();
  });
  it.each([200, 400])("HTTP %s 的业务失败优先返回内层错误", async (status) => {
    post.mockResolvedValue({
      status,
      message: "外层错误",
      data: { code: "1", data: true, message: "业务错误" },
    });
    await expect(createProjectApi(input)).rejects.toThrow("业务错误");
  });
  it("空业务包装使用外层消息，避免空值访问异常", async () => {
    post.mockResolvedValue({ message: "服务不可用", data: null });
    await expect(createProjectApi(input)).rejects.toThrow("服务不可用");
  });
  it("网络失败继续向页面抛出，不转成成功", async () => {
    post.mockRejectedValue(new Error("网络失败"));
    await expect(createProjectApi(input)).rejects.toThrow("网络失败");
  });
});

describe("查询项目成员接口", () => {
  const member: ProjectMember = {
    id: 501,
    userId: 1001,
    userName: "张三",
    memberRole: "ANNOTATOR",
    qaLevel: null,
    groupId: 21,
  };

  it.each(["0", 0])("业务码 %s 成功时保留关系及用户身份", async (code) => {
    const members: ProjectMember[] = [
      member,
      { ...member, id: 502, memberRole: "QUALITY", qaLevel: 1, groupId: 22 },
      { ...member, id: 503, memberRole: "QUALITY", qaLevel: 2, userName: null },
    ];
    get.mockResolvedValue({ data: { code, data: members } });

    await expect(getProjectMembersApi("项目/A B")).resolves.toEqual(members);
    expect(get).toHaveBeenCalledWith(
      `/projects/${encodeURIComponent("项目/A B")}/members`,
      { redirectOnNotFound: false },
    );
  });

  it.each([[], null, undefined])(
    "成功码且成员数据为 %s 时返回空列表",
    async (data) => {
      get.mockResolvedValue({ data: { code: "0", data } });

      await expect(getProjectMembersApi("PJ001")).resolves.toEqual([]);
    },
  );

  it.each([200, 400])("HTTP %s 的业务失败优先返回内层错误", async (status) => {
    get.mockResolvedValue({
      status,
      message: "外层错误",
      data: { code: "100001", data: [], message: "项目不存在" },
    });

    await expect(getProjectMembersApi("PJ001")).rejects.toThrow("项目不存在");
  });

  it.each([undefined, ""])("内层消息为 %s 时使用外层错误", async (message) => {
    get.mockResolvedValue({
      message: "服务不可用",
      data: { code: "100001", message },
    });

    await expect(getProjectMembersApi("PJ001")).rejects.toThrow("服务不可用");
  });

  it.each([null, undefined])(
    "空业务包装 %s 不产生空值访问异常",
    async (data) => {
      get.mockResolvedValue({ message: "服务不可用", data });

      await expect(getProjectMembersApi("PJ001")).rejects.toThrow("服务不可用");
    },
  );

  it("业务失败没有后端消息时使用成员加载提示", async () => {
    get.mockResolvedValue({ data: { code: "100001" } });

    await expect(getProjectMembersApi("PJ001")).rejects.toThrow("成员加载失败");
  });

  it.each([
    ["非列表对象", { list: [member] }],
    ["非列表字符串", "成员"],
    ["空成员记录", [null]],
    ["缺少关系身份", [{ ...member, id: undefined }]],
    ["字符串关系身份", [{ ...member, id: "501" }]],
    ["缺少用户身份", [{ ...member, userId: null }]],
    ["字符串用户身份", [{ ...member, userId: "1001" }]],
    ["零用户身份", [{ ...member, userId: 0 }]],
    ["负数用户身份", [{ ...member, userId: -1 }]],
    ["非整数用户身份", [{ ...member, userId: 1.5 }]],
    [
      "非安全整数用户身份",
      [{ ...member, userId: Number.MAX_SAFE_INTEGER + 1 }],
    ],
    ["未知角色", [{ ...member, memberRole: "OWNER" }]],
    ["缺少角色", [{ ...member, memberRole: undefined }]],
    ["错误姓名类型", [{ ...member, userName: 1001 }]],
  ])("拒绝%s，避免生成错误指派候选人", async (_, data) => {
    get.mockResolvedValue({ data: { code: "0", data } });

    await expect(getProjectMembersApi("PJ001")).rejects.toThrow("成员加载失败");
  });

  it("网络拒绝继续抛出原错误", async () => {
    const error = new Error("网络失败");
    get.mockRejectedValue(error);

    await expect(getProjectMembersApi("PJ001")).rejects.toBe(error);
  });
});
