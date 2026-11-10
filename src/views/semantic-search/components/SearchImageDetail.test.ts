import { createApp, h, nextTick, ref, type VNode } from "vue";
import { createPinia } from "pinia";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Page from "./SearchImageDetail.vue";
import {
  ROAD_TAG_KEYS,
  type ImageAnnotation,
  type TemporaryAnnotation,
} from "@/api/semantic-search/annotation";
let dispose = () => {};
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());
/** 两组用例共用挂载和清理，保证同一图片详情环境。 */
function mountPreview(render: () => VNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render });
  app.use(createPinia()).use(i18n).use(Antd);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
}

describe("检索图片统一详情预览", () => {
  it("翻图保留信息分类，关闭重开恢复标注优先，等待状态不混入文件信息", async () => {
    const current = ref<string | undefined>("a");
    mountPreview(() =>
      h(Page, {
        sampleId: current.value,
        ids: ["a", "b"],
        showAnnotations: true,
        annotationEnabled: true,
        images: [
          { id: "a", name: "a.jpg", url: "/a.jpg" },
          { id: "b", name: "b.jpg", url: "/b.jpg" },
        ],
        onMove: (id: string) => {
          current.value = id;
        },
      }),
    );
    await nextTick();
    let dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("等待自动标注");
    expect(dialog.querySelector(".sid-file-information")).toBeNull();
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "文件信息")!
      .click();
    await vi.waitFor(() =>
      expect(
        dialog.querySelector(".sid-file-information")?.textContent,
      ).toContain("a.jpg"),
    );
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(
      dialog.querySelector(".sid-file-information")?.textContent,
    ).toContain("b.jpg");
    current.value = undefined;
    await nextTick();
    current.value = "a";
    await nextTick();
    dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector(".sid-file-information")).toBeNull();
    expect(dialog.textContent).toContain("等待自动标注");
  });
  it("优先展示标注，分类互斥切换，检测框高亮且失败可重试", async () => {
    const result: ImageAnnotation = {
      sampleId: "a",
      model: "Qwen2.5-VL-7B-Instruct-AWQ",
      revision: "v",
      schemaVersion: "road-v1",
      width: 1000,
      height: 500,
      caption: "前方道路上有车辆。",
      tags: Object.fromEntries(
        ROAD_TAG_KEYS.map((key) => [key, "不确定"]),
      ) as ImageAnnotation["tags"],
      objects: [
        { id: "box", label: "car", bbox: [100, 100, 300, 300], score: 0.8 },
      ],
    };
    result.tags.roadType = "高速公路";
    const entry = ref<TemporaryAnnotation>({ status: "done", result });
    const retry = vi.fn();
    mountPreview(() =>
      h(Page, {
        sampleId: "a",
        ids: ["a"],
        images: [
          {
            id: "a",
            name: "road.jpg",
            url: "/a.jpg",
            width: 1000,
            height: 500,
          },
        ],
        annotation: entry.value,
        annotationEnabled: true,
        showAnnotations: true,
        onRetryAnnotation: retry,
      }),
    );
    await nextTick();
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("目标检测");
    expect(dialog.textContent).toContain("图文描述");
    expect(dialog.textContent).toContain("结构化标签");
    expect(dialog.textContent).toContain("模型自评");
    expect(dialog.querySelector(".sid-file-information")).toBeNull();
    expect(dialog.querySelector(".sid-context")).toBeNull();
    const target = dialog.querySelector<HTMLButtonElement>(".iap-object")!;
    expect(target.textContent).toContain("0.80");
    target.click();
    await nextTick();
    expect(dialog.querySelector(".dob-box")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    const toggle = dialog.querySelector<HTMLButtonElement>(
      '[aria-label="显示检测框"]',
    )!;
    toggle.click();
    await nextTick();
    expect(dialog.querySelector(".detection-overlay")).toBeNull();
    expect(dialog.querySelector("img.sid-original")).not.toBeNull();
    const captionTab = [
      ...dialog.querySelectorAll<HTMLElement>('[role="tab"]'),
    ].find((tab) => tab.textContent?.includes("图文描述"))!;
    captionTab.click();
    await vi.waitFor(() =>
      expect(dialog.textContent).toContain("前方道路上有车辆。"),
    );
    expect(dialog.querySelector(".iap-object")).toBeNull();
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent?.includes("结构化标签"))!
      .click();
    await vi.waitFor(() => expect(dialog.textContent).toContain("高速公路"));
    expect(dialog.textContent).not.toContain("前方道路上有车辆。");
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "文件信息")!
      .click();
    await vi.waitFor(() =>
      expect(dialog.querySelector(".sid-file-information")).not.toBeNull(),
    );
    expect(dialog.querySelector(".image-annotation-panel")).toBeNull();
    expect(
      dialog.querySelector(".sid-file-information")?.textContent,
    ).not.toContain("向量相似度");
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "查询来源")!
      .click();
    await nextTick();
    expect(dialog.querySelector(".sid-file-information")).toBeNull();
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "标注内容")!
      .click();
    await vi.waitFor(() => expect(dialog.textContent).toContain("高速公路"));
    entry.value = { status: "failed", error: "模型繁忙" };
    await nextTick();
    expect(dialog.textContent).toContain("模型繁忙");
    [...dialog.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("重试标注"))!
      .click();
    expect(retry).toHaveBeenCalledTimes(1);
  });
  it("检测失败仍可切换查看有效描述和标签，错误仅出现在检测页", async () => {
    const retry = vi.fn();
    const result: ImageAnnotation = {
      sampleId: "a",
      model: "Qwen2.5-VL-7B-Instruct-AWQ",
      revision: "v",
      schemaVersion: "road-v1",
      width: 100,
      height: 50,
      caption: "前方道路有车辆，路边有护栏。",
      tags: Object.fromEntries(ROAD_TAG_KEYS.map((key) => [key, "晴天"])),
      objects: [],
      sectionErrors: { objects: "模型目标检测列表无效" },
    };
    mountPreview(() =>
      h(Page, {
        sampleId: "a",
        ids: ["a"],
        images: [{ id: "a", name: "road.jpg", url: "/a.jpg" }],
        annotation: { status: "done", result },
        annotationEnabled: true,
        showAnnotations: true,
        onRetryAnnotation: retry,
      }),
    );
    await nextTick();
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      "模型目标检测列表无效",
    );
    expect(dialog.querySelector(".ant-empty")).toBeNull();
    [...dialog.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("重试标注"))!
      .click();
    expect(retry).toHaveBeenCalledTimes(1);
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "图文描述")!
      .click();
    await vi.waitFor(() =>
      expect(dialog.textContent).toContain(result.caption),
    );
    expect(dialog.querySelector('[role="alert"]')).toBeNull();
    [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
      .find((tab) => tab.textContent === "结构化标签")!
      .click();
    await vi.waitFor(() =>
      expect(dialog.querySelectorAll(".iap-description")).toHaveLength(18),
    );
    expect(dialog.querySelector('[role="alert"]')).toBeNull();
  });
  it("展示真实存储路径替代样本标识，缺失不以ID或访问URL冒充", async () => {
    const images = ref<
      { id: string; name: string; url: string; objectKey?: string }[]
    >([
      {
        id: "sample-id",
        name: "road.jpg",
        url: "/files/sample-id",
        objectKey: "road-images/original/road.jpg",
      },
    ]);
    mountPreview(() =>
      h(Page, {
        sampleId: "sample-id",
        ids: ["sample-id"],
        images: images.value,
      }),
    );
    await nextTick();
    const content = document.body.querySelector(".sid-file-information")!;
    expect(content.textContent).toContain("存储路径");
    expect(content.textContent).toContain("road-images/original/road.jpg");
    expect(content.textContent).not.toContain("样本标识");
    images.value = [
      { id: "sample-id", name: "road.jpg", url: "/files/sample-id" },
    ];
    await nextTick();
    expect(content.textContent).toContain("--");
    expect(content.textContent).not.toContain("sample-id");
  });
  it("同一层展示原图信息、缩略图和导航，点击图片不嵌套预览，Esc关闭并恢复滚动", async () => {
    const current = ref<string | undefined>("img-001");
    const initialOverflow = document.body.style.overflow;
    mountPreview(() =>
      h(Page, {
        sampleId: current.value,
        ids: ["img-001", "img-002"],
        onMove: (id: string) => {
          current.value = id;
        },
        onClose: () => {
          current.value = undefined;
        },
      }),
    );
    await nextTick();
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("分辨率");
    expect(dialog.querySelector("img[alt]")).not.toBeNull();
    const thumbs = dialog.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="查看 img-"]',
    );
    expect(thumbs).toHaveLength(2);
    const rotate =
      dialog.querySelector<HTMLButtonElement>('[aria-label="旋转"]');
    expect(rotate).not.toBeNull();
    rotate!.click();
    await nextTick();
    expect(
      dialog.querySelector<HTMLElement>(".sid-image-frame")?.style.transform,
    ).toContain("90deg");
    dialog.querySelector<HTMLButtonElement>('[aria-label="原图"]')!.click();
    await nextTick();
    expect(
      dialog.querySelector<HTMLButtonElement>('[aria-label="下载"]'),
    ).not.toBeNull();
    dialog.querySelector("img")!.click();
    await nextTick();
    expect(document.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(current.value).toBe("img-002");
    expect(
      dialog.querySelector('[aria-current="true"]')?.getAttribute("aria-label"),
    ).toBe("查看 img-002");
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(current.value).toBeUndefined();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe(initialOverflow);
  });
});
