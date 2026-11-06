import { createApp, h, nextTick, ref, type Ref } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { matchesDraft, useValidationDraft } from "./useValidationDraft";

/** 在真实组件生命周期中挂载缓存，避免绕过 onMounted 的行为。 */
function mountDraft(fields: Record<string, Ref<unknown>>) {
  const app = createApp({
    setup() {
      useValidationDraft("test", fields);
      return () => h("div");
    },
  });
  app.mount(document.createElement("div"));
  return app;
}

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("恢复会话表单并缓存后续编辑，不触发业务动作", async () => {
  sessionStorage.setItem(
    "scenario-panel-validation:v1:test",
    JSON.stringify({
      url: "embodied/1/2",
      cards: [{ id: 3, platform: "label" }],
    }),
  );
  const url = ref("");
  const cards = ref([{ id: 1, platform: "label" }]);
  const app = mountDraft({ url, cards });
  try {
    expect(url.value).toBe("embodied/1/2");
    expect(cards.value[0]?.id).toBe(3);
    url.value = "embodied/4/5";
    cards.value = [];
    await nextTick();
    expect(
      JSON.parse(sessionStorage.getItem("scenario-panel-validation:v1:test")!),
    ).toEqual({ url: "embodied/4/5", cards: [] });
  } finally {
    app.unmount();
  }
});

it("拒绝类型错误或残缺的卡片，允许已移除全部卡片的草稿", () => {
  const sample = [{ id: 1, platform: "label" }];
  expect(matchesDraft([{ id: "bad", platform: "label" }], sample)).toBe(false);
  expect(matchesDraft([{ id: 2 }], sample)).toBe(false);
  expect(matchesDraft([], sample)).toBe(true);
});

it.each(["损坏", "禁用"])("缓存%s时仍可编辑", async (failure) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  sessionStorage.setItem("scenario-panel-validation:v1:test", "bad JSON");
  if (failure === "禁用") {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
  }
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("quota");
  });
  const url = ref("default");
  const app = mountDraft({ url });
  try {
    expect(url.value).toBe("default");
    url.value = "edited";
    await nextTick();
    expect(url.value).toBe("edited");
    expect(warn).toHaveBeenCalled();
  } finally {
    app.unmount();
  }
});
