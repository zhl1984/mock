import { createApp, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import SystemSettings from "./index.vue";

it("通过底部按钮确认配置，取消时恢复已确认的文字和图片", async () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const createPreview = vi.fn((file: File) => `blob:${file.name}`);
  const revokePreview = vi.fn();
  class PreviewUrl extends URL {
    static createObjectURL = createPreview;
    static revokeObjectURL = revokePreview;
  }
  vi.stubGlobal("URL", PreviewUrl);
  const success = vi
    .spyOn(message, "success")
    .mockReturnValue(undefined as never);
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(SystemSettings).use(Antd).use(i18n);
  app.mount(host);

  try {
    const title = host.querySelector<HTMLInputElement>("input[type=text]")!;
    const upload = host.querySelector<HTMLInputElement>("input[type=file]")!;
    const preview = host.querySelector("img")!;
    const actions = host.querySelectorAll<HTMLButtonElement>(
      ".afp-actions button",
    );
    const select = async (file: File) => {
      Object.defineProperty(upload, "files", {
        configurable: true,
        value: [file],
      });
      upload.dispatchEvent(new Event("change"));
      await nextTick();
    };
    const editTitle = async (value: string) => {
      title.value = value;
      title.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
    };

    await editTitle("配置演示");
    await select(new File(["png"], "logo.png", { type: "image/png" }));
    expect(preview.getAttribute("src")).toBe("blob:logo.png");
    actions[0]!.click();
    await vi.waitFor(() => expect(success).toHaveBeenCalledWith("保存成功"));

    await editTitle("待取消的编辑");
    const currentUpload =
      host.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(currentUpload, "files", {
      configurable: true,
      value: [new File(["jpeg"], "next.jpg", { type: "image/jpeg" })],
    });
    currentUpload.dispatchEvent(new Event("change"));
    await nextTick();
    expect(preview.getAttribute("src")).toBe("blob:next.jpg");
    actions[1]!.click();
    await nextTick();
    expect(title.value).toBe("配置演示");
    expect(preview.getAttribute("src")).toBe("blob:logo.png");
  } finally {
    app.unmount();
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
