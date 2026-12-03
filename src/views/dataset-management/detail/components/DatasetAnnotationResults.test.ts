import { createApp, h, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { i18n } from "@/locales";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatasetAnnotationResult } from "@/api/dataset-annotations";
import { publishedResult as result } from "../result-test-fixtures";
import Results from "./DatasetAnnotationResults.vue";

const api = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/api/dataset-annotations", () => ({
  getDatasetAnnotationResults: api.load,
}));
let dispose = () => {};

/** 使用真实Ant选择器和折叠组，仅隔离异步业务API。 */
async function mountResults() {
  const props = reactive({
    datasetId: 12,
    sampleId: "7",
    selectedObject: undefined as string | undefined,
  });
  const selected: Array<DatasetAnnotationResult | null> = [];
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp({
    render: () =>
      h(
        Results,
        {
          ...props,
          onSelect: (value: DatasetAnnotationResult | null) =>
            selected.push(value),
          onSelectObject: (id: string) => {
            props.selectedObject = id;
          },
        },
        {
          "file-information": () =>
            h("p", { "data-file-information": true }, "原文件信息"),
        },
      ),
  });
  app.use(Antd).use(i18n);
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  await nextTick();
  return { root, selected, app, props };
}

/** 从真实下拉菜单选择项目或固定发布版本。 */
async function choose(root: HTMLElement, label: string, option: string) {
  root
    .querySelector(`[aria-label="${label}"]`)
    ?.closest(".ant-select")
    ?.querySelector(".ant-select-selector")
    ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() =>
    expect(
      document.querySelector(`.ant-select-item-option[title="${option}"]`),
    ).not.toBeNull(),
  );
  document
    .querySelector<HTMLElement>(`.ant-select-item-option[title="${option}"]`)!
    .click();
  await nextTick();
}

beforeEach(() => {
  api.load.mockReset().mockResolvedValue([]);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addListener() {}, removeListener() {} }),
  });
});
afterEach(() => {
  dispose();
  vi.clearAllMocks();
});

describe("数据集样本标注分组", () => {
  it("纯文本结果不显示标签和检测占位", async () => {
    const value = result("caption");
    value.result = {
      raw: "图片中文描述",
      current: "图片中文描述",
      caption: "图片中文描述",
      objects: [],
      tags: {},
      history: [],
    };
    api.load.mockResolvedValue([value]);
    const { root } = await mountResults();
    await vi.waitFor(() => expect(root.textContent).toContain("图片中文描述"));
    expect(root.textContent).not.toContain("结构化标签");
    expect(root.textContent).not.toContain("目标检测");
  });
  it("五个栏目同级可折叠，仅已有大模型内容按工作台视图展示", async () => {
    const value = result("model-result");
    value.result.tags = { roadType: "普通道路", riskLevel: "中" };
    value.result.caption = "原样本完整描述";
    api.load.mockResolvedValue([value]);
    const { root, selected } = await mountResults();
    await vi.waitFor(() => expect(selected.at(-1)?.id).toBe(value.id));
    const collapse = root.querySelector(".ant-collapse")!;
    const panels = [...collapse.children].filter((node) =>
      node.classList.contains("ant-collapse-item"),
    );
    expect(
      panels.map((node) =>
        node.querySelector(".ant-collapse-header")?.textContent?.trim(),
      ),
    ).toEqual(["标签模板标注", "COCO标注", "大模型标注", "其他", "文件信息"]);
    expect(root.querySelector(".llm-annotation-result")).not.toBeNull();
    expect(root.textContent).toContain("图文描述");
    expect(root.textContent).toContain("结构化标签");
    expect(root.textContent).toContain("目标检测");
    expect(root.textContent).toContain("道路类型");
    expect(root.textContent).toContain("普通道路");
    expect(root.textContent).toContain("原样本完整描述");
    expect(root.textContent).not.toContain("生成方式");
    expect(root.textContent).not.toContain("发布时间");
    expect(root.querySelector("input, textarea")).toBeNull();
    panels[4]!.querySelector<HTMLElement>(".ant-collapse-header")!.click();
    await nextTick();
    expect(root.querySelector("[data-file-information]")).not.toBeNull();
    expect(selected.at(-1)).toBeNull();
    panels[4]!.querySelector<HTMLElement>(".ant-collapse-header")!.click();
    await nextTick();
    expect(
      panels[4]!
        .querySelector(".ant-collapse-header")
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
    for (const index of [0, 1, 3]) {
      panels[index]!.querySelector<HTMLElement>(
        ".ant-collapse-header",
      )!.click();
      await nextTick();
      expect(selected.at(-1)).toBeNull();
      expect(
        root.querySelector(".ant-collapse-item-active .llm-annotation-result"),
      ).toBeNull();
      expect(root.textContent).toContain("暂无已发布标注");
    }
  });

  it("四类来源分别展示自己的记录，组内版本不混用且叠框同步", async () => {
    const template = {
      ...result("template-v1", "SOURCE", 1),
      sourceType: "template" as const,
    };
    const coco = {
      ...result("coco-v1", "SOURCE", 1),
      sourceType: "coco" as const,
    };
    const other = {
      ...result("other-v1", "OTHER", 1),
      sourceType: "other" as const,
    };
    api.load.mockResolvedValue([
      template,
      coco,
      other,
      result("llm-old", "SOURCE", 1),
      result("llm-new", "SOURCE", 2),
    ]);
    const { root, selected } = await mountResults();
    await vi.waitFor(() => expect(selected.at(-1)?.id).toBe("llm-new"));
    await choose(root, "结果版本", "v1");
    expect(selected.at(-1)?.id).toBe("llm-old");
    for (const [label, id, source] of [
      ["标签模板标注", "template-v1", "template"],
      ["COCO标注", "coco-v1", "coco"],
      ["其他", "other-v1", "other"],
      ["大模型标注", "llm-new", "llm"],
    ]) {
      [...root.querySelectorAll<HTMLElement>(".ant-collapse-header")]
        .find((node) => node.textContent?.includes(label!))!
        .click();
      await nextTick();
      expect(selected.at(-1)).toMatchObject({ id, sourceType: source });
      expect(
        root.querySelector(`[aria-label="选择目标 ${id}"]`),
      ).not.toBeNull();
      expect(
        root.querySelector(
          '.ant-collapse-item-active [aria-label="选择目标 llm-old"]',
        ),
      ).toBeNull();
    }
    [...root.querySelectorAll<HTMLElement>(".ant-collapse-header")]
      .find((node) => node.textContent?.includes("大模型标注"))!
      .click();
    await nextTick();
    expect(selected.at(-1)).toBeNull();
  });

  it("原始输出和修改记录属于所选样本版本，切换不混用历史", async () => {
    const old = result("old", "P1", 1);
    const latest = result("new", "P1", 2);
    latest.result.history = [
      {
        actor: "样本审核人",
        at: "2026-11-16T09:00:00Z",
        before: { caption: "原描述" },
        after: { caption: "修订描述" },
      },
    ];
    const snapshot = structuredClone(latest);
    api.load.mockResolvedValue([latest, old]);
    const { root, selected } = await mountResults();
    await vi.waitFor(() => expect(selected.at(-1)?.id).toBe("new"));
    expect(root.textContent).toContain("样本审核人");
    expect(root.textContent).toContain("原描述");
    expect(root.textContent).toContain("修订描述");
    expect(root.textContent).toContain("2026-11-16");
    expect(root.textContent).toContain('"label": "new"');
    await choose(root, "结果版本", "v1");
    expect(root.textContent).toContain("尚无修订记录");
    expect(root.textContent).not.toContain("样本审核人");
    expect(root.textContent).toContain('"label": "old"');
    expect(latest).toEqual(snapshot);
  });

  it("显示四类真实来源空态，不伪造模板或COCO标注", async () => {
    const { root, selected } = await mountResults();
    await vi.waitFor(() =>
      expect(root.textContent).toContain("暂无已发布标注"),
    );
    for (const label of ["标签模板标注", "COCO标注", "大模型标注", "其他"])
      expect(root.textContent).toContain(label);
    expect(api.load).toHaveBeenCalledWith(12, "7");
    expect(selected.at(-1)).toBeNull();
  });
  it.each([
    { name: "数据集", datasetId: 13, sampleId: "7" },
    { name: "样本", datasetId: 12, sampleId: "8" },
  ])(
    "切换$name后丢弃旧响应，不能恢复旧画布",
    async ({ datasetId, sampleId }) => {
      let finish!: (value: DatasetAnnotationResult[]) => void;
      api.load.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      const { props, selected } = await mountResults();
      props.datasetId = datasetId;
      props.sampleId = sampleId;
      api.load.mockResolvedValueOnce([
        { ...result("current"), datasetId, sampleId },
      ]);
      await vi.waitFor(() => expect(selected.at(-1)?.id).toBe("current"));
      finish([result("stale")]);
      await nextTick();
      expect(selected.at(-1)?.id).toBe("current");
      expect(api.load).toHaveBeenLastCalledWith(datasetId, sampleId);
    },
  );
  it("失败后可以重试，错误结果不保留画布来源", async () => {
    api.load.mockRejectedValueOnce(new Error("network"));
    const { root, selected } = await mountResults();
    await vi.waitFor(() =>
      expect(root.textContent).toContain("标注结果加载失败"),
    );
    expect(selected.at(-1)).toBeNull();
    api.load.mockResolvedValueOnce([result("retried")]);
    root.querySelector<HTMLButtonElement>('[aria-label="重试"]')!.click();
    await vi.waitFor(() => expect(selected.at(-1)?.id).toBe("retried"));
  });
  it("默认最新发布版本，项目和版本切换同步发送唯一画布来源", async () => {
    api.load.mockResolvedValue([
      result("old", "P1", 1),
      result("new", "P1", 2),
      result("other", "P2", 3),
    ]);
    const { root, selected } = await mountResults();
    await vi.waitFor(() => expect(selected.at(-1)?.id).toBe("other"));
    await choose(root, "来源项目", "P1");
    expect(selected.at(-1)?.id).toBe("new");
    expect(root.textContent).toContain("sunny");
    expect(root.textContent).toContain("目标检测");
    await choose(root, "结果版本", "v1");
    expect(selected.at(-1)?.id).toBe("old");
    const template = [
      ...root.querySelectorAll<HTMLElement>(".ant-collapse-header"),
    ].find((node) => node.textContent?.includes("标签模板标注"))!;
    template.click();
    await nextTick();
    expect(selected.at(-1)).toBeNull();
  });

  it.each([
    { groupLabel: "标签模板标注", sourceType: "template" as const },
    { groupLabel: "COCO标注", sourceType: "coco" as const },
  ])(
    "$groupLabel 按全局标签、标签组、属性顺序展示，点击对象联动切换属性且不显示评分占位",
    async ({ groupLabel, sourceType }) => {
      const tpl = {
        ...result(`${sourceType}-demo`, "TPL", 1),
        sourceType,
      };
      tpl.result.caption = "天气晴转多云，傍晚商业街出入口固定监控场景。";
      tpl.result.tags = {};
      tpl.result.objects = [
        {
          id: "obj-female",
          label: "行人-女性",
          bbox: [10, 10, 100, 200],
          geometry: "rectangle",
          score: null,
          attributes: { 性别: "女", 上衣颜色: "卡其色" },
        },
        {
          id: "obj-rider",
          label: "行人-骑手",
          bbox: [120, 20, 220, 220],
          geometry: "rectangle",
          score: null,
          attributes: { 性别: "男", 上衣颜色: "浅灰色" },
        },
      ];
      api.load.mockResolvedValue([tpl]);
      const { root } = await mountResults();
      [...root.querySelectorAll<HTMLElement>(".ant-collapse-header")]
        .find((node) => node.textContent?.includes(groupLabel))!
        .click();
      await vi.waitFor(() =>
        expect(
          [...root.querySelectorAll("h3")].map((el) => el.textContent?.trim()),
        ).toEqual(["全局标签", "标签组", "属性"]),
      );
      expect(root.textContent).toContain(
        "天气晴转多云，傍晚商业街出入口固定监控场景。",
      );
      expect(root.textContent).not.toContain("bbox");
      expect(root.textContent).not.toContain("模型自评");
      expect(root.textContent).not.toContain("—");
      expect(root.textContent).toContain("卡其色");
      root
        .querySelector<HTMLButtonElement>('[aria-label="选择目标 行人-骑手"]')!
        .click();
      await nextTick();
      expect(root.textContent).toContain("浅灰色");
      expect(root.textContent).not.toContain("卡其色");
    },
  );
});
