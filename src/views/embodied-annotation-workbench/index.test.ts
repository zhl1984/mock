import {
  useMockFileStorage,
  writeTestMockRecord,
  readTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import templateFixture from "../../../mock/data/label-template-editor%3A0001.json";
import { createPinia } from "pinia";
import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import Page from "./index.vue";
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
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
});
/** 使用真实页面、控件及内存路由，检查模板和模型协作的可见结果。 */
async function mountPage() {
  const project = await createProjectDesign({
    ...(await getLocalProjectDetail("PJ202609230001"))!,
    projectName: "测试具身智能",
    sceneName: "具身智能",
    labelTemplate: { name: "机动车标签模版", modelMatch: "no" },
  });
  await writeTestMockRecord("label-template-mocks", [
    { id: "0001", name: "机动车标签模版" },
  ]);
  await writeTestMockRecord("label-template-editor:0001", templateFixture);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/uitool/embodied-annotation", component: Page }],
  });
  await router.push({
    path: "/uitool/embodied-annotation",
    query: {
      projectId: project.projectCode,
      taskId: "project-task-3",
      itemId: "project-sample-1",
    },
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render: () => h(RouterView) });
  app.use(createPinia()).use(router).use(i18n).use(Antd);
  app.mount(container);
  await vi.waitFor(() =>
    expect(container.querySelector(".ew-toolbar")).not.toBeNull(),
  );
  await vi.waitFor(() =>
    expect(
      container.querySelector('textarea[aria-label="动作描述"]'),
    ).not.toBeNull(),
  );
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
describe("具身智能完整工作台", () => {
  it("显示 Episode 时长与动作，编辑后可撤销、重做并保存", async () => {
    const { container, router } = await mountPage();
    expect(container.textContent).toContain("00:08.986");
    expect(container.textContent).toContain("机器人运动轨迹标注任务");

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
  const add = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent?.includes("添加对象"),
  )!;
  add.click();
  await nextTick();
  expect(document.body.textContent).toContain("关联已有对象");
  expect(document.body.textContent).toContain("机动车标签模版");
  const cancel = [
    ...document.body.querySelectorAll<HTMLButtonElement>("button"),
  ].find((button) => button.textContent?.replace(/\s/g, "") === "取消")!;
  cancel.click();
  await nextTick();
  click(container, "暂存");
  await vi.waitFor(() => expect(container.textContent).toContain("已保存于"));
  const key = `embodied-annotation:${String(router.currentRoute.value.query.projectId)}:project-task-3:project-sample-1`;
  const saved = (await readTestMockRecord(key)) as {
    episode: { targets: { labelId?: string }[] };
  };
  expect(saved.episode.targets[0]?.labelId).toBe("retail-product");
});

it("侧栏快捷移除只影响当前片段，共享对象仍可在其他片段查看并能撤销恢复", async () => {
  const { container } = await mountPage();
  const sidebar = container.querySelector<HTMLElement>(".workbench-sidebar")!;
  const removeButtons = () =>
    [...sidebar.querySelectorAll<HTMLButtonElement>("button")].filter(
      (button) =>
        button.getAttribute("aria-label")?.startsWith("从当前片段移除 "),
    );
  const first = sidebar.querySelector<HTMLButtonElement>(
    'button[aria-label^="A01 "]',
  )!;
  const second = sidebar.querySelector<HTMLButtonElement>(
    'button[aria-label^="A02 "]',
  )!;
  expect(removeButtons()).toHaveLength(1);
  removeButtons()[0]!.click();
  await nextTick();
  expect(removeButtons()).toHaveLength(0);
  expect(sidebar.textContent).toContain("暂无关联对象");
  expect(
    container.querySelector('textarea[aria-label="动作描述"]'),
  ).not.toBeNull();
  second.click();
  await nextTick();
  expect(removeButtons()).toHaveLength(1);
  click(container, "撤销");
  await nextTick();
  first.click();
  await nextTick();
  expect(removeButtons()).toHaveLength(1);
});
