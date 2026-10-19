import { createApp, defineComponent, h } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, expect, it, vi } from "vitest";
import { useLocalVideoImport } from "./useLocalVideoImport";
import messages from "@/locales/messages/zh-CN";
vi.mock("ant-design-vue", () => ({
  message: { success: vi.fn(), error: vi.fn() },
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("imports decodable files, skips failures and releases all URLs on unmount", async () => {
  const add = vi.fn(),
    select = vi.fn(),
    revoke = vi.fn();
  let serial = 0;
  vi.stubGlobal("URL", {
    createObjectURL: () => `blob:${++serial}`,
    revokeObjectURL: revoke,
  });
  let state!: ReturnType<typeof useLocalVideoImport>;
  const app = createApp(
    defineComponent({
      setup() {
        state = useLocalVideoImport(add, select, () => 3);
        return () => h("div");
      },
    }),
  );
  app.use(
    createI18n({ legacy: false, locale: "zh", messages: { zh: messages } }),
  );
  app.mount(document.createElement("div"));
  const original = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag, options) => {
    const element = original(tag, options);
    if (tag === "video") {
      const video = element as HTMLVideoElement;
      vi.spyOn(video, "load").mockImplementation(() => {});
      Object.defineProperties(video, {
        duration: { value: 5 },
        videoWidth: { value: 640 },
        videoHeight: { value: 480 },
      });
      queueMicrotask(() =>
        video.dispatchEvent(
          new Event(video.src === "blob:2" ? "error" : "loadeddata"),
        ),
      );
    }
    return element;
  });
  const target = {
    files: [
      new File([""], "first.mp4"),
      new File([""], "bad.mp4"),
      new File([""], "last.mp4"),
    ],
    value: "selected",
  };
  await state.handleFiles({ target } as unknown as Event);
  expect(add).toHaveBeenCalledTimes(2);
  expect(add.mock.calls[0]![0]).toMatchObject({
    episodeName: "first.mp4",
    duration: 5,
    resolution: "640 × 480",
    totalClips: 0,
  });
  expect(select).toHaveBeenCalledWith(3);
  expect(target.value).toBe("");
  expect(state.importing.value).toBe(false);
  expect(revoke).toHaveBeenCalledWith("blob:2");
  app.unmount();
  expect(revoke).toHaveBeenCalledWith("blob:1");
  expect(revoke).toHaveBeenCalledWith("blob:3");
});
