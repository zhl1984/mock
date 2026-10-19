import { createApp, defineComponent, h, nextTick } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";
import messages from "@/locales/messages/zh-CN";
import { useWorkspace } from "./useWorkspace";
vi.mock("ant-design-vue", () => ({
  message: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));
const disposers: Array<() => void> = [];
/** 使用真实 Vue 生命周期验证草稿写入和销毁。 */
function mountWorkspace() {
  let state!: ReturnType<typeof useWorkspace>;
  const app = createApp(
    defineComponent({
      setup() {
        state = useWorkspace();
        return () => h("div");
      },
    }),
  );
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": messages },
    }),
  );
  app.mount(document.createElement("div"));
  disposers.push(() => app.unmount());
  return state;
}
afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  localStorage.clear();
  vi.restoreAllMocks();
});
describe("workspace draft lifecycle", () => {
  it("adds an empty local episode and isolates it from persisted demo drafts", async () => {
    const state = mountWorkspace();
    const index = state.episodeList.value.length;
    state.addLocalEpisode({
      id: "local-test",
      episodeName: "robot.mp4",
      taskName: "robot.mp4",
      taskDescription: "",
      duration: 12,
      fps: 30,
      resolution: "1280 × 720",
      status: "pending",
      completedClips: 0,
      totalClips: 0,
      videoUrl: "blob:test",
    });
    state.switchEpisode(index);
    expect(state.episode.value.videoUrl).toBe("blob:test");
    expect(state.clips.value).toEqual([]);
    expect(state.currentTime.value).toBe(0);
    state.inPoint.value = 0;
    state.outPoint.value = 2;
    state.createClip();
    expect(state.selectedClip.value?.target).toBeUndefined();
    state.switchEpisode(1);
    expect(state.clips.value).toHaveLength(6);
    state.switchEpisode(index);
    expect(state.clips.value).toHaveLength(1);
    await nextTick();
    const restored = mountWorkspace();
    expect(restored.episodeList.value).toHaveLength(index);
    expect(restored.clips.value).toHaveLength(6);
  });
  it("isolates episode edits and restores them after remount", async () => {
    const state = mountWorkspace();
    state.updateTask({ name: "货架抓取复核", description: "检查挂钩连接" });
    await nextTick();
    state.switchEpisode(2);
    expect(state.draft.value.name).not.toBe("货架抓取复核");
    state.switchEpisode(1);
    expect(state.draft.value.name).toBe("货架抓取复核");
    const restored = mountWorkspace();
    expect(restored.draft.value.name).toBe("货架抓取复核");
  });
  it("handles deletion to empty and can recreate a new clip", () => {
    const state = mountWorkspace();
    while (state.clips.value.length) state.deleteClip();
    expect(state.selectedClip.value).toBeUndefined();
    expect(state.canSubmit.value).toBe(false);
    state.inPoint.value = 0;
    state.outPoint.value = 1;
    state.createClip();
    expect(state.clips.value).toHaveLength(1);
    expect(state.selectedClip.value?.start).toBe(0);
  });
  it("rejects overlapping creation and invalid time edits", () => {
    const state = mountWorkspace();
    state.inPoint.value = 0;
    state.outPoint.value = 2;
    state.createClip();
    expect(state.clips.value).toHaveLength(6);
    state.updateRange("clip-2", 5, 1);
    expect(state.selectedClip.value?.start).toBe(1.15);
    state.updateRange("clip-2", 2, 2.7);
    expect(state.selectedClip.value?.target?.keyframe).toBe(2);
    expect(state.canSubmit.value).toBe(false);
  });
  it("invalidates completion on target deletion and surfaces storage failures", () => {
    const state = mountWorkspace();
    state.updateClip({ target: undefined });
    expect(state.selectedClip.value?.status).toBe("incomplete");
    expect(state.canSubmit.value).toBe(false);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(state.persist()).toBe(false);
    expect(state.saveFailed.value).toBe(true);
  });
});
