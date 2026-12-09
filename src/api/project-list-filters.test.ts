import { beforeEach, describe, expect, it, vi } from "vitest";
import { getProjectListApi } from "./project";
import { getParticipatingProjectsApi } from "./task";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: { get },
}));
beforeEach(() => {
  get.mockReset();
  get.mockResolvedValue({ data: { code: "0", data: { list: [], total: 0 } } });
});

describe("列表多选查询参数序列化", () => {
  it("项目状态与自迭代以逗号分隔，包含 false", async () => {
    await getProjectListApi({
      pageNo: 1,
      pageSize: 10,
      status: ["RUNNING", "FAILED"],
      iterationEnabled: [true, false],
    });
    expect(get).toHaveBeenCalledWith(
      "/production/projects",
      expect.objectContaining({
        params: {
          pageNo: 1,
          pageSize: 10,
          status: "RUNNING,FAILED",
          iterationEnabled: "true,false",
        },
      }),
    );
  });
  it("参与项目的状态与类型以逗号分隔", async () => {
    await getParticipatingProjectsApi({
      pageNo: 1,
      pageSize: 10,
      status: ["RUNNING", "FAILED"],
      projectTypeCategory: ["图像", "文本"],
    });
    expect(get).toHaveBeenCalledWith(
      "/production/task/participating-projects",
      expect.objectContaining({
        params: {
          pageNo: 1,
          pageSize: 10,
          status: "RUNNING,FAILED",
          projectTypeCategory: "图像,文本",
        },
      }),
    );
  });
  it("兼容单值并将空数组视为未筛选", async () => {
    await getProjectListApi({
      pageNo: 1,
      pageSize: 10,
      status: [],
      iterationEnabled: false,
    });
    expect(get.mock.lastCall?.[1].params).toMatchObject({
      status: undefined,
      iterationEnabled: false,
    });
    await getParticipatingProjectsApi({
      pageNo: 1,
      pageSize: 10,
      status: "RUNNING",
      projectTypeCategory: [],
    });
    expect(get.mock.lastCall?.[1].params).toMatchObject({
      status: "RUNNING",
      projectTypeCategory: undefined,
    });
  });
});
