import { createApp, defineComponent, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import AnnotationResultPanel from "./AnnotationResultPanel.vue";
import { createInitialImageAnnotationComments } from "../mock-data";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";
import type { ImageAnnotationComment, ImageAnnotationResult } from "../types";

type ResultPanelExpose = {
  toggleObjectDetail: () => void;
  focusResult: (
    result: ImageAnnotationResult,
    options?: {
      preserveTab?: boolean;
      openDetail?: boolean;
      preserveFocus?: boolean;
    },
  ) => Promise<void>;
};

const mountedApps: Array<() => void> = [];

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("AnnotationResultPanel", () => {
  it("异常定位普通对象及全局标签只选中，属性由手动入口打开并保持显隐", async () => {
    const results = createImageAnnotationTestResults().map((result) => ({
      ...result,
      labelName: "",
    }));
    const selectedResultId = ref<string>();
    const panel = ref<ResultPanelExpose>();
    // 模拟页面定位回调，覆盖卡片选择到属性面板的完整组件协作。
    const onValidationSelect = (id: string) => {
      selectedResultId.value = id;
      const result = results.find((item) => item.id === id)!;
      void panel.value?.focusResult(result, { preserveTab: true });
    };
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        ref: panel,
        results,
        selectedResultId: selectedResultId.value,
        showValidation: true,
        onValidationSelect,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="异常校验"]')!
      .click();
    await nextTick();
    for (const result of results) {
      container
        .querySelector<HTMLElement>(`.avl-card[data-result-id="${result.id}"]`)!
        .click();
      await nextTick();
      expect(selectedResultId.value).toBe(result.id);
      expect(container.querySelector(".arp-detail-slot")).toBeNull();
    }
    panel.value?.toggleObjectDetail();
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).not.toBeNull();
    onValidationSelect(results[0]!.id);
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).not.toBeNull();
    panel.value?.toggleObjectDetail();
    await nextTick();
    onValidationSelect(results[1]!.id);
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).toBeNull();
    expect(
      container
        .querySelector('[role="tab"][aria-label="异常校验"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("异常卡片点击及回车、空格按对象ID定位，保留异常校验内容", async () => {
    const onValidationSelect = vi.fn();
    const onSelect = vi.fn();
    const results = createImageAnnotationTestResults().map((result) => ({
      ...result,
      labelName: "",
    }));
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results,
        showValidation: true,
        onValidationSelect,
        onSelect,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="异常校验"]')!
      .click();
    await nextTick();
    const cards = [...container.querySelectorAll<HTMLElement>(".avl-card")];
    expect(cards.length).toBeGreaterThan(1);
    cards[0]!.click();
    expect(onValidationSelect).toHaveBeenLastCalledWith(results[0]!.id);
    cards[1]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(onValidationSelect).toHaveBeenLastCalledWith(results[1]!.id);
    cards[0]!.dispatchEvent(
      new KeyboardEvent("keydown", { key: " ", bubbles: true }),
    );
    expect(onValidationSelect).toHaveBeenCalledTimes(3);
    expect(onValidationSelect).toHaveBeenLastCalledWith(results[0]!.id);
    expect(onSelect).not.toHaveBeenCalled();
    await nextTick();
    expect(container.querySelectorAll(".avl-card")).toHaveLength(cards.length);
    expect(
      container
        .querySelector('[role="tab"][aria-label="异常校验"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("对象删除后所有关联批注置灰，撤回恢复；隐藏对象、样本批注和其他帧对象不误置灰", async () => {
    const results = ref(createImageAnnotationTestResults());
    const allNames = ref<string[] | undefined>();
    const onCommentSelect = vi.fn();
    const comments: ImageAnnotationComment[] = [
      {
        id: "sample",
        order: 1,
        labelName: "样本",
        reason: "样本意见",
        type: "suggestion",
      },
      {
        id: "car-1",
        order: 2,
        labelName: "车辆1",
        reason: "对象意见",
        type: "must-fix",
      },
      {
        id: "car-2",
        order: 3,
        labelName: "车辆1",
        reason: "历史意见",
        type: "suggestion",
      },
      {
        id: "missing",
        order: 4,
        labelName: "已删除对象",
        reason: "保留批注",
        type: "must-fix",
      },
      {
        id: "other-frame",
        order: 5,
        labelName: "其他帧对象",
        reason: "未在当前帧出现",
        type: "must-fix",
      },
    ];
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: results.value,
        existingResultNames: allNames.value,
        comments,
        onCommentSelect,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')!
      .click();
    await nextTick();
    const rows = () => [
      ...container.querySelectorAll<HTMLElement>(".arp-comment"),
    ];
    const deleted = (name: string) =>
      rows()
        .filter(
          (row) =>
            row.querySelector(".arp-comment-label")?.textContent?.trim() ===
            name,
        )
        .every((row) => row.classList.contains("arp-comment--deleted"));
    expect(deleted("已删除对象")).toBe(true);
    expect(deleted("车辆1")).toBe(false);
    expect(deleted("样本")).toBe(false);
    results.value[0]!.visible = false;
    await nextTick();
    expect(deleted("车辆1")).toBe(false);
    const original = [...results.value];
    results.value = results.value.filter((result) => result.id !== "result-1");
    await nextTick();
    expect(deleted("车辆1")).toBe(true);
    expect(rows()).toHaveLength(5);
    rows()
      .find((row) => row.textContent?.includes("对象意见"))!
      .click();
    expect(onCommentSelect).toHaveBeenCalledWith("车辆1");
    results.value = original;
    allNames.value = [
      ...original.map(
        (result) => result.labelName ?? `${result.label}${result.order}`,
      ),
      "其他帧对象",
    ];
    await nextTick();
    expect(deleted("车辆1")).toBe(false);
    expect(deleted("其他帧对象")).toBe(false);
    expect(deleted("已删除对象")).toBe(true);
  });

  it("仅审核批注页签在审核模式提供样本批注入口，保存期间禁用", async () => {
    const isQualityMode = ref(false);
    const storageBusy = ref(false);
    const onSampleComment = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: [],
        isQualityMode: isQualityMode.value,
        storageBusy: storageBusy.value,
        onSampleComment,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    const findButton = () =>
      Array.from(container.querySelectorAll("button")).find(
        (button) => button.getAttribute("aria-label") === "样本批注",
      );
    isQualityMode.value = true;
    await nextTick();
    expect(findButton()).toBeUndefined();
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')!
      .click();
    await nextTick();
    findButton()!.click();
    expect(onSampleComment).toHaveBeenCalledOnce();
    storageBusy.value = true;
    await nextTick();
    expect(findButton()!.disabled).toBe(true);
    isQualityMode.value = false;
    await nextTick();
    expect(findButton()).toBeUndefined();
  });

  it("对象删除按钮独立触发删除，不触发行选择或可见性切换，审核时隐藏", async () => {
    const isQualityMode = ref(false);
    const storageBusy = ref(false);
    const onSelect = vi.fn();
    const onVisibilityChange = vi.fn();
    const onDeleteResult = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: createImageAnnotationTestResults(),
        isQualityMode: isQualityMode.value,
        storageBusy: storageBusy.value,
        onSelect,
        onVisibilityChange,
        onDeleteResult,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    expect(container.querySelectorAll(".arp-result-delete")).toHaveLength(3);
    container
      .querySelector<HTMLButtonElement>('[aria-label="删除对象 车辆1"]')!
      .click();
    expect(onDeleteResult).toHaveBeenCalledWith("result-1");
    expect(onSelect).not.toHaveBeenCalled();
    expect(onVisibilityChange).not.toHaveBeenCalled();
    storageBusy.value = true;
    await nextTick();
    expect(
      container.querySelector<HTMLButtonElement>(
        '[aria-label="删除对象 车辆1"]',
      )!.disabled,
    ).toBe(true);
    isQualityMode.value = true;
    await nextTick();
    expect(container.querySelectorAll(".arp-result-delete")).toHaveLength(0);
  });

  it("审核模式下标签分组和对象的可见性按钮仍可用", async () => {
    const onVisibilityChange = vi.fn();
    const onGroupVisibilityChange = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: createImageAnnotationTestResults(),
        isQualityMode: true,
        onVisibilityChange,
        onGroupVisibilityChange,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());

    container.querySelector<HTMLElement>(".arp-group-eye")!.click();
    container.querySelector<HTMLElement>(".arp-visible")!.click();

    expect(onGroupVisibilityChange).toHaveBeenCalledWith("车辆");
    expect(onVisibilityChange).toHaveBeenCalledWith("result-1");
  });

  it("历史卡片始终显示日期，仅当前审核批次可删除，搜索和删空不改变历史状态", async () => {
    const isQualityMode = ref(false);
    const activeReviewId = ref<string>();
    const storageBusy = ref(false);
    const comments = ref(createInitialImageAnnotationComments());
    const onDeleteComment = vi.fn((id: string) => {
      comments.value = comments.value.filter((comment) => comment.id !== id);
    });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: [],
        comments: comments.value,
        isQualityMode: isQualityMode.value,
        activeReviewId: activeReviewId.value,
        currentReviewer: "当前审核人",
        storageBusy: storageBusy.value,
        onDeleteComment,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container.querySelector<HTMLElement>('[aria-label="审核批注"]')!.click();
    await nextTick();
    expect(container.querySelectorAll("time")).toHaveLength(2);
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    isQualityMode.value = true;
    await nextTick();
    expect(container.querySelectorAll("time")).toHaveLength(2);
    expect(container.textContent).toContain("2026-10-22 10:30:00");
    expect(container.textContent).toContain("2026-10-21 16:20:00");
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(3);
    expect(container.querySelector(".arp-review-date")?.textContent).toBe(
      "审核中",
    );
    expect(container.querySelector(".arp-review-name")?.textContent).toBe(
      "当前审核人",
    );
    expect(
      container.querySelector(".arp-review-empty")?.textContent?.trim(),
    ).toBe("暂无");
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    // 新增的本轮批次独立成卡，历史日期和权限不随首卡顺序变化。
    const review = {
      id: "review-current",
      createdAt: "2026-10-23T10:30:00+08:00",
      reviewer: "当前审核人",
    };
    comments.value.push(
      {
        ...comments.value[0],
        id: "current-1",
        labelName: "当前对象1",
        review,
      },
      {
        ...comments.value[1],
        id: "current-2",
        labelName: "当前对象2",
        review,
      },
    );
    activeReviewId.value = review.id;
    await nextTick();
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(3);
    expect(container.querySelector(".arp-review-empty")).toBeNull();
    expect(container.querySelector(".arp-review-date")?.textContent).toBe(
      "审核中",
    );
    expect(container.querySelectorAll("time")).toHaveLength(2);
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(2);
    expect(
      container
        .querySelectorAll(".arp-review-card")[1]!
        .querySelectorAll(".arp-comment-delete"),
    ).toHaveLength(0);
    storageBusy.value = true;
    await nextTick();
    const deleteButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="删除批注 当前对象1"]',
    )!;
    expect(deleteButton.disabled).toBe(true);
    deleteButton.click();
    expect(onDeleteComment).not.toHaveBeenCalled();
    storageBusy.value = false;
    await nextTick();
    deleteButton.click();
    await nextTick();
    expect(onDeleteComment).toHaveBeenCalledWith("current-1");
    expect(container.textContent).not.toContain("当前对象1");
    expect(container.textContent).toContain("所有标签未贴边。");
    const search = container.querySelector<HTMLInputElement>(
      '[aria-label="搜索批注"]',
    )!;
    search.value = "李四";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(1);
    expect(container.textContent).not.toContain("审核中");
    expect(container.textContent).toContain("2026-10-21 16:20:00");
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    activeReviewId.value = undefined;
    await nextTick();
    expect(container.querySelectorAll("time")).toHaveLength(3);
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    expect(
      container.querySelector(".arp-review-empty")?.textContent?.trim(),
    ).toBe("暂无");
    // 批次结束恢复真实日期；删空当前批次同样不会把历史卡片变为审核中。
    activeReviewId.value = review.id;
    await nextTick();
    container
      .querySelector<HTMLButtonElement>('[aria-label="删除批注 当前对象2"]')!
      .click();
    await nextTick();
    expect(container.querySelectorAll("time")).toHaveLength(2);
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(3);
    expect(
      container.querySelector(".arp-review-empty")?.textContent?.trim(),
    ).toBe("暂无");
    comments.value = [];
    await nextTick();
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(1);
    expect(container.querySelectorAll(".arp-comment-delete")).toHaveLength(0);
    isQualityMode.value = false;
    await nextTick();
    expect(container.querySelectorAll(".arp-review-card")).toHaveLength(0);
  });

  it("同次审核显示一个日期和审核人，卡片中包含多个对象批注并支持搜索", async () => {
    const review = {
      id: "review-1",
      createdAt: "2026-10-22T09:30:00+08:00",
      reviewer: "王审核",
    };
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: [],
        comments: [
          {
            id: "c1",
            order: 1,
            labelName: "车辆1",
            type: "must-fix",
            reason: "修正边框",
            review,
          },
          {
            id: "c2",
            order: 2,
            labelName: "行人1",
            type: "suggestion",
            reason: "补充遮挡信息",
            review,
          },
        ],
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')
      ?.click();
    await nextTick();
    expect(container.querySelectorAll("article")).toHaveLength(1);
    expect(container.querySelectorAll("time")).toHaveLength(1);
    expect(container.textContent?.match(/王审核/g)).toHaveLength(1);
    expect(container.textContent).toContain("车辆1必须修改修正边框");
    expect(container.textContent).toContain("行人1建议修改补充遮挡信息");
    const search = container.querySelector<HTMLInputElement>(
      '[aria-label="搜索批注"]',
    )!;
    search.value = "遮挡";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.textContent).toContain("行人1");
    expect(container.textContent).not.toContain("车辆1");
    expect(container.textContent).toContain("王审核");
  });

  it("父页面恢复空批注或保存新批注时，面板同步当前样本记录", async () => {
    const comments = ref<ImageAnnotationComment[]>([]);
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, { results: [], comments: comments.value }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')
      ?.click();
    await nextTick();
    expect(container.textContent).not.toContain("框选范围");
    comments.value = [
      {
        id: "saved-comment",
        order: 1,
        labelName: "车辆1",
        reason: "已保存的当前样本批注",
        type: "suggestion",
      },
    ];
    await nextTick();
    expect(container.textContent).toContain("已保存的当前样本批注");
    comments.value = [];
    await nextTick();
    expect(container.textContent).not.toContain("已保存的当前样本批注");
  });
  it("点击审核评论时发出对象定位事件", async () => {
    const onCommentSelect = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(() =>
      h(AnnotationResultPanel, {
        results: [],
        comments: [
          {
            id: "comment-1",
            order: 1,
            labelName: "车辆1",
            reason: "车牌号未填写",
            type: "must-fix",
          },
        ],
        onCommentSelect,
      }),
    );
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')
      ?.click();
    await nextTick();
    container.querySelector<HTMLElement>(".arp-comment")?.click();
    expect(onCommentSelect).toHaveBeenCalledWith("车辆1");
  });
  it("聚焦对象时切回标注对象并打开对象属性", async () => {
    const result: ImageAnnotationResult = {
      id: "result-1",
      label: "车辆",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      visible: true,
      isAiSuggestion: false,
    };
    const selectedResultId = ref<string>();
    const panel = ref<ResultPanelExpose>();
    const host = defineComponent({
      setup: () => () =>
        h(AnnotationResultPanel, {
          ref: panel,
          results: [result],
          selectedResultId: selectedResultId.value,
        }),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(host);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());

    const commentsTab = container.querySelector<HTMLElement>(
      '[role="tab"][aria-label="审核批注"]',
    );
    commentsTab?.click();
    await nextTick();
    expect(
      container.querySelector(".arp-panel-stack .arp-header strong")
        ?.textContent,
    ).toBe("审核批注");
    // 未选中对象时快捷入口不改变隐藏状态。
    panel.value?.toggleObjectDetail();
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).toBeNull();

    selectedResultId.value = result.id;
    await nextTick();
    await panel.value?.focusResult(result, { openDetail: true });
    await nextTick();

    expect(
      container.querySelector(".arp-panel-stack .arp-header strong")
        ?.textContent,
    ).toBe("标注对象");
    expect(container.textContent).toContain("对象属性");
    const focusedResult = container.querySelector<HTMLElement>(
      '[data-result-id="result-1"]',
    );
    expect(focusedResult?.classList.contains("arp-result--selected")).toBe(
      true,
    );
    expect(document.activeElement).toBe(focusedResult);

    vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();
    commentsTab?.focus();
    await panel.value?.focusResult(result, {
      preserveTab: true,
      preserveFocus: true,
    });
    expect(document.activeElement).toBe(commentsTab);
    expect(focusedResult?.scrollIntoView).toHaveBeenLastCalledWith({
      block: "nearest",
    });

    container
      .querySelector<HTMLElement>('[role="tab"][aria-label="审核批注"]')
      ?.click();
    await nextTick();
    await panel.value?.focusResult(result, { preserveTab: true });
    await nextTick();
    expect(
      container.querySelector(".arp-panel-stack .arp-header strong")
        ?.textContent,
    ).toBe("审核批注");
    // 快捷入口只切换详情，不取消选择，也不把审核批注页签切回对象列表。
    panel.value?.toggleObjectDetail();
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).toBeNull();
    panel.value?.toggleObjectDetail();
    await nextTick();
    expect(container.querySelector(".arp-detail-slot")).not.toBeNull();
    expect(selectedResultId.value).toBe(result.id);
    expect(
      container.querySelector(".arp-panel-stack .arp-header strong")
        ?.textContent,
    ).toBe("审核批注");
  });
});
