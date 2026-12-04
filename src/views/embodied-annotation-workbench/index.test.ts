import {
  useMockFileStorage,
  writeTestMockRecord,
  readTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import embodiedTemplateFixture from "../../../mock/data/label-template-editor%3A0008.json";
import { loadEmbodiedEpisode } from "@/api/embodied-annotation-workbench";
import type { EpisodeSnapshot } from "@/api/embodied-annotation-workbench/types";
import templateFixture from "../../../mock/data/label-template-editor%3A0001.json";
import { createPinia } from "pinia";
import { createApp, h, nextTick } from "vue";
import Antd, { Modal } from "ant-design-vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import Page from "./index.vue";
import { createAnnotatedTestEpisode } from "@/test/embodied-episode";
let cleanup: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
    () => undefined,
  );
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  Modal.destroyAll();
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/** 使用真实页面、控件及内存路由，检查模板和模型协作的可见结果。 */
async function mountPage(
  embodied = false,
  readyToSubmit = false,
  sampleId = "project-sample-1",
  annotated = true,
  review = false,
) {
  const project = await createProjectDesign({
    ...(await getLocalProjectDetail("PJ202609230001"))!,
    projectName: "测试具身智能",
    sceneName: "具身智能",
    labelTemplate: {
      id: embodied ? "0008" : "0001",
      name: "机动车标签模板",
      modelMatch: "no",
    },
  });
  await writeTestMockRecord("label-template-mocks", [
    { id: "0001", name: "机动车标签模板" },
  ]);
  await writeTestMockRecord(
    `label-template-editor:${embodied ? "0008" : "0001"}`,
    embodied
      ? embodiedTemplateFixture
      : {
          ...templateFixture,
          name: "具身智能标签模板",
        },
  );
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/uitool/embodied-annotation", component: Page }],
  });
  await router.push({
    path: "/uitool/embodied-annotation",
    query: {
      projectId: project.projectCode,
      taskId: review ? "project-task-4" : "project-task-3",
      itemId: sampleId,
    },
  });
  if (sampleId === "project-sample-1" && annotated) {
    const ctx = {
      projectId: project.projectCode,
      taskId: "project-task-3",
      itemId: sampleId,
    };
    await writeTestMockRecord(
      `embodied-annotation:${ctx.projectId}:${ctx.taskId}:${ctx.itemId}`,
      await createAnnotatedTestEpisode(ctx),
    );
  }
  if (readyToSubmit) {
    const ctx = {
      projectId: project.projectCode,
      taskId: "project-task-3",
      itemId: "project-sample-1",
    };
    const saved = await loadEmbodiedEpisode(ctx);
    for (const action of saved.episode.actions) {
      const label = embodiedTemplateFixture.labels.find(
        (item) => item.id === action.labelId,
      )!;
      action.attributes ??= {};
      for (const attribute of label.attributes)
        if (attribute.required)
          action.attributes[attribute.id] =
            attribute.type === "enum"
              ? attribute.children[0]!.value
              : "标注演示已核对";
      action.status = "已完成";
      action.issues = action.issues.map((item) => ({
        ...item,
        resolved: true,
      }));
    }
    saved.episode.globalAttributes ??= {};
    for (const label of embodiedTemplateFixture.globalLabels) {
      const values = (saved.episode.globalAttributes[label.id] ??= {});
      for (const attribute of label.attributes)
        if (attribute.required)
          values[attribute.id] =
            attribute.type === "enum"
              ? attribute.children[0]!.value
              : "补货任务";
    }
    await writeTestMockRecord(
      `embodied-annotation:${project.projectCode}:project-task-3:project-sample-1`,
      saved,
    );
  }
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render: () => h(RouterView) });
  app.use(createPinia()).use(router).use(i18n).use(Antd);
  app.mount(container);
  await vi.waitFor(() =>
    expect(container.querySelector(".ew-toolbar")).not.toBeNull(),
  );
  if (sampleId === "project-sample-1" && annotated) {
    await vi.waitFor(() =>
      expect(
        container.querySelector(
          embodied
            ? ".template-attributes input"
            : 'textarea[aria-label="动作描述"]',
        ),
      ).not.toBeNull(),
    );
  }
  await vi.waitFor(() =>
    expect(
      container.querySelector<HTMLButtonElement>('button[aria-label="下一个"]')
        ?.disabled,
    ).toBe(false),
  );
  await nextTick();
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  return { container, router };
}
/** 基于可访问名称选择图标操作，不读取组件私有方法。 */
function click(container: HTMLElement, text: string) {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>("button"),
  ].find((button) => button.getAttribute("aria-label") === text);
  expect(button, text).toBeDefined();
  button!.click();
}
/** 右侧页签只改变编辑视图，不导航或修改标注数据。 */
async function inspectorTab(container: HTMLElement, name: string) {
  const tab = [
    ...container.querySelectorAll<HTMLElement>(
      '.workbench-inspector [role="tab"]',
    ),
  ].find((item) => item.textContent === name)!;
  expect(tab, name).toBeDefined();
  tab.click();
  await nextTick();
}
describe("具身智能完整工作台", () => {
  it("审核入口保持原布局，展示模式/计时与驳回通过图标，批注弹窗可演示且不改原标注", async () => {
    const { container, router } = await mountPage(
      true,
      true,
      "project-sample-1",
      true,
      true,
    );
    expect(container.querySelector(".ew-mode")?.textContent).toBe("审核模式");
    expect(
      container.querySelector('time[aria-label="本次作业时长"]')?.textContent,
    ).toMatch(/\d{2}:\d{2}/);
    expect(container.querySelector('button[aria-label="暂存"]')).toBeNull();
    expect(container.querySelector('button[aria-label="提交"]')).toBeNull();
    expect(
      container.querySelector('button[aria-label="导出标准标注 JSON"]'),
    ).toBeNull();
    expect(container.querySelector('button[aria-label="撤销"]')).toBeNull();
    expect(container.querySelector(".wi-footer")).toBeNull();
    const projectId = String(router.currentRoute.value.query.projectId);
    const key = `embodied-annotation:${projectId}:project-task-3:project-sample-1`;
    const before = await readTestMockRecord(key);
    click(container, "驳回");
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ant-modal-title")?.textContent).toBe(
        "确认",
      ),
    );
    const dialog = document.body.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("确定驳回当前样本吗？");
    expect(dialog.querySelector("textarea, input[type=radio]")).toBeNull();
    const action = (label: string) =>
      [...dialog.querySelectorAll("button")].find(
        (button) => button.textContent?.replace(/\s/g, "") === label,
      )!;
    action("取消").click();
    await nextTick();
    expect(document.body.textContent).not.toContain("样本已驳回");
    click(container, "驳回");
    await nextTick();
    action("确认").click();
    await nextTick();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("样本已驳回"),
    );
    await inspectorTab(container, "审核批注");
    click(container, "样本批注");
    await nextTick();
    const input = [
      ...document.body.querySelectorAll<HTMLTextAreaElement>(
        ".ant-modal textarea",
      ),
    ].find((item) => item.placeholder === "请输入批注内容")!;
    input.value = "请核对动作边界";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const save = [
      ...document.body.querySelectorAll<HTMLButtonElement>(".ant-modal button"),
    ].find((button) => button.textContent?.replace(/\s/g, "") === "保存")!;
    save.click();
    await nextTick();
    expect(container.textContent).toContain("请核对动作边界");
    click(container, "通过");
    expect(await readTestMockRecord(key)).toEqual(before);
  });

  it("绘框生成组合记录，关联已有Track保留坐标并可撤销重做和暂存重读", async () => {
    const { container, router } = await mountPage(true, true);
    container
      .querySelector<HTMLButtonElement>('.ws-action[aria-label^="A01 "]')!
      .click();
    await nextTick();
    await inspectorTab(container, "画面对象");
    container.querySelector<HTMLButtonElement>(".wi-label-option")!.click();
    await nextTick();
    const video = container.querySelector("video")!;
    Object.defineProperties(video, {
      readyState: { configurable: true, value: 1 },
      videoWidth: { configurable: true, value: 1920 },
      videoHeight: { configurable: true, value: 1080 },
    });
    vi.spyOn(
      container.querySelector<HTMLElement>(".ep-visual")!,
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(0, 0, 800, 450));
    video.dispatchEvent(new Event("loadedmetadata"));
    await nextTick();
    const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
    for (const [type, x, y] of [
      ["pointerdown", 100, 100],
      ["pointermove", 300, 300],
      ["pointerup", 300, 300],
    ] as const)
      canvas.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: x,
          clientY: y,
        }),
      );
    await nextTick();
    const record = container.querySelector<HTMLElement>(
      '.wi-object[data-record-frame="0"]',
    )!;
    expect(record).not.toBeNull();
    const sourceId = record.dataset.targetId!;
    const name = record.querySelector<HTMLInputElement>(
      '[aria-label="对象名称"]',
    )!;
    name.value = "本次新框";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    video.currentTime = 0.5;
    video.dispatchEvent(new Event("timeupdate"));
    await nextTick();
    expect(record.textContent).toContain("第 0 帧");
    const dropdown = record.querySelector<HTMLElement>(
      '.ant-select[aria-label="关联对象"] .ant-select-selector',
    )!;
    dropdown.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const existing = [
      ...document.body.querySelectorAll<HTMLElement>(
        ".ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option",
      ),
    ].find((item) => item.title.includes("T01"))!;
    expect(existing).toBeDefined();
    existing.click();
    await nextTick();
    const merged = container.querySelector<HTMLElement>(
      '.wi-object[data-record-frame="0"]',
    )!;
    expect(merged.dataset.targetId).not.toBe(sourceId);
    expect(
      merged.querySelector<HTMLInputElement>('[aria-label="对象名称"]')?.value,
    ).toBe("待补货包装商品");
    click(container, "撤销");
    await nextTick();
    expect(
      container.querySelector<HTMLElement>('.wi-object[data-record-frame="0"]')
        ?.dataset.targetId,
    ).toBe(sourceId);
    click(container, "重做");
    await nextTick();
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const context = {
      projectId: String(router.currentRoute.value.query.projectId),
      taskId: "project-task-3",
      itemId: "project-sample-1",
    };
    const saved = await loadEmbodiedEpisode(context);
    const target = saved.episode.targets.find(
      (item) => item.trackId === "T01",
    )!;
    expect(
      target.keyframes.find((frame) => frame.frame === 0)?.box,
    ).toMatchObject({ x: 12.5, width: 25 });
    expect(target.keyframes.some((frame) => frame.frame === 57)).toBe(true);
    expect(saved.episode.targets.some((item) => item.id === sourceId)).toBe(
      false,
    );
    expect(saved.episode.actions[0]?.targetIds).toContain(target.id);
    expect(saved.episode.actions[1]?.targetIds).toContain(target.id);
  });

  it("只移除恢复暂存，保留暂存和历史操作", async () => {
    const { container } = await mountPage(true);
    expect(container.querySelector('button[aria-label="恢复暂存"]')).toBeNull();
    for (const label of ["暂存", "撤销", "重做"])
      expect(
        container.querySelector(`button[aria-label="${label}"]`),
      ).not.toBeNull();
  });

  it("空白样本对象页签直接展示模板标签，创建片段后才能绘框", async () => {
    const { container } = await mountPage(true, false, "project-sample-2");
    await inspectorTab(container, "画面对象");
    const labels = [
      ...container.querySelectorAll<HTMLButtonElement>(".wi-label-option"),
    ];
    expect(labels).toHaveLength(3);
    expect(labels.every((button) => button.disabled)).toBe(true);
    click(container, "新建下一片段");
    await nextTick();
    expect(
      [
        ...container.querySelectorAll<HTMLButtonElement>(".wi-label-option"),
      ].every((button) => !button.disabled),
    ).toBe(true);
    expect(container.querySelectorAll(".wi-object")).toHaveLength(0);
    expect(document.body.querySelector(".ew-object-modal")).toBeNull();
  });

  it("对象页签内组合片段记录，切片段跟随且不弹窗", async () => {
    const { container, router } = await mountPage(true);
    container
      .querySelector<HTMLButtonElement>('.ws-action[aria-label^="A01 "]')!
      .click();
    await nextTick();
    await inspectorTab(container, "画面对象");
    const inspector = container.querySelector<HTMLElement>(
      ".workbench-inspector",
    )!;
    expect(inspector.querySelectorAll(".wi-label-option")).toHaveLength(3);
    expect(inspector.textContent).toContain("标注结果");
    expect(inspector.textContent).toContain("关联对象");
    expect(inspector.querySelectorAll(".wi-object")).toHaveLength(1);
    const unlink = inspector.querySelector<HTMLButtonElement>(
      'button[aria-label="删除标注记录"]',
    )!;
    unlink.click();
    await nextTick();
    expect(inspector.querySelectorAll(".wi-object")).toHaveLength(0);
    container
      .querySelector<HTMLButtonElement>('.ws-action[aria-label^="A02 "]')!
      .click();
    await nextTick();
    expect(
      inspector.querySelector('[role="tab"][aria-selected="true"]')
        ?.textContent,
    ).toBe("画面对象");
    expect(inspector.querySelectorAll(".wi-object")).toHaveLength(2);
    container
      .querySelector<HTMLButtonElement>('.ws-action[aria-label^="A01 "]')!
      .click();
    await nextTick();
    expect(inspector.querySelectorAll(".wi-object")).toHaveLength(0);
    expect(document.body.querySelector(".ew-object-modal")).toBeNull();
    inspector.querySelector<HTMLButtonElement>(".wi-label-option")!.click();
    await nextTick();
    expect(container.textContent).toContain("在画面中拖拽");
    await inspectorTab(container, "操作片段");
    expect(container.textContent).not.toContain("在画面中拖拽");
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const context = {
      projectId: String(router.currentRoute.value.query.projectId),
      taskId: "project-task-3",
      itemId: "project-sample-1",
    };
    const saved = await loadEmbodiedEpisode(context);
    expect(saved.episode.actions[0]?.targetIds).toEqual([]);
    expect(saved.episode.actions[1]?.targetIds).toHaveLength(1);
  });

  it("整段语义在左侧原位填写，右侧片段保持且暂存重读恢复", async () => {
    const { container, router } = await mountPage(true);
    const heading = container.querySelector(
      ".workbench-inspector .wi-heading",
    )?.textContent;
    [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
      .find((button) => button.textContent?.trim() === "整段语义")!
      .click();
    await nextTick();
    const sidebar = container.querySelector<HTMLElement>(".workbench-sidebar")!;
    expect(sidebar.textContent).toContain("作业环境");
    const note = sidebar.querySelector<HTMLInputElement>(
      '[data-attribute-id="task-note"] input',
    );
    expect(note).not.toBeNull();
    expect(
      container.querySelector(".workbench-inspector .wi-heading")?.textContent,
    ).toBe(heading);
    note!.value = "整段语义左侧维护";
    note!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    click(container, "撤销");
    await nextTick();
    expect(note!.value).not.toBe("整段语义左侧维护");
    click(container, "重做");
    await nextTick();
    expect(note!.value).toBe("整段语义左侧维护");
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const saved = await loadEmbodiedEpisode({
      projectId: String(router.currentRoute.value.query.projectId),
      taskId: "project-task-3",
      itemId: "project-sample-1",
    });
    expect(saved.episode.globalAttributes?.["whole-task"]?.["task-note"]).toBe(
      "整段语义左侧维护",
    );
  });

  it("整体检查自动打开左侧整段语义并定位未填写的全局字段", async () => {
    const { container } = await mountPage(true, true);
    const tabs = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ];
    const semantics = tabs.find(
      (button) => button.textContent?.trim() === "整段语义",
    )!;
    semantics.click();
    await nextTick();
    const goal = container.querySelector<HTMLInputElement>(
      '.workbench-sidebar [data-attribute-id="task-goal"] input',
    )!;
    goal.value = "";
    goal.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    tabs.find((button) => button.textContent?.includes("操作片段"))!.click();
    await nextTick();
    click(container, "提交");
    await nextTick();
    await vi.waitFor(() =>
      expect(semantics.getAttribute("aria-selected")).toBe("true"),
    );
    const currentGoal = container.querySelector<HTMLInputElement>(
      '.workbench-sidebar [data-attribute-id="task-goal"] input',
    )!;
    expect(document.activeElement).toBe(currentGoal);
    expect(
      container.querySelector(".workbench-sidebar")?.textContent,
    ).toContain("任务目标为必填属性");
    expect(
      container.querySelector('.workbench-inspector [data-field="labelId"]'),
    ).not.toBeNull();
  });

  it("普通 HTTP 下点击新建下一片段更新列表并可撤销重做和暂存", async () => {
    const { container, router } = await mountPage(
      true,
      false,
      "project-sample-2",
    );
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal("crypto", { getRandomValues });
    click(container, "新建下一片段");
    await nextTick();
    expect(container.querySelectorAll(".ws-action")).toHaveLength(1);
    click(container, "新建下一片段");
    await nextTick();
    expect(container.querySelectorAll(".ws-action")).toHaveLength(2);
    expect(
      container.querySelector<HTMLInputElement>(
        'input[aria-label="开始时间 / 秒"]',
      )?.value,
    ).toBe("0.801");
    click(container, "撤销");
    await nextTick();
    expect(container.querySelectorAll(".ws-action")).toHaveLength(1);
    click(container, "重做");
    await nextTick();
    expect(container.querySelectorAll(".ws-action")).toHaveLength(2);
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const key = `embodied-annotation:${router.currentRoute.value.query.projectId}:project-task-3:project-sample-2`;
    const saved = (await readTestMockRecord(key)) as EpisodeSnapshot;
    expect(saved.episode.actions.map((action) => action.code)).toEqual([
      "A01",
      "A02",
    ]);
    expect(saved.episode.actions[1]?.startMs).toBe(801);
  });

  it("新片段确认前不提示错误，确认失败才显示且不同片段隔离", async () => {
    const { container } = await mountPage(true, false, "project-sample-2");
    click(container, "新建下一片段");
    await nextTick();
    const inspector = container.querySelector<HTMLElement>(
      ".workbench-inspector",
    )!;
    expect(inspector.textContent).toContain("待确认");
    expect(inspector.textContent).not.toContain("时段标注 /");
    expect(inspector.querySelectorAll(".ant-alert")).toHaveLength(0);
    expect(inspector.textContent).not.toContain("类别不在当前模板");
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("确认片段完成"))!
      .click();
    await nextTick();
    expect(inspector.textContent).toContain("缺少动作标签");
    expect(inspector.textContent).not.toContain("尚未完成人工确认");
    click(container, "新建下一片段");
    await nextTick();
    expect(inspector.querySelectorAll(".ant-alert")).toHaveLength(0);
    container
      .querySelector<HTMLButtonElement>('button[aria-label^="A01 "]')!
      .click();
    await nextTick();
    expect(inspector.textContent).toContain("缺少动作标签");
    click(container, "提交");
    await nextTick();
    expect(container.textContent).toContain("A02 缺少动作标签");
  });

  it.each(["project-sample-1", "project-sample-2"])(
    "%s空白开始可选动作、填属性、绘框、确认和暂存",
    async (sampleId) => {
      const { container, router } = await mountPage(
        true,
        false,
        sampleId,
        false,
      );
      expect(container.querySelectorAll(".ws-segment")).toHaveLength(0);
      click(container, "新建下一片段");
      await nextTick();
      const select = async (selector: string, title: string) => {
        container
          .querySelector<HTMLElement>(`${selector} .ant-select-selector`)!
          .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        await nextTick();
        const option = [
          ...document.body.querySelectorAll<HTMLElement>(
            `.ant-select-item-option[title="${title}"]`,
          ),
        ].find((node) => !node.closest(".ant-select-dropdown-hidden"))!;
        expect(option).toBeDefined();
        option.click();
        await nextTick();
      };
      await select('[data-field="labelId"]', "抓取商品");
      await select('[data-attribute-id="action-grasp-actor"]', "双手");
      await select('[data-attribute-id="action-grasp-result"]', "成功");
      await select('[data-attribute-id="grasp-method"]', "握持");
      const desc = container.querySelector<HTMLInputElement>(
        '[data-attribute-id="action-grasp-description"] input',
      )!;
      desc.value = "从空白样本标注抓取商品";
      desc.dispatchEvent(new Event("input", { bubbles: true }));
      const end = container.querySelector<HTMLInputElement>(
        'input[aria-label="结束时间 / 秒"]',
      )!;
      end.value = "8.986";
      end.dispatchEvent(new Event("input", { bubbles: true }));
      end.dispatchEvent(new Event("change", { bubbles: true }));
      await nextTick();
      await inspectorTab(container, "画面对象");
      [...document.body.querySelectorAll<HTMLButtonElement>(".wi-label-option")]
        .find((item) => item.textContent?.includes("商品"))!
        .click();
      await nextTick();
      const video = container.querySelector("video")!;
      Object.defineProperties(video, {
        readyState: { configurable: true, value: 1 },
        videoWidth: { configurable: true, value: 1920 },
        videoHeight: { configurable: true, value: 1080 },
      });
      vi.spyOn(
        container.querySelector<HTMLElement>(".ep-visual")!,
        "getBoundingClientRect",
      ).mockReturnValue(new DOMRect(0, 0, 800, 450));
      video.dispatchEvent(new Event("loadedmetadata"));
      await nextTick();
      const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
      for (const [type, x, y] of [
        ["pointerdown", 100, 100],
        ["pointermove", 300, 300],
        ["pointerup", 300, 300],
      ] as const)
        canvas.dispatchEvent(
          new MouseEvent(type, {
            bubbles: true,
            button: 0,
            buttons: 1,
            clientX: x,
            clientY: y,
          }),
        );
      await nextTick();
      await inspectorTab(container, "操作片段");
      [...container.querySelectorAll<HTMLButtonElement>(".wi-footer button")]
        .find((item) => item.textContent?.includes("确认片段完成"))!
        .click();
      await nextTick();
      expect(container.querySelector(".wi-heading")?.textContent).toContain(
        "已确认",
      );
      // 失焦或重复输入相同值不能把已确认片段重新置为编辑中。
      const unchanged = container.querySelector<HTMLInputElement>(
        '[data-attribute-id="action-grasp-description"] input',
      )!;
      unchanged.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      expect(container.querySelector(".wi-heading")?.textContent).toContain(
        "已确认",
      );

      [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
        .find((item) => item.textContent?.trim() === "整段语义")!
        .click();
      await nextTick();
      await select('[data-attribute-id="task-outcome"]', "已完成");
      click(container, "暂存");
      await vi.waitFor(() =>
        expect(container.textContent).toContain("已保存于"),
      );
      const key = `embodied-annotation:${router.currentRoute.value.query.projectId}:project-task-3:${sampleId}`;
      const stored = (await readTestMockRecord(key)) as EpisodeSnapshot;
      expect(stored.episode.actions).toHaveLength(1);
      expect(stored.episode.targets).toHaveLength(1);
      expect(stored.episode.actions[0]).toMatchObject({
        labelId: "action-grasp",
        startMs: 0,
        endMs: 8986,
        status: "已完成",
      });
      click(container, "提交");
      await vi.waitFor(() =>
        expect(document.body.textContent).toContain("检查已通过，预览本次标注"),
      );
      [
        ...document.body.querySelectorAll<HTMLButtonElement>(
          ".ant-modal button",
        ),
      ]
        .find((item) => item.textContent?.replace(/\s/g, "") === "确认并提交")!
        .click();
      await vi.waitFor(async () =>
        expect(
          ((await readTestMockRecord(key)) as EpisodeSnapshot).episode
            .qualityState,
        ).toBe("质检中"),
      );
    },
  );

  it("0008动作动态属性可编辑暂存，重新打开按ID读取最新模板", async () => {
    const { container, router } = await mountPage(true);
    const input = container.querySelector<HTMLInputElement>(
      '[data-attribute-id="action-move-description"] input',
    )!;
    input.value = "模板动作演示";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(
      container.querySelector('button[aria-label="同步标签模板"]'),
    ).toBeNull();
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const key = `embodied-annotation:${router.currentRoute.value.query.projectId}:project-task-3:project-sample-1`;
    const saved = (await readTestMockRecord(key)) as EpisodeSnapshot;
    expect(
      saved.episode.actions.find((item) => item.id === "action-04"),
    ).toMatchObject({
      labelId: "action-move",
      label: "移向货架",
      attributes: { "action-move-description": "模板动作演示" },
    });
    const tab = [
      ...container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ].find((item) => item.textContent?.trim() === "整段语义")!;
    tab.click();
    await nextTick();
    expect(
      container.querySelector('[data-field="taskDescription"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-attribute-id="task-goal"] input'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-attribute-id="task-outcome"]'),
    ).not.toBeNull();
  });
  it("0008动作切换确认、必填校验、完成确认及全局提交可走通", async () => {
    const { container, router } = await mountPage(true);
    const selector = container.querySelector<HTMLElement>(
      '[data-field="labelId"] .ant-select-selector',
    )!;
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    document.body
      .querySelector<HTMLElement>('.ant-select-item-option[title="抓取商品"]')!
      .click();
    await nextTick();
    const confirmChange = [
      ...document.body.querySelectorAll<HTMLButtonElement>(
        ".ant-modal-confirm-btns button",
      ),
    ].find((item) => item.textContent?.replace(/\s/g, "") === "确认")!;
    expect(confirmChange).toBeDefined();
    confirmChange.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector('[data-attribute-id="grasp-method"]'),
      ).not.toBeNull(),
    );
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-attribute-id="action-grasp-description"] input',
      )?.value,
    ).toBe("");
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const ctx = {
      projectId: String(router.currentRoute.value.query.projectId),
      taskId: "project-task-3",
      itemId: "project-sample-1",
    };
    const snapshot = await loadEmbodiedEpisode(ctx);
    expect(
      snapshot.episode.actions.find((item) => item.id === "action-04")?.labelId,
    ).toBe("action-grasp");
  });
  it("如何划分与人工问题处理按钮有实际交互", async () => {
    const { container } = await mountPage(true);
    const help = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((item) => item.textContent?.trim() === "如何划分？")!;
    help.click();
    await nextTick();
    expect(document.body.textContent).toContain("按可观察的动作过程划分片段");
    [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("确认片段完成"))!
      .click();
    await nextTick();
    const resolve = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((item) => item.textContent?.trim() === "标记已处理")!;
    expect(resolve).toBeDefined();
    resolve.click();
    await nextTick();
    expect(container.textContent).not.toContain(
      "动作结束帧过早，未覆盖商品进入货架区域的完整过程。",
    );
  });
  it("0008完整标注点击提交预览后实际保存并锁定", async () => {
    const { container, router } = await mountPage(true, true);
    expect(
      container.querySelector('button[aria-label="提交"]')?.textContent?.trim(),
    ).toBe("提交");
    expect(
      container.querySelector('button[aria-label="导出标准标注 JSON"]'),
    ).toBeNull();
    click(container, "提交");
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("检查已通过，预览本次标注"),
    );
    const confirm = [
      ...document.body.querySelectorAll<HTMLButtonElement>(".ant-modal button"),
    ].find((item) => item.textContent?.replace(/\s/g, "") === "确认并提交")!;
    expect(confirm).toBeDefined();
    confirm.click();
    await vi.waitFor(() =>
      expect(
        container.querySelector<HTMLButtonElement>(
          'button[aria-label="质检中"]',
        )?.disabled,
      ).toBe(true),
    );
    const key = `embodied-annotation:${router.currentRoute.value.query.projectId}:project-task-3:project-sample-1`;
    expect(
      ((await readTestMockRecord(key)) as EpisodeSnapshot).episode.qualityState,
    ).toBe("质检中");
    expect(
      container.querySelector<HTMLButtonElement>('button[aria-label="暂存"]')
        ?.disabled,
    ).toBe(true);
  });
  it("普通 HTTP 下0008新建对象画框可暂存重读，再确认A04不会被自身未确认提示阻断", async () => {
    const { container, router } = await mountPage(true, true);
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    vi.stubGlobal("crypto", { getRandomValues });
    container
      .querySelector<HTMLButtonElement>(
        '.ws-action[aria-label="A04 移向货架"]',
      )!
      .click();
    await nextTick();
    await inspectorTab(container, "画面对象");
    const category = [
      ...document.body.querySelectorAll<HTMLButtonElement>(".wi-label-option"),
    ].find((item) => item.textContent?.includes("商品"))!;
    expect(category).toBeDefined();
    category.click();
    await nextTick();
    const video = container.querySelector("video")!;
    Object.defineProperties(video, {
      videoWidth: { configurable: true, value: 1920 },
      videoHeight: { configurable: true, value: 1080 },
      readyState: { configurable: true, value: 1 },
    });
    const stage = container.querySelector<HTMLElement>(".ep-visual")!;
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(
      new DOMRect(100, 50, 800, 450),
    );
    video.dispatchEvent(new Event("loadedmetadata"));
    await nextTick();
    const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
    for (const [type, x, y] of [
      ["pointerdown", 300, 150],
      ["pointermove", 500, 350],
      ["pointerup", 500, 350],
    ] as const)
      canvas.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: x,
          clientY: y,
        }),
      );
    await nextTick();
    expect(container.textContent).toContain("商品 2");
    click(container, "暂存");
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const key = `embodied-annotation:${router.currentRoute.value.query.projectId}:project-task-3:project-sample-1`;
    const saved = (await readTestMockRecord(key)) as EpisodeSnapshot;
    const target = saved.episode.targets.find(
      (item) => item.trackId === "T02",
    )!;
    expect(target).toBeDefined();
    expect(target.keyframes[0]?.box.x).toBe(25);
    expect(target.keyframes[0]?.box.width).toBe(25);
    expect(target.keyframes[0]?.box.y).toBeCloseTo(22.2222222);
    expect(target.keyframes[0]?.box.height).toBeCloseTo(44.4444444);
    await inspectorTab(container, "操作片段");
    const confirm = [
      ...container.querySelectorAll<HTMLButtonElement>(".wi-footer button"),
    ].find((item) => item.textContent?.includes("确认片段完成"))!;
    expect(confirm).toBeDefined();
    confirm.click();
    await nextTick();
    expect(container.querySelector(".wi-heading")?.textContent).toContain(
      "已确认",
    );
    click(container, "暂存");
    await vi.waitFor(async () =>
      expect(
        (
          (await readTestMockRecord(key)) as EpisodeSnapshot
        ).episode.actions.find((item) => item.code === "A04")?.status,
      ).toBe("已完成"),
    );
  });
  it("顶部快捷键图标入口打开原帮助弹窗", async () => {
    const { container } = await mountPage();
    const shortcut = container.querySelector<HTMLButtonElement>(
      'button[aria-label="快捷键"]',
    );
    expect(shortcut).not.toBeNull();
    expect(shortcut!.textContent?.trim()).toBe("");
    shortcut!.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(
        document.body.querySelector('[role="dialog"]')?.textContent,
      ).toContain("工作台快捷键"),
    );
    expect(document.body.textContent).toContain("逐帧定位");
  });
  it("显示 Episode 与动作，编辑后可撤销、重做并保存", async () => {
    const { container, router } = await mountPage();
    expect(
      container.querySelector('.episode-player [role="slider"]'),
    ).toBeNull();
    click(container, "显示播放进度");
    await nextTick();
    expect(
      container
        .querySelector('.episode-player [role="slider"]')
        ?.getAttribute("aria-valuemax"),
    ).toBe("8986");
    expect(
      container.querySelector(".workbench-sidebar")?.textContent,
    ).not.toContain("机器人运动轨迹标注任务");
    expect(
      container.querySelector(".workbench-sidebar")?.textContent,
    ).toContain("任务说明");

    const input = container.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="动作描述"]',
    )!;
    input.value = "机器人动作编辑测试";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    expect(container.textContent).toContain("有未保存修改");
    click(container, "撤销");
    await nextTick();
    expect(input.value).not.toBe("机器人动作编辑测试");
    click(container, "重做");
    await nextTick();
    expect(input.value).toBe("机器人动作编辑测试");
    click(container, "暂存");
    await nextTick();
    await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
    const key = `embodied-annotation:${String(router.currentRoute.value.query.projectId)}:project-task-3:project-sample-1`;
    expect(await readTestMockRecord(key)).toMatchObject({
      episode: {
        actions: expect.arrayContaining([
          expect.objectContaining({ description: "机器人动作编辑测试" }),
        ]),
      },
    });
    expect(
      Object.keys(localStorage).some((key) =>
        key.startsWith("embodied-annotation:"),
      ),
    ).toBe(false);
  });
  it("前后样本切换实际更新 Episode 与 URL，不串用其他样本草稿", async () => {
    const { container, router } = await mountPage();
    click(container, "下一个");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.itemId).toBe("project-sample-2"),
    );
    await vi.waitFor(() =>
      expect(container.textContent).toContain("EP-20260908-000022"),
    );
    click(container, "上一个");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.query.itemId).toBe("project-sample-1"),
    );
    await vi.waitFor(() =>
      expect(container.textContent).toContain("EP-20260908-000021"),
    );
  });
});

it("新工作台不展示旧数据源与事件入口，整段属性独立切换且帧级显示连续帧块", async () => {
  const { container } = await mountPage();
  expect(container.textContent).not.toContain("交互事件");
  expect(container.textContent).not.toContain("数据源");
  const semantics = [
    ...container.querySelectorAll<HTMLButtonElement>('button[role="tab"]'),
  ].find((button) => button.textContent?.trim() === "整段语义")!;
  semantics.click();
  await nextTick();
  expect(
    container.querySelector('[data-field="taskDescription"]'),
  ).not.toBeNull();
  expect(container.textContent).toContain("作业环境");
  const segments = [
    ...container.querySelectorAll<HTMLButtonElement>('button[role="tab"]'),
  ].find((button) => button.textContent?.includes("操作片段"))!;
  segments.click();
  await nextTick();
  click(container, "帧级");
  await nextTick();
  expect(container.querySelectorAll(".at-cell")).toHaveLength(270);
});

it("片段内对象入口读取任务模板，保存后保留对象模板标识", async () => {
  const { container, router } = await mountPage();
  await inspectorTab(container, "画面对象");
  expect(
    container.querySelector(".workbench-inspector")?.textContent,
  ).toContain("关联对象");
  expect(container.querySelector(".wi-label-option")).not.toBeNull();
  expect(document.body.querySelector(".ew-object-modal")).toBeNull();
  await inspectorTab(container, "操作片段");
  click(container, "暂存");
  await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
  const key = `embodied-annotation:${String(router.currentRoute.value.query.projectId)}:project-task-3:project-sample-1`;
  const saved = (await readTestMockRecord(key)) as {
    episode: { targets: { labelId?: string }[] };
  };
  expect(saved.episode.targets[0]?.labelId).toBe("retail-product");
});

it("左侧片段仅用于选择，右侧对象操作和时间轴新建仍可用且保留共享标注", async () => {
  const { container } = await mountPage();
  const sidebar = container.querySelector<HTMLElement>(".workbench-sidebar")!;
  expect(sidebar.textContent).not.toContain("画面对象");
  expect(sidebar.textContent).not.toContain("添加对象");
  expect(sidebar.textContent).not.toContain("在此之后新建片段");
  expect(sidebar.querySelector('button[aria-label="新建下一片段"]')).toBeNull();
  const first = sidebar.querySelector<HTMLButtonElement>(
    'button[aria-label^="A01 "]',
  )!;
  const second = sidebar.querySelector<HTMLButtonElement>(
    'button[aria-label^="A02 "]',
  )!;
  const inspector = container.querySelector<HTMLElement>(
    ".workbench-inspector",
  )!;
  first.click();
  await nextTick();
  await inspectorTab(container, "画面对象");
  expect(inspector.querySelectorAll(".wi-object")).toHaveLength(1);
  [...inspector.querySelectorAll<HTMLButtonElement>("button")]
    .find((button) => button.getAttribute("aria-label") === "删除标注记录")!
    .click();
  await nextTick();
  expect(inspector.textContent).toContain("当前片段无画面对象");
  await inspectorTab(container, "操作片段");
  expect(
    container.querySelector('textarea[aria-label="动作描述"]'),
  ).not.toBeNull();
  await inspectorTab(container, "画面对象");
  second.click();
  await nextTick();
  expect(inspector.querySelectorAll(".wi-object")).toHaveLength(2);
  click(container, "撤销");
  await nextTick();
  first.click();
  await nextTick();
  expect(inspector.querySelectorAll(".wi-object")).toHaveLength(1);
  const count = sidebar.querySelectorAll(".ws-action").length;
  click(container, "新建下一片段");
  await nextTick();
  expect(sidebar.querySelectorAll(".ws-action")).toHaveLength(count + 1);
  expect(sidebar.textContent).not.toContain("画面对象");
});
