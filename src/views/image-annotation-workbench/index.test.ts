import {
  useMockFileStorage,
  failMockFileWrites,
} from "@/test/mock-file-storage";
import { createApp, defineComponent, h, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { readImageAnnotationMock } from "@/api/image-annotation-mock";
import Workbench from "./index.vue";

// 隔离绘制与动画；保留页面保存按钮、状态和真实存储 API。
vi.mock("vue-router", () => ({
  useRoute: () => ({ name: "image-annotation-workbench" }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}));
vi.mock("./components/AnnotationCanvas.vue", () => ({
  default: { template: "<div />" },
}));
vi.mock("./components/AnnotationTimeline.vue", () => ({
  default: { template: "<div />" },
}));
vi.mock("./components/AnnotationResultPanel.vue", () => ({
  default: { template: "<div />" },
}));

let dispose = () => {};
useMockFileStorage();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.spyOn(message, "success");
  vi.spyOn(message, "error");
});
afterEach(() => {
  dispose();
  message.destroy();
});

/** 挂载真实工作台，保留页面按钮和 mock API 的保存协作。 */
function mountPage(): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(defineComponent({ render: () => h(Workbench) }));
  app.use(i18n).use(Antd).mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

/** 按可见名称操作，避免测试依赖模板层级和样式类。 */
function click(page: HTMLElement, label: string): void {
  const button = Array.from(page.querySelectorAll("button")).find(
    (item) => item.textContent?.trim() === label,
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  button.click();
}

describe("图像标注保存操作", () => {
  it("显式保存后重建页面恢复已保存状态，样本独立", async () => {
    const page = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "保存");
    await nextTick();
    await vi.waitFor(() => expect(page.textContent).toContain("已保存"));
    expect((await readImageAnnotationMock("sample-1")).status).toBe("saved");
    click(page, "下一样本");
    await nextTick();
    await vi.waitFor(() => expect(page.textContent).toContain("未保存"));
    dispose();
    const reopened = mountPage();
    await nextTick();
    await vi.waitFor(() => expect(reopened.textContent).toContain("已保存"));
  });

  it("写入失败保持未保存且不提示成功", async () => {
    const page = mountPage();
    await nextTick();
    failMockFileWrites();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "保存");
    await nextTick();
    expect(page.textContent).toContain("未保存");
    expect(message.success).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
  });
});
