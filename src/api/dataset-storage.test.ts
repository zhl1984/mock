import { beforeEach, expect, it, vi } from "vitest";
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/http", () => ({ default: { get } }));
import { getDatasetStorageFolders } from "./dataset-storage";

beforeEach(() => get.mockReset());

it("真实一级目录返回后端地址并拒绝越界或非一级路径", async () => {
  get.mockResolvedValue({
    data: {
      code: "0",
      data: {
        address: "s3://merchant-40/datasets/road-images/",
        folders: [{ name: "训练集", path: "训练集/" }],
        cursor: null,
      },
    },
  });
  expect(await getDatasetStorageFolders("40")).toEqual({
    address: "s3://merchant-40/datasets/road-images/",
    folders: [{ name: "训练集", path: "训练集/" }],
    cursor: null,
  });
  expect(get).toHaveBeenLastCalledWith(
    "/upload-trial/folders",
    expect.objectContaining({
      params: { merchantId: "40", cursor: undefined },
    }),
  );
  for (const path of ["../", "a/b/", "/other/", "%2e%2e/", "x\\y/", "x"]) {
    get.mockResolvedValue({
      data: {
        code: "0",
        data: {
          address: "s3://merchant-40/datasets/road-images/",
          folders: [{ name: "bad", path }],
          cursor: null,
        },
      },
    });
    await expect(getDatasetStorageFolders("40")).rejects.toThrow();
  }
});

it("目录服务404转为页内提示，并明确禁止全局404导航", async () => {
  get.mockRejectedValueOnce({ status: 404, message: "Not Found" });
  await expect(getDatasetStorageFolders("40")).rejects.toThrow(
    "目录扫描服务尚未接入，请联系管理员部署后重试",
  );
  expect(get).toHaveBeenLastCalledWith(
    "/upload-trial/folders",
    expect.objectContaining({ skipError: true, skipNotFoundRedirect: true }),
  );
});

it("目录业务失败保留服务端原因，HTTP成功不视为扫描成功", async () => {
  get.mockResolvedValue({ data: { code: "403", message: "没有目录访问权限" } });
  await expect(getDatasetStorageFolders("40")).rejects.toThrow(
    "没有目录访问权限",
  );
});
