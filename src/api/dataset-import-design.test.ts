import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  types: vi.fn(),
  create: vi.fn(),
  start: vi.fn(),
}));
vi.mock("@/api/mock-storage", () => ({
  readMockStorage: mocks.read,
  writeMockStorage: mocks.write,
}));
vi.mock("@/api/dataset", () => ({
  getDatasetTypesApi: mocks.types,
  createDatasetImportApi: mocks.create,
  startDatasetImportApi: mocks.start,
}));
import {
  archiveValidation,
  isStorageSubdirectory,
  resolvePlatformFormat,
  submitUnifiedDatasetImport,
} from "./dataset-import-design";
import seed from "../../mock/data/dataset-unified-import-v09.json";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue(structuredClone(seed));
  mocks.types.mockResolvedValue({ code: "0", data: [] });
});
describe("统一导入边界", () => {
  it("识别复合后缀及5GB边界，不把图片或空文件当压缩包", () => {
    for (const name of ["a.zip", "a.RAR", "a.7z", "a.TAR.GZ"])
      expect(
        archiveValidation({ name, size: 5_000_000_000 }, 5_000_000_000),
      ).toBeUndefined();
    expect(
      archiveValidation({ name: "a.zip", size: 5_000_000_001 }, 5_000_000_000),
    ).toBe("tooLarge");
    expect(archiveValidation({ name: "a.jpg", size: 1 }, 5_000_000_000)).toBe(
      "archiveOnly",
    );
    expect(archiveValidation({ name: "a.zip", size: 0 }, 5_000_000_000)).toBe(
      "emptyFile",
    );
  });
  it("目录只能在获配路径内，拒绝绝对路径、编码越界和反斜杠", () => {
    expect(isStorageSubdirectory("images/train/")).toBe(true);
    expect(isStorageSubdirectory("")).toBe(false);
    for (const path of [
      "../other/",
      "/other/",
      "a/../../other",
      "%2e%2e/other",
      "a\\other",
      "https://elsewhere",
    ])
      expect(isStorageSubdirectory(path)).toBe(false);
  });
  it("已有格式保留服务端类型和格式编码", () => {
    const types = [
      {
        code: "LIDAR_FUSION_FRAME",
        name: "自驾",
        itemUnit: "FRAME",
        formats: [
          {
            code: "KITTI",
            name: "KITTI",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
        ],
      },
    ];
    expect(resolvePlatformFormat(types, "autonomous", "kitti")).toMatchObject({
      dataType: "LIDAR_FUSION_FRAME",
      dataFormat: "KITTI",
    });
  });
  it("真实导入失败不得静默写入设计成功记录", async () => {
    mocks.create.mockResolvedValue({ code: "DENIED", message: "无导入权限" });
    const input = {
      name: "真实导入",
      description: "",
      dataType: "autonomous" as const,
      format: "kitti",
      sceneIds: [],
      source: "browser" as const,
      file: new File(["zip"], "data.zip"),
      autoVector: false,
      directory: "",
    };
    await expect(
      submitUnifiedDatasetImport(input, {
        dataType: "LIDAR_FUSION_FRAME",
        dataFormat: "KITTI",
        fileExtensions: ["zip"],
      }),
    ).rejects.toThrow("无导入权限");
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it.each(["browser", "storage"] as const)(
    "COCO的%s导入不要求模版或映射，也不创建审核结果",
    async (source) => {
      const input = {
        name: "COCO素材",
        description: "",
        dataType: "image" as const,
        format: "coco",
        sceneIds: [],
        source,
        autoVector: false,
        file: source === "browser" ? new File(["zip"], "coco.zip") : undefined,
        directory: source === "storage" ? "train/" : "",
        scanId: source === "storage" ? "coco:train/" : undefined,
      };
      await expect(submitUnifiedDatasetImport(input)).resolves.toMatchObject({
        preview: true,
      });
      const saved = mocks.write.mock.calls[0]![1].records[0];
      expect(saved.format).toBe("coco");
      for (const field of [
        "templateMode",
        "templateName",
        "templateId",
        "mapping",
        "reviewStatus",
      ])
        expect(saved).not.toHaveProperty(field);
    },
  );
  it.each([
    { interval: undefined, expected: 1 },
    { interval: null, expected: 1 },
    { interval: 2.5, expected: 2.5 },
  ])(
    "视频抽帧为空默认1秒，并保留手动设置$interval",
    async ({ interval, expected }) => {
      mocks.read.mockResolvedValue({
        ...structuredClone(seed),
        frameInterval: null,
      });
      await submitUnifiedDatasetImport({
        name: "视频",
        description: "",
        dataType: "video",
        format: "mp4",
        sceneIds: [],
        source: "browser",
        file: new File(["zip"], "video.zip"),
        directory: "",
        autoVector: false,
        frameInterval: interval,
      });
      expect(mocks.write.mock.calls[0]![1].records[0].frameInterval).toBe(
        expected,
      );
    },
  );
});
