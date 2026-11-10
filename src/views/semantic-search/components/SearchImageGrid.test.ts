import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    images: [{ id: "a", name: "first.jpg", url: "/a.jpg" }],
  }),
}));
vi.mock("@/api/semantic-search", () => ({
  resolveSearchImageUrl: (url: string) => url,
}));
import Grid from "./SearchImageGrid.vue";
let dispose = () => {};
afterEach(() => dispose());
it.each([false, true])(
  "pool membership removes duplicate status and add action, preserves preview/removal, removable=%s",
  async (removable) => {
    const candidates = ref<string[]>([]);
    const open = vi.fn();
    const remove = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(Grid, {
          ids: ["a"],
          selected: [],
          candidateIds: candidates.value,
          removable,
          onOpen: open,
          onRemove: remove,
        }),
    });
    app.use(Antd).use(i18n);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    if (!removable)
      expect(
        container.querySelector('button[aria-label="加入候选库"]'),
      ).not.toBeNull();
    candidates.value = ["a"];
    await nextTick();
    expect(container.textContent).not.toContain("已入候选");
    expect(
      container.querySelector('button[aria-label="加入候选库"]'),
    ).toBeNull();
    container
      .querySelector<HTMLButtonElement>('button[aria-label="查看 first.jpg"]')!
      .click();
    expect(open).toHaveBeenCalledWith("a");
    if (removable) {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="移除"]')!
        .click();
      expect(remove).toHaveBeenCalledWith("a");
    }
  },
);
