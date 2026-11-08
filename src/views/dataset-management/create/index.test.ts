import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import seed from "../../../../mock/data/dataset-unified-import-v09.json";
const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  identity: vi.fn(),
  scan: vi.fn(),
  push: vi.fn(),
  breadcrumb: vi.fn(),
  refresh: vi.fn(),
  scenes: vi.fn(),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({ user: { userName: "新建操作人" } }),
}));
vi.mock("@/api/dataset-catalog", async (original) => ({
  ...(await original<typeof import("@/api/dataset-catalog")>()),
  assertDatasetIdentityAvailable: vi.fn(async () => undefined),
  saveDatasetIdentity: mocks.identity,
}));
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({
    refreshImportDesignRecords: mocks.refresh,
    refresh: mocks.refresh,
  }),
}));
vi.mock("@/api/dataset", () => ({
  getDatasetTypesApi: vi.fn(async () => ({
    code: "0",
    data: [
      {
        code: "IMAGE",
        name: "图像",
        itemUnit: "IMAGE",
        formats: [
          {
            code: "PASCAL_VOC",
            name: "Pascal VOC 图片数据集",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
          {
            code: "YOLO",
            name: "YOLO 图片数据集",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
          {
            code: "AUTO",
            name: "图片数据集（自动识别）",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
          {
            code: "IMAGE_ARCHIVE",
            name: "图片压缩包（JPEG/PNG）",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
        ],
      },
      {
        code: "LIDAR_FUSION_FRAME",
        name: "3D点云融合单帧",
        itemUnit: "FRAME",
        formats: [
          {
            code: "XTREME1",
            name: "Xtreme1 ZIP",
            sourceKinds: ["ARCHIVE"],
            fileExtensions: ["zip"],
          },
        ],
      },
    ],
  })),
}));
vi.mock("@/api/merchant-switch", () => ({
  getDisplayMerchant: vi.fn(async () => ({ id: 12, name: "测试商户" })),
}));
vi.mock("@/api/semantic-search", () => ({
  getSearchScenes: mocks.scenes,
}));
vi.mock("@/api/dataset-import-design", async (original) => {
  const actual = await original<typeof import("@/api/dataset-import-design")>();
  return {
    ...actual,
    getUnifiedImportState: async () => structuredClone(seed),
    submitUnifiedDatasetImport: mocks.submit,
    scanUnifiedImportDirectory: mocks.scan,
  };
});
vi.mock("vue-router", () => ({
  useRoute: () => ({
    fullPath: "/dataset-management/create",
    meta: { title: "新建数据集" },
  }),
  useRouter: () => ({ push: mocks.push }),
}));
import DatasetCreate from "./index.vue";
let dispose = () => {};
/** 使用真实Ant组件挂载关键交互，避免读取源码判断布局。 */
async function mountPage(): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(DatasetCreate);
  app.use(Antd).use(i18n);
  app.component("DmAppFormPageShell", DmAppFormPageShell);
  app.provide(MAIN_LAYOUT_BREADCRUMB, mocks.breadcrumb);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
    document
      .querySelectorAll(".ant-select-dropdown, .ant-message")
      .forEach((item) => item.remove());
  };
  await nextTick();
  await vi.waitFor(() =>
    expect(container.querySelector(".ant-spin-spinning")).toBeNull(),
  );
  return container;
}
/** 通过可见选项选择原生Ant下拉，验证真实值联动。 */
async function choose(
  container: HTMLElement,
  index: number,
  title: string,
): Promise<void> {
  container
    .querySelectorAll<HTMLElement>(".ant-select-selector")
    [index]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  let option: HTMLElement | undefined;
  await vi.waitFor(() => {
    option = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find(
      (item) => item.title === title || item.textContent?.trim() === title,
    );
    expect(
      option,
      [...document.querySelectorAll(".ant-select-item-option")]
        .map((item) => item.textContent)
        .join(","),
    ).toBeDefined();
  });
  option!.click();
  await nextTick();
}
/** 模拟浏览器文件选择，不触发任何真实上传。 */
async function selectFile(container: HTMLElement, file: File): Promise<void> {
  const input =
    container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await nextTick();
}
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  mocks.scenes.mockResolvedValue([
    { id: 101, name: "自动驾驶" },
    { id: 202, name: "医学影像" },
    { id: 303, name: "具身智能" },
    { id: 404, name: "其他" },
  ]);
  mocks.identity.mockResolvedValue(undefined);
  mocks.submit.mockResolvedValue({ id: 890001, preview: true });
  mocks.refresh.mockResolvedValue(undefined);
  mocks.scan.mockResolvedValue({
    id: "images:train/",
    directory: "train/",
    format: "images",
    count: 24,
    failed: 1,
    categories: [],
  });
});
afterEach(() => {
  dispose();
  vi.clearAllMocks();
});
describe("统一新建数据集", () => {
  it("取消双页签，保留原表单描述、上传规范及完整二级面包屑", async () => {
    const page = await mountPage();
    expect(page.querySelector('[role="tablist"]')).toBeNull();
    expect(page.querySelector("textarea")?.placeholder).toBe("请输入描述");
    expect(page.textContent).toContain(
      "1.支持上传压缩文件格式：.zip、.rar、.7z、tar.gz；",
    );
    const breadcrumb = mocks.breadcrumb.mock.calls[0]![0]();
    expect(breadcrumb.map((item: { title: string }) => item.title)).toEqual([
      "数据集管理",
      "新建数据集",
    ]);
  });
  it("自驾只提供nuScenes与KITTI，不追加后端历史格式", async () => {
    const page = await mountPage();
    await choose(page, 0, "自动驾驶");
    page
      .querySelectorAll<HTMLElement>(".ant-select-selector")[1]!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() => {
      const options = [
        ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
      ].map((item) => item.title);
      expect(options).toContain("nuScenes");
      expect(options).toContain("KITTI");
      expect(options).not.toContain("Xtreme1 ZIP");
    });
    await choose(page, 1, "KITTI");
    expect(
      page.querySelectorAll(".ant-select-selection-item")[1]?.textContent,
    ).toBe("KITTI");
  });
  it("图像保留接口中的Pascal VOC和YOLO，不恢复重复普通图片入口", async () => {
    const page = await mountPage();
    await choose(page, 0, "2D图像");
    page
      .querySelectorAll<HTMLElement>(".ant-select-selector")[1]!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() => {
      const options = [
        ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
      ].map((item) => item.title);
      expect(options).toContain("Pascal VOC 图片数据集");
      expect(options).toContain("YOLO 图片数据集");
      expect(options).not.toContain("图片数据集（自动识别）");
      expect(options).not.toContain("图片压缩包（JPEG/PNG）");
    });
    await choose(page, 1, "YOLO 图片数据集");
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "YOLO样本";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await selectFile(page, new File(["zip"], "yolo.zip"));
    [...page.querySelectorAll("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")!
      .click();
    await vi.waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(mocks.identity).toHaveBeenCalledWith(
        890001,
        expect.objectContaining({
          createdBy: "新建操作人",
          datasetCode: expect.stringMatching(/^\d{14}$/),
          createdAt: expect.any(String),
        }),
      ),
    );
    expect(mocks.submit.mock.calls[0]![1]).toMatchObject({
      dataType: "IMAGE",
      dataFormat: "YOLO",
      fileExtensions: ["zip"],
    });
  });

  it("切换类型替换对应默认场景，使用实际场景而不是固定ID", async () => {
    const page = await mountPage();
    for (const [type, scene] of [
      ["医学影像", "医学影像"],
      ["自动驾驶", "自动驾驶"],
      ["2D图像", "其他"],
    ]) {
      await choose(page, 0, type!);
      page
        .querySelectorAll<HTMLElement>(".ant-select-selector")[2]!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await vi.waitFor(() => {
        const selected = [
          ...document.querySelectorAll<HTMLElement>(
            ".ant-select-item-option-selected",
          ),
        ]
          .map((item) => item.title)
          .filter((title) =>
            ["医学影像", "自动驾驶", "其他", "具身智能"].includes(title),
          );
        expect([...new Set(selected)]).toEqual([scene]);
      });
      // 关闭场景下拉，再切换类型以核对旧关联被替换。
      page
        .querySelectorAll<HTMLElement>(".ant-select-selector")[2]!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await nextTick();
    }
  });
  it("允许清空默认场景，切换格式不重新带入，空关联也能提交", async () => {
    const page = await mountPage();
    await choose(page, 0, "2D图像");
    await choose(page, 2, "其他");
    await choose(page, 1, "COCO");
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "无场景数据集";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await selectFile(page, new File(["zip"], "coco.zip"));
    [...page.querySelectorAll("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")!
      .click();
    await vi.waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0]![0].sceneIds).toEqual([]);
  });
  it.each([
    { scenes: [] },
    {
      scenes: [
        { id: 12, name: "医学影像" },
        { id: 13, name: "医学影像" },
      ],
    },
  ])("默认场景缺失或名称不唯一时不关联任意场景", async ({ scenes }) => {
    mocks.scenes.mockResolvedValue(scenes);
    const page = await mountPage();
    await choose(page, 0, "医学影像");
    expect(
      page
        .querySelectorAll(".ant-select")[2]!
        .querySelectorAll(".ant-select-selection-item"),
    ).toHaveLength(0);
  });
  it("新建三类显示中文新名称，保留原视频选项与医疗向量规则", async () => {
    const page = await mountPage();
    page
      .querySelectorAll<HTMLElement>(".ant-select-selector")[0]!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(document.querySelectorAll(".ant-select-item-option")).toHaveLength(
        4,
      ),
    );
    expect(
      [
        ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
      ].map((item) => item.title),
    ).toEqual(["医学影像", "自动驾驶", "2D图像", "视频"]);
    await choose(page, 0, "医学影像");
    expect(page.textContent).toContain("DICOM");
    expect(page.textContent).not.toContain("自动生成检索向量");
  });
  it("支持tar.gz选择和移除，不自动提交；超5GB文件不替换当前有效文件", async () => {
    const page = await mountPage();
    await selectFile(page, new File(["archive"], "data.tar.gz"));
    await vi.waitFor(() => expect(page.textContent).toContain("data.tar.gz"));
    const oversized = new File(["x"], "too-large.zip");
    Object.defineProperty(oversized, "size", { value: 5_000_000_001 });
    await selectFile(page, oversized);
    expect(page.textContent).not.toContain("too-large.zip");
    page.querySelector<HTMLButtonElement>('[aria-label="移除文件"]')!.click();
    await nextTick();
    expect(page.textContent).not.toContain("data.tar.gz");
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("对象存储自动带出商户桶，目录变化清除扫描结论", async () => {
    const page = await mountPage();
    await choose(page, 0, "2D图像");
    await choose(page, 1, "普通图片（PNG / JPG / JPEG）");
    page
      .querySelector<HTMLInputElement>('input[type="radio"][value="storage"]')!
      .click();
    await nextTick();
    expect(page.querySelector<HTMLInputElement>("input[disabled]")?.value).toBe(
      "merchant-12",
    );
    const directory = page.querySelector<HTMLInputElement>(
      'input[placeholder*="images/train"]',
    )!;
    directory.value = "train/";
    directory.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    [...page.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("扫描预览"))!
      .click();
    await vi.waitFor(() => expect(page.textContent).toContain("扫描结果"));
    directory.value = "changed/";
    directory.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(page.textContent).not.toContain("扫描结果");
  });
  it("确认提交完整格式和可空场景，等待保存后刷新列表，失败保留输入", async () => {
    const page = await mountPage();
    await choose(page, 0, "视频");
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "视频样本";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await selectFile(page, new File(["zip"], "video.zip"));
    const confirm = [...page.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "确认",
    )!;
    confirm.click();
    await vi.waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    expect(mocks.submit.mock.calls[0]![0]).toMatchObject({
      name: "视频样本",
      dataType: "video",
      format: "mp4",
      sceneIds: [303],
      autoVector: false,
      frameInterval: 1,
    });
    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith({ name: "dataset-management" }),
    );
    expect(mocks.refresh).toHaveBeenCalled();
    mocks.push.mockClear();
    mocks.submit.mockRejectedValueOnce(new Error("导入失败"));
    confirm.click();
    await vi.waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(2));
    expect(name.value).toBe("视频样本");
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("选择COCO后无需模版配置即可提交素材导入", async () => {
    const page = await mountPage();
    await choose(page, 0, "2D图像");
    await choose(page, 1, "COCO");
    expect(page.textContent).not.toContain("标签模版");
    expect(page.textContent).not.toContain("模版名称");
    expect(page.textContent).not.toContain("审核通过");
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "COCO样本";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await selectFile(page, new File(["zip"], "coco.zip"));
    [...page.querySelectorAll("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")!
      .click();
    await vi.waitFor(() => expect(mocks.submit).toHaveBeenCalled());
    const input = mocks.submit.mock.calls[0]![0];
    expect(input).toMatchObject({
      name: "COCO样本",
      format: "coco",
      sceneIds: [404],
    });
    for (const field of [
      "templateMode",
      "templateName",
      "templateId",
      "mapping",
    ])
      expect(input).not.toHaveProperty(field);
  });
  it("导入已完成时仅重试创建信息保存，不重复上传", async () => {
    mocks.identity.mockRejectedValueOnce(new Error("写入失败"));
    const page = await mountPage();
    await choose(page, 0, "医学影像");
    const name = page.querySelector<HTMLInputElement>(
      'input[placeholder="请输入数据集名称"]',
    )!;
    name.value = "重试元信息";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await selectFile(page, new File(["zip"], "retry.zip"));
    const confirm = [...page.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "确认",
    )!;
    confirm.click();
    await vi.waitFor(() => expect(mocks.identity).toHaveBeenCalledOnce());
    expect(mocks.push).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(confirm.disabled).toBe(false));
    confirm.click();
    await vi.waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith({ name: "dataset-management" }),
    );
    expect(mocks.submit).toHaveBeenCalledOnce();
    expect(mocks.identity).toHaveBeenCalledTimes(2);
    expect(mocks.identity.mock.calls[0]).toEqual(mocks.identity.mock.calls[1]);
  });
});
