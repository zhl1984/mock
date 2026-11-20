import { effectScope, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { useFunctionPanels } from "./useFunctionPanels";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((stop) => stop()));

/** 隔离每个布局会话，关闭作用域时移除观察器。 */
function createPanels(showAttributes = false) {
  const scope = effectScope();
  const panels = scope.run(() =>
    useFunctionPanels(
      () => true,
      () => showAttributes,
    ),
  )!;
  cleanups.push(() => scope.stop());
  return panels;
}

describe("功能面板停靠状态", () => {
  it("已是常规的面板仍可通过模式命令立即激活，关闭后也会重新展开", () => {
    const state = createPanels(true);
    state.setMode("comments", "unfixed");
    expect(state.unfixedActiveTab.value).toBe("comments");
    expect(state.panels.value).toEqual([{ tab: "comments", mode: "unfixed" }]);
    state.close("comments");
    expect(state.dockedOpen.value).toBe(false);
    state.setMode("comments", "unfixed");
    expect(state.dockedOpen.value).toBe(true);
    expect(state.unfixedActiveTab.value).toBe("comments");
    expect(state.panels.value).toEqual([{ tab: "comments", mode: "unfixed" }]);
  });

  it.each(["fixed", "floating"] as const)(
    "从%s返回常规立即显示目标，包含原非固定区已关闭的情况",
    (mode) => {
      for (const target of [
        "results",
        "attributes",
        "comments",
        "validation",
      ] as const) {
        const state = createPanels(true);
        const other = target === "results" ? "comments" : "results";
        state.setMode(target, mode);
        state.open(other);
        state.setMode(target, "unfixed");
        expect(state.unfixedActiveTab.value).toBe(target);
        expect(state.panels.value).toEqual([{ tab: target, mode: "unfixed" }]);
        expect(state.railTabs.value).toContain(target);
        state.setMode(target, mode);
        state.open(other);
        state.close(other);
        expect(state.unfixedActiveTab.value).toBeNull();
        state.setMode(target, "unfixed");
        expect(state.dockedOpen.value).toBe(true);
        expect(state.unfixedActiveTab.value).toBe(target);
        expect(state.panels.value).toEqual([{ tab: target, mode: "unfixed" }]);
      }
    },
  );

  it("对象属性默认关闭，首次打开为悬窗，其他功能默认非固定且会话重开保留形态", () => {
    const state = createPanels(true);
    expect(state.panels.value).toEqual([{ tab: "results", mode: "unfixed" }]);
    expect(state.railTabs.value).toContain("attributes");
    state.open("attributes");
    expect(state.panels.value).toEqual([
      { tab: "results", mode: "unfixed" },
      { tab: "attributes", mode: "floating" },
    ]);
    expect(state.railTabs.value).not.toContain("attributes");
    expect(state.unfixedActiveTab.value).toBe("results");
    for (const tab of ["comments", "validation", "results"] as const) {
      state.open(tab);
      expect(state.panels.value).toContainEqual({ tab, mode: "unfixed" });
      expect(state.panels.value).toContainEqual({
        tab: "attributes",
        mode: "floating",
      });
    }
    state.close("attributes");
    expect(state.railTabs.value).toContain("attributes");
    state.open("attributes");
    expect(state.panels.value).toContainEqual({
      tab: "attributes",
      mode: "floating",
    });
    state.setMode("attributes", "fixed");
    state.close("attributes");
    state.open("attributes");
    expect(state.panels.value).toContainEqual({
      tab: "attributes",
      mode: "fixed",
    });
    const fresh = createPanels(true);
    expect(fresh.panels.value).toEqual([{ tab: "results", mode: "unfixed" }]);
    fresh.open("attributes");
    expect(fresh.panels.value).toContainEqual({
      tab: "attributes",
      mode: "floating",
    });
  });

  it("默认非固定，固定后切换只更新非固定区，解除固定和关闭恢复入口", () => {
    const state = createPanels();
    expect(state.railTabs.value).toEqual(["results", "comments", "validation"]);
    state.setMode("results", "fixed");
    expect(state.railTabs.value).toEqual(["comments", "validation"]);
    state.open("validation");
    expect(state.panels.value).toEqual([
      { tab: "validation", mode: "unfixed" },
      { tab: "results", mode: "fixed" },
    ]);
    state.setMode("comments", "fixed");
    expect(state.panels.value.map((pane) => pane.tab)).toEqual([
      "validation",
      "results",
      "comments",
    ]);
    state.close("validation");
    expect(state.dockedOpen.value).toBe(true);
    expect(state.unfixedActiveTab.value).toBeNull();
    expect(state.panels.value.map((pane) => pane.tab)).toEqual([
      "results",
      "comments",
    ]);
    state.setMode("results", "unfixed");
    expect(state.activeTab.value).toBe("results");
    expect(state.railTabs.value).toContain("results");
    state.close("comments");
    expect(state.railTabs.value).toContain("comments");
    expect(state.panels.value).toEqual([{ tab: "results", mode: "unfixed" }]);
    state.open("comments");
    expect(state.panels.value).toEqual([
      { tab: "results", mode: "unfixed" },
      { tab: "comments", mode: "fixed" },
    ]);
    expect(state.unfixedActiveTab.value).toBe("results");
  });

  it("全部固定仍保持面板展开，关闭固定不自动抢占非固定区", () => {
    const state = createPanels();
    for (const tab of state.railTabs.value) state.setMode(tab, "fixed");
    expect(state.railTabs.value).toEqual([]);
    expect(state.dockedOpen.value).toBe(true);
    expect(state.panels.value).toHaveLength(3);
    state.close("results");
    expect(state.railTabs.value).toEqual(["results"]);
    expect(state.panels.value.map((pane) => pane.tab)).toEqual([
      "comments",
      "validation",
    ]);
    state.open("results");
    expect(state.panels.value.map((pane) => pane.tab)).toEqual([
      "results",
      "comments",
      "validation",
    ]);
  });

  it("悬窗独立且不重复，关闭最后一个停靠面板释放宽度，刷新会话恢复默认", async () => {
    const state = createPanels();
    state.setMode("results", "floating");
    expect(state.railTabs.value).not.toContain("results");
    state.open("validation");
    state.open("results");
    expect(state.panels.value).toContainEqual({
      tab: "results",
      mode: "floating",
    });
    expect(state.railTabs.value).not.toContain("results");
    expect(state.activeTab.value).toBe("validation");
    expect(state.frontTab.value).toBe("results");
    expect(state.panels.value).toEqual([
      { tab: "validation", mode: "unfixed" },
      { tab: "results", mode: "floating" },
    ]);
    state.close("validation");
    expect(state.dockedOpen.value).toBe(false);
    state.setMode("results", "fixed");
    expect(state.dockedOpen.value).toBe(true);
    state.setMode("results", "floating");
    state.close("results");
    expect(state.railTabs.value).toContain("results");
    state.open("results");
    expect(
      state.panels.value.filter((pane) => pane.tab === "results"),
    ).toHaveLength(1);
    await nextTick();
    expect(createPanels().panels.value).toEqual([
      { tab: "results", mode: "unfixed" },
    ]);
  });
});
