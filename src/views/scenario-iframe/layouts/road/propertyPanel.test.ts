import { createApp, h, nextTick, reactive, type App } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import PropertyPanel from "./PropertyPanel.vue";
import type { RoadPropertyPanel } from "./types";

// 此处只验证完整面板与输入动作，七类控件由现有表单测试覆盖。
vi.mock("../../templates/PropertyForm.vue", () => ({
  default: { render: () => null },
}));

let app: App | undefined;
let root: HTMLDivElement;
afterEach(() => {
  app?.unmount();
  root?.remove();
});

/** 用真实 Ant 输入和按钮操作验证动作顺序，不读取组件内部实现。 */
function mountPanel(disabled = false) {
  const state = reactive<{
    disabled: boolean;
    objectId: string;
    panel: RoadPropertyPanel;
  }>({
    disabled,
    objectId: "car-1",
    panel: {
      title: "车辆1",
      source: "人工",
      annotator: "",
      createdAt: "",
      trackId: "track-1",
      showTrackId: true,
      showClose: true,
      canQualityComment: true,
    } satisfies RoadPropertyPanel,
  });
  const events: string[] = [];
  root = document.createElement("div");
  document.body.append(root);
  app = createApp({
    render: () =>
      h(PropertyPanel, {
        key: state.objectId,
        panel: state.panel,
        hasProperties: false,
        disabled: state.disabled,
        onClose: () => events.push("close"),
        "onTrack-id-change": (value: string) => {
          events.push(`track:${value}`);
          state.panel.trackId = value;
        },
        "onCopy-track-id": () => events.push("copy"),
        "onQuality-comment": () => events.push("quality"),
      }),
  });
  app.use(i18n);
  app.mount(root);
  return { state, events };
}

/** 通过可访问名称定位按钮，保证没有依赖私有样式或 DOM 层级。 */
function click(name: string) {
  const button = Array.from(root.querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === name ||
      element.textContent?.trim() === name,
  );
  expect(button).toBeDefined();
  button!.click();
}

describe("road 完整属性面板", () => {
  it("全局标签隐藏整块元信息，切回普通对象后恢复缺失占位", async () => {
    const { state } = mountPanel();
    Object.assign(state.panel, {
      title: "天气",
      showMetadata: false,
      showTrackId: false,
      canQualityComment: false,
    });
    await nextTick();
    expect(root.textContent).toContain("天气");
    expect(root.textContent).toContain("暂无属性");
    for (const label of ["标注来源", "标注人", "创建时间", "人工"]) {
      expect(root.textContent).not.toContain(label);
    }
    click("关闭属性面板");
    Object.assign(state.panel, { title: "车辆1", showMetadata: undefined });
    await nextTick();
    for (const label of ["标注来源", "标注人", "创建时间", "人工", "-"]) {
      expect(root.textContent).toContain(label);
    }
  });

  it("没有动态属性时仍显示元信息、追踪 ID 和关闭，复制前提交当前输入", async () => {
    const { events } = mountPanel();
    expect(root.textContent).toContain("车辆1");
    expect(root.textContent).toContain("标注来源");
    expect(root.textContent).toContain("暂无属性");
    const input = root.querySelector("input")!;
    input.value = "track-2";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    input.dispatchEvent(new FocusEvent("blur"));
    click("复制追踪ID");
    click("关闭属性面板");
    expect(events).toEqual(["track:track-2", "copy", "close"]);
  });

  it("只读禁止追踪编辑，仍可关闭、复制和按独立权限打开质检", async () => {
    const { state, events } = mountPanel(true);
    expect(root.querySelector("input")!.disabled).toBe(true);
    click("复制追踪ID");
    click("关闭属性面板");
    click("质检评论");
    expect(events).toEqual(["copy", "close", "quality"]);
    state.panel.canQualityComment = false;
    state.panel.showTrackId = false;
    await nextTick();
    expect(root.querySelector("input")).toBeNull();
    expect(root.textContent).not.toContain("质检评论");
  });

  it("外部撤销和对象切换恢复追踪值，不把未失焦草稿带入新对象", async () => {
    const { state, events } = mountPanel();
    state.panel.trackId = "undo-track";
    await nextTick();
    expect(root.querySelector("input")!.value).toBe("undo-track");
    const input = root.querySelector("input")!;
    input.value = "uncommitted";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    state.objectId = "car-2";
    state.panel = { ...state.panel, title: "车辆2", trackId: "track-3" };
    await nextTick();
    expect(root.querySelector("input")!.value).toBe("track-3");
    expect(root.textContent).toContain("车辆2");
    expect(events).toEqual([]);
  });
});
