import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";

const apiMocks = vi.hoisted(() => ({
  getDatasetTypesApi: vi.fn(),
  createDatasetImportApi: vi.fn(),
  startDatasetImportApi: vi.fn(),
}));

vi.mock("@/api/dataset", () => apiMocks);
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => ({ fullPath: "/dataset-management/create" }),
    useRouter: () => ({ push: vi.fn() }),
  };
});

import DatasetCreate from "./index.vue";

let dispose = () => {};

/** 挂载真实上传组件，验证文件选择与拖拽均通过现有受控文件集合处理。 */
async function mountPage(): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(DatasetCreate);
  app.use(Antd).use(i18n);
  app.component("DmAppFormPageShell", DmAppFormPageShell);
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  return container;
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  apiMocks.getDatasetTypesApi.mockResolvedValue({ code: "0", data: [] });
});

afterEach(() => {
  dispose();
  vi.clearAllMocks();
});

describe("新建数据集", () => {
  it("使用描述文案和紧凑的描述输入框", async () => {
    const container = await mountPage();
    expect(
      [...container.querySelectorAll(".ant-form-item-label label")].at(-1)
        ?.textContent,
    ).toBe("描述");
    expect(container.querySelector("textarea")?.placeholder).toBe("请输入描述");
  });

  it("上传说明固定显示压缩格式和大小限制两行文案", async () => {
    const container = await mountPage();
    const hintLines = [
      ...container.querySelectorAll(".dcp-upload-hint > div"),
    ].map((line) => line.textContent);
    expect(hintLines).toEqual([
      "1.支持上传压缩文件格式：.zip、.rar、.7z、tar.gz；",
      "2.单个压缩包大小不能超过5GB大小；",
    ]);
  });

  it("选择文件后可拖拽替换单个文件，并支持移除且不会自动创建导入", async () => {
    const container = await mountPage();
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [new File(["first"], "first.zip")],
    });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() =>
      expect(container.textContent).toContain("first.zip"),
    );

    const dropTarget = container.querySelector(
      '.ant-upload-drag [role="button"]',
    );
    expect(dropTarget).not.toBeNull();
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { files: [new File(["second"], "second.zip")], items: [] },
    });
    dropTarget?.dispatchEvent(drop);
    await vi.waitFor(() =>
      expect(container.textContent).toContain("second.zip"),
    );
    expect(container.textContent).not.toContain("first.zip");
    container.querySelector<HTMLButtonElement>('[aria-label="重置"]')?.click();
    await nextTick();
    expect(container.textContent).not.toContain("second.zip");
    expect(container.textContent).toContain("点击区域或拖拽文件到此处导入");
    expect(apiMocks.createDatasetImportApi).not.toHaveBeenCalled();
    expect(apiMocks.startDatasetImportApi).not.toHaveBeenCalled();
  });
});
