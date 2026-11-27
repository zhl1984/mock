import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  types: vi.fn(),
  create: vi.fn(),
  start: vi.fn(),
  searchImport: vi.fn(),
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
vi.mock("@/api/semantic-search", () => ({
  createSearchImport: mocks.searchImport,
}));
import {
  archiveValidation,
  isStorageSubdirectory,
  scanUnifiedImportDirectory,
  resolvePlatformFormat,
  submitUnifiedDatasetImport,
} from "./dataset-import-design";
import seed from "@/mock/fixtures/dataset-unified-import-v09.json";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ ...structuredClone(seed), records: [] });
  mocks.searchImport.mockResolvedValue({ id: 920012 });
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
  it("空相对目录扫描商户根路径，扫描通过后允许根目录导入", async () => {
    const scan = await scanUnifiedImportDirectory("", "images");
    expect(scan).toMatchObject({
      id: "images:",
      directory: "",
      format: "images",
    });
    await expect(
      submitUnifiedDatasetImport({
        name: "根目录",
        description: "",
        dataType: "image",
        format: "images",
        sceneIds: [],
        source: "storage",
        directory: "",
        scanId: scan.id,
        autoVector: false,
      }),
    ).resolves.toMatchObject({ preview: true });
    expect(mocks.write.mock.calls[0]![1].records[0].sourceName).toBe(
      "datasets/road-images/",
    );
    await expect(scanUnifiedImportDirectory("../", "images")).rejects.toThrow();
  });
  it("普通图片ZIP优先上传演示服务，传递自动向量开关，不被生产匹配分支截走", async () => {
    const file = new File(["zip"], "images.zip");
    const input = {
      name: "真实图片",
      description: "",
      dataType: "image" as const,
      format: "images",
      sceneIds: [1],
      source: "browser" as const,
      directory: "",
      autoVector: true,
      file,
    };
    const result = await submitUnifiedDatasetImport(input, {
      dataType: "IMAGE",
      dataFormat: "IMAGE_ARCHIVE",
      fileExtensions: ["zip"],
    });
    expect(result).toEqual({ id: 920012, preview: false });
    expect(mocks.searchImport).toHaveBeenCalledWith(
      expect.objectContaining({
        files: [file],
        sceneIds: [1],
        autoVector: true,
      }),
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("真实上传失败不回落Mock或其他环境", async () => {
    mocks.searchImport.mockRejectedValueOnce(new Error("演示存储暂不可用"));
    await expect(
      submitUnifiedDatasetImport({
        name: "失败",
        description: "",
        dataType: "image",
        format: "images",
        sceneIds: [1],
        source: "browser",
        directory: "",
        autoVector: true,
        file: new File(["zip"], "images.zip"),
      }),
    ).rejects.toThrow("演示存储暂不可用");
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it.each(["data.rar", "data.7z", "data.tar.gz", "oversize.zip"])(
    "普通图片不支持的包%s明确拒绝，不写样例成功",
    async (name) => {
      const file = new File(["archive"], name);
      if (name === "oversize.zip")
        Object.defineProperty(file, "size", { value: 512 * 1024 * 1024 + 1 });
      await expect(
        submitUnifiedDatasetImport({
          name: "边界",
          description: "",
          dataType: "image",
          format: "images",
          sceneIds: [1],
          source: "browser",
          directory: "",
          autoVector: true,
          file,
        }),
      ).rejects.toThrow();
      expect(mocks.write).not.toHaveBeenCalled();
      expect(mocks.searchImport).not.toHaveBeenCalled();
    },
  );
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
    "COCO的%s导入不要求模板或映射，也不创建审核结果",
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
        records: [],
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
