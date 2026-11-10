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
  it("默认展开标注信息，文件含查询来源，切图保留折叠状态且重开恢复默认", async () => {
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
    expect(dialog.querySelectorAll(".iap-card")).toHaveLength(3);
    expect(dialog.textContent).toContain("等待自动标注");
    expect(dialog.querySelector(".sid-file-information")).toBeNull();
    function toggleFile() {
      [...dialog.querySelectorAll<HTMLElement>(".ant-collapse-header")]
        .find((button) => button.textContent?.trim() === "文件信息")!
        .click();
    }
    toggleFile();
    await vi.waitFor(() =>
      expect(
        dialog.querySelector(".sid-file-information")?.textContent,
      ).toContain("a.jpg"),
    );
    expect(
      dialog.querySelector(".sid-query-information")?.textContent,
    ).toContain("查询来源");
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
    expect(dialog.querySelectorAll(".iap-card")).toHaveLength(3);
  });
  it("三张标注卡片同时展示，枚举多胶囊且长描述不拆分，检测高亮与重试保持", async () => {
    const result: ImageAnnotation = {
      sampleId: "a",
      model: "Qwen2.5-VL-7B-Instruct-AWQ",
      revision: "v",
      schemaVersion: "road-v1",
      width: 1000,
      height: 500,
      caption: "前方道路上有车辆。",
      tags: Object.fromEntries(ROAD_TAG_KEYS.map((key) => [key, "不确定"])),
      objects: [
        { id: "box", label: "car", bbox: [100, 100, 300, 300], score: 0.8 },
      ],
    };
    result.tags.weather = "晴天、阴天";
    result.tags.roadType = "高速公路";
    result.tags.drivableArea = "前方车道可通行，右侧设有护栏。";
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
    const cards = [...dialog.querySelectorAll<HTMLElement>(".iap-card")];
    expect(cards).toHaveLength(3);
    expect(
      cards.map((card) => card.querySelector(".iap-card-title")?.textContent),
    ).toEqual(["图文描述", "结构化标签", "目标检测"]);
    expect(cards[0]?.textContent).toContain(result.caption);
    const weather = [
      ...dialog.querySelectorAll<HTMLElement>(".iap-tag-field"),
    ].find((field) => field.textContent?.includes("天气"))!;
    expect(
      [...weather.querySelectorAll(".ant-tag")].map((tag) => tag.textContent),
    ).toEqual(["晴天", "阴天"]);
    expect(dialog.textContent).toContain(result.tags.drivableArea);
    expect(cards[1]?.querySelectorAll(".iap-tag-field")).toHaveLength(18);
    const tagNames = [...cards[1]!.querySelectorAll(".iap-tag-field > dt")].map(
      (label) => label.textContent,
    );
    expect(tagNames.slice(-2)).toEqual(["通行区域描述", "道路场景描述"]);
    expect(tagNames.slice(0, 16)).toEqual([
      "道路类型",
      "道路形态",
      "天气",
      "光照条件",
      "能见度",
      "路面状态",
      "交通密度",
      "车道线状态",
      "信号灯状态",
      "行人",
      "骑行者",
      "道路障碍物",
      "道路施工",
      "风险等级",
      "风险因素",
      "不确定性说明",
    ]);

    expect(dialog.querySelector(".sid-context")).toBeNull();
    dialog.querySelector<HTMLButtonElement>(".iap-object")!.click();
    await nextTick();
    expect(dialog.querySelector(".dob-box")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    dialog
      .querySelector<HTMLButtonElement>('[aria-label="显示检测框"]')!
      .click();
    await nextTick();
    expect(dialog.querySelector(".detection-overlay")).toBeNull();
    entry.value = {
      status: "done",
      result: {
        ...result,
        objects: [],
        sectionErrors: { objects: "模型目标检测列表无效" },
      },
    };
    await nextTick();
    expect(cards[0]?.textContent).toContain(result.caption);
    expect(cards[1]?.textContent).toContain("高速公路");
    expect(cards[2]?.querySelector('[role="alert"]')?.textContent).toContain(
      "模型目标检测列表无效",
    );
    expect(cards[0]?.querySelector('[role="alert"]')).toBeNull();
    expect(cards[2]?.querySelector(".ant-empty")).toBeNull();
    [...cards[2]!.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("重试标注"))!
      .click();
    expect(retry).toHaveBeenCalledTimes(1);
    entry.value = { status: "running", result: entry.value.result };
    await nextTick();
    expect(cards[0]?.textContent).toContain(result.caption);
    expect(
      cards[2]?.querySelector<HTMLButtonElement>(".ant-btn")?.disabled,
    ).toBe(true);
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
