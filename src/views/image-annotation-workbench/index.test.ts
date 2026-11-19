import { useMockFileStorage } from "@/test/mock-file-storage";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";
import { createApp, defineComponent, h, nextTick } from "vue";
import { createPinia } from "pinia";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createLlmWorkbenchContext } from "./llmWorkbenchFixtures";
let annotationMock: typeof import("@/api/image-annotation-mock");
let llmApi: typeof import("@/api/llm-image-project");
let Workbench: (typeof import("./index.vue"))["default"];
/** 读取当前模块会话，页面重载后跟随新的 API 实例。 */
const readImageAnnotationMock = (sampleId: string) =>
  annotationMock.readImageAnnotationMock(sampleId);
/** 模拟 API 保存拒绝，验证页面仍保留原批注和输入。 */
function failMockFileWrites(): void {
  vi.spyOn(annotationMock, "saveImageAnnotationMock").mockRejectedValue(
    new Error("Mock session save failed"),
  );
}
import { createSequence } from "./sequence";
import { useUserStore } from "@/stores/user";

const testRoute = vi.hoisted(() => ({
  name: "image-annotation-workbench",
  query: {} as Record<string, string>,
}));
const routerPush = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn());
const toggleObjectDetail = vi.hoisted(() => vi.fn());
const focusResult = vi.hoisted(() => vi.fn());
const startPaste = vi.hoisted(() => vi.fn());
const cancelPaste = vi.hoisted(() => vi.fn(() => false));
// 用户 store 仅提供审核人；认证请求及其路由依赖不在本测试范围。
vi.mock("@/api/auth", () => ({ getMemberInfoApi: vi.fn() }));
// 页面测试只验证标注和配置协作，图片加载成功状态由帧 API 专项测试覆盖。
vi.mock("@/api/image-annotation-workbench", () => ({
  loadAnnotationFrame: vi.fn(async (sampleId: string, frame: number) => ({
    sampleId,
    frame,
    sceneOffset: 0,
  })),
}));
// 隔离绘制与动画；保留页面保存按钮、状态和真实存储 API。
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => testRoute,
  useRouter: () => ({
    push: routerPush,
    replace: routerReplace,
    back: vi.fn(),
  }),
}));
vi.mock("./components/AnnotationCanvas.vue", () => ({
  default: {
    props: [
      "loading",
      "showLabels",
      "showMeasurement",
      "displaySettings",
      "results",
      "ghostResults",
      "nextGhostResults",
      "motionPaths",
    ],
    emits: ["create", "toolDrop"],
    setup: () => ({ startPaste, cancelPaste }),
    template: `<div :data-show-labels="showLabels" :data-show-measurement="showMeasurement" :data-only-selected="displaySettings.onlySelected" :data-result-count="results.length" :data-previous-ids="ghostResults.map(item => item.id).join(',')" :data-next-ids="nextGhostResults.map(item => item.id).join(',')" :data-path-ids="motionPaths.map(item => item.id).join(',')"><button :disabled="loading" @click="$emit('create', {label:'小轿车', x:10,y:10,width:20,height:20,visible:true,isAiSuggestion:false,shape:'rectangle'})">绘制测试矩形</button><button @click="$emit('toolDrop', 'move')">拖入移动工具</button></div>`,
  },
}));
vi.mock("./components/AnnotationTimeline.vue", () => ({
  default: {
    props: ["overlay"],
    emits: ["overlayChange", "frameChange"],
    template: `<div aria-label="测试时间轴"><button @click="$emit('overlayChange', !overlay)">切换测试叠帧</button><button @click="$emit('frameChange', 2)">切换测试第二帧</button></div>`,
  },
}));
vi.mock("./components/AnnotationResultPanel.vue", () => ({
  default: {
    props: ["selectedResultId"],
    emits: [
      "qualityComment",
      "sampleComment",
      "commentSelect",
      "validationSelect",
      "deleteComment",
      "deleteResult",
      "select",
      "visibilityChange",
      "groupVisibilityChange",
      "updateResult",
    ],
    setup: () => ({
      openComments: vi.fn(),
      focusResult,
      toggleObjectDetail,
    }),
    template: `<div><slot name="llm-details"/><output aria-label="测试选中对象">{{selectedResultId || '未选中'}}</output>
      <button @click="$emit('sampleComment')">样本批注</button>
      <button @click="$emit('commentSelect', '样本')">定位样本批注</button>
      <button @click="$emit('qualityComment', 'result-1')">批注车辆1</button>
      <button @click="$emit('qualityComment', 'result-2')">批注车辆2</button>
      <button @click="$emit('commentSelect', '已删除对象1')">定位已删除对象</button>
      <button @click="$emit('deleteComment', 'comment-1')">删除样本批注</button>
      <button @click="$emit('deleteComment', 'comment-2')">删除车辆批注</button>
      <button @click="$emit('deleteComment', 'comment-4')">删除历史批注</button>
      <button @click="$emit('deleteComment', 'current-comment-1')">删除当前批注1</button>
      <button @click="$emit('deleteComment', 'current-comment-2')">删除当前批注2</button>
      <button @click="$emit('deleteResult', 'result-1')">删除车辆对象</button>
      <button @click="$emit('select', 'result-1')">选中车辆对象</button>
      <button @click="$emit('validationSelect', 'result-1')">定位异常车辆</button>
      <button @click="$emit('validationSelect', 'global-weather')">定位异常全局标签</button>
      <button @click="$emit('select', 'result-2')">选中第二个车辆对象</button>
      <button @click="$emit('updateResult', {labelName:'已修复名称'})">修复对象名称</button>
      <button @click="$emit('select', 'global-weather')">选中环境标签</button>
      <button @click="$emit('visibilityChange', 'result-1')">切换车辆对象可见性</button>
      <button @click="$emit('groupVisibilityChange', '车辆')">切换车辆类别可见性</button>
    </div>`,
  },
}));

let dispose = () => {};
useMockFileStorage();

beforeEach(async () => {
  vi.resetModules();
  annotationMock = await import("@/api/image-annotation-mock");
  llmApi = await import("@/api/llm-image-project");
  Workbench = (await import("./index.vue")).default;
  // Ant Design 表单栅格依赖浏览器媒体查询，JSDOM 需要提供兼容实现。
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  testRoute.name = "image-annotation-workbench";
  testRoute.query = {};
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  // JSDOM 不提供浏览器尺寸观察器；配置面板挂载时会注册画布尺寸监听。
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  routerPush.mockReset();
  routerReplace.mockReset();
  toggleObjectDetail.mockClear();
  focusResult.mockClear();
  startPaste.mockClear();
  cancelPaste.mockClear();
  vi.spyOn(message, "success");
  vi.spyOn(message, "error");
  vi.spyOn(message, "info");
  vi.spyOn(message, "warning");
});
afterEach(() => {
  dispose();
  message.destroy();
  vi.unstubAllGlobals();
});

/** 挂载真实工作台，保留页面按钮和 mock API 的保存协作。 */
function mountPage(): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(defineComponent({ render: () => h(Workbench) }));
  const pinia = createPinia();
  app.use(pinia).use(i18n).use(Antd);
  useUserStore(pinia).user = {
    userName: "测试审核人",
    loginName: "reviewer",
  } as NonNullable<ReturnType<typeof useUserStore>["user"]>;
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

/** 按无障碍名称或可见名称操作，同时支持纯图标按钮和文字按钮。 */
function click(page: HTMLElement, label: string): void {
  const button = Array.from(page.querySelectorAll("button")).find(
    // Ant Design 会在两个汉字按钮文字之间插入空格，按可见文案匹配。
    (item) =>
      (item.getAttribute("aria-label") ?? item.textContent)?.replace(
        /\s/g,
        "",
      ) === label.replace(/\s/g, ""),
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  button.click();
}

describe("图像标注保存操作", () => {
  it.each(["current", "other-frame", "global"])(
    "异常卡片定位 %s 对象不打开属性，保留异常页签及对象数据",
    async (target) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      if (target === "other-frame") {
        const track = snapshot.sequence.tracks.find(
          (item) => item.id === "result-1",
        )!;
        track.keyframes[2] = track.keyframes[1]!;
        delete track.keyframes[1];
      }
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      const id = target === "global" ? "global-weather" : "result-1";
      click(page, target === "global" ? "定位异常全局标签" : "定位异常车辆");
      await nextTick();
      expect(
        page.querySelector('[aria-label="测试选中对象"]')?.textContent,
      ).toBe(id);
      expect(focusResult).toHaveBeenLastCalledWith(
        expect.objectContaining({ id }),
        { preserveTab: true, openDetail: false },
      );
      expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
        snapshot.sequence,
      );
    },
  );

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 叠帧仅显示选中轨迹，取消选择隐藏，当前帧对象保持完整",
    async (mode) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      for (const track of snapshot.sequence.tracks) {
        track.keyframes[2] = { ...track.keyframes[1]!, x: 30 };
        track.keyframes[3] = { ...track.keyframes[1]!, x: 40 };
      }
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      testRoute.name = mode;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      click(page, "工作台配置");
      await vi.waitFor(() =>
        expect(document.querySelector("#aws-timeline")).not.toBeNull(),
      );
      document.querySelector<HTMLButtonElement>("#aws-timeline")!.click();
      await nextTick();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await nextTick();
      click(page, "切换测试叠帧");
      await nextTick();
      const canvas = page.querySelector("[data-previous-ids]")!;
      const count = canvas.getAttribute("data-result-count");
      const expectOverlays = (
        previous: string,
        next: string,
        paths: string,
      ) => {
        expect(canvas.getAttribute("data-previous-ids")).toBe(previous);
        expect(canvas.getAttribute("data-next-ids")).toBe(next);
        expect(canvas.getAttribute("data-path-ids")).toBe(paths);
        expect(canvas.getAttribute("data-result-count")).toBe(count);
      };
      expectOverlays("", "", "");
      click(page, "选中车辆对象");
      await nextTick();
      // 首帧没有前一帧，下一帧和完整路径仍只属于当前所选ID。
      expectOverlays("", "result-1", "result-1");
      click(page, "切换测试第二帧");
      await vi.waitFor(() =>
        expect(canvas.getAttribute("data-previous-ids")).toBe("result-1"),
      );
      expectOverlays("result-1", "result-1", "result-1");
      click(page, "选中第二个车辆对象");
      await nextTick();
      expectOverlays("result-2", "result-2", "result-2");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await nextTick();
      expectOverlays("", "", "");
      click(page, "选中环境标签");
      await nextTick();
      expectOverlays("", "", "");
      click(page, "选中车辆对象");
      await nextTick();
      click(page, "切换车辆对象可见性");
      await nextTick();
      expectOverlays("", "", "");
      click(page, "切换车辆对象可见性");
      await nextTick();
      expectOverlays("result-1", "result-1", "result-1");
      click(page, "切换测试叠帧");
      await nextTick();
      expectOverlays("", "", "");
      expect(canvas.getAttribute("data-only-selected")).toBe("false");
      // 切帧会更新暂存的当前帧投影，完整轨迹数据不应被叠帧过滤改写。
      expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
        snapshot.sequence,
      );
    },
  );

  it.each(["result-1", "global-weather"])(
    "%s 空名称可保存并刷新恢复，提交报错不跳样本，修复后允许提交",
    async (id) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults().map((result) =>
        result.id === id ? { ...result, labelName: "   " } : result,
      );
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      let page = mountPage();
      const waitIdle = async () => {
        await nextTick();
        await vi.waitFor(() =>
          expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
            "false",
          ),
        );
      };
      await waitIdle();
      click(page, "保存");
      await vi.waitFor(() =>
        expect(message.success).toHaveBeenCalledWith("标注结果已保存"),
      );
      expect(
        (await readImageAnnotationMock("sample-1")).results.find(
          (result) => result.id === id,
        )?.labelName,
      ).toBe("   ");
      dispose();
      // 重新挂载模拟刷新，名称异常必须继续存在，而不是被恢复为默认名称。
      page = mountPage();
      await waitIdle();
      vi.mocked(message.success).mockClear();
      click(page, "提交");
      await vi.waitFor(() =>
        expect(message.error).toHaveBeenCalledWith(
          "提交失败：存在必填属性缺失，请填写对象名称后再提交",
        ),
      );
      expect(message.success).not.toHaveBeenCalled();
      expect((await readImageAnnotationMock("sample-1")).status).toBe("saved");
      click(page, id === "result-1" ? "选中车辆对象" : "选中环境标签");
      await nextTick();
      click(page, "修复对象名称");
      await waitIdle();
      click(page, "提交");
      await vi.waitFor(() =>
        expect(message.success).toHaveBeenCalledWith("提交成功"),
      );
      expect((await readImageAnnotationMock("sample-1")).status).toBe(
        "submitted",
      );
    },
  );

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 中 B 仅为选中对象切换属性，输入、弹窗与组合输入不触发",
    async (mode) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      testRoute.name = mode;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "b" }));
      expect(toggleObjectDetail).not.toHaveBeenCalled();
      click(page, "选中车辆对象");
      await nextTick();
      for (const key of ["b", "B"])
        document.dispatchEvent(new KeyboardEvent("keydown", { key }));
      expect(toggleObjectDetail).toHaveBeenCalledTimes(2);
      // 属性显隐不会更换目标，也不拦截输入法、文字输入或组合按键。
      for (const flags of [
        { ctrlKey: true },
        { metaKey: true },
        { altKey: true },
        { shiftKey: true },
        { repeat: true },
        { isComposing: true },
      ]) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "b", ...flags }),
        );
      }
      const input = document.createElement("input");
      page.append(input);
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "b", bubbles: true }),
      );
      click(page, "快捷键");
      await nextTick();
      expect(page.querySelector(".ahp-content")?.textContent).toContain(
        "展示/隐藏对象属性面板",
      );
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "b" }));
      expect(toggleObjectDetail).toHaveBeenCalledTimes(2);
      expect(
        page.querySelector('[aria-label="测试选中对象"]')?.textContent,
      ).toBe("result-1");
    },
  );
  it.each(
    ["image-annotation-workbench", "image-annotation-quality"].flatMap(
      (mode) => [
        {
          mode,
          key: "m",
          attribute: "data-show-labels",
          initial: "true",
          changed: "false",
          action: "展示/隐藏标签",
        },
        {
          mode,
          key: "y",
          attribute: "data-show-measurement",
          initial: "false",
          changed: "true",
          action: "展示/隐藏测量工具",
        },
        {
          mode,
          key: "n",
          attribute: "data-only-selected",
          initial: "false",
          changed: "true",
          action: "仅显示选中",
        },
      ],
    ),
  )(
    "$mode 中 $key 只切换视图，输入与弹窗保留原键盘行为",
    async ({ mode, key, attribute, initial, changed, action }) => {
      testRoute.name = mode;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      const visible = () =>
        page.querySelector(`[${attribute}]`)?.getAttribute(attribute);
      const save = vi.spyOn(annotationMock, "saveImageAnnotationMock");
      expect(visible()).toBe(initial);
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
      await nextTick();
      expect(visible()).toBe(changed);
      for (const options of [
        { ctrlKey: true },
        { metaKey: true },
        { shiftKey: true },
        { altKey: true },
        { repeat: true },
        { isComposing: true },
      ]) {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key, ...options }),
        );
      }
      const input = document.createElement("input");
      page.append(input);
      input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      await nextTick();
      expect(visible()).toBe(changed);
      click(page, "快捷键");
      await nextTick();
      expect(page.querySelector(".ahp-content")?.textContent).toContain(action);
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
      await nextTick();
      expect(visible()).toBe(changed);
      page
        .querySelector<HTMLButtonElement>(
          ".annotation-help-panel .ant-modal-close",
        )!
        .click();
      await nextTick();
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: key.toUpperCase() }),
      );
      await nextTick();
      expect(visible()).toBe(initial);
      expect(save).not.toHaveBeenCalled();
    },
  );

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 可输入样本序号跳转，规范无效输入且重复确认不重复读取",
    async (mode) => {
      testRoute.name = mode;
      const page = mountPage();
      const waitIdle = async () => {
        await nextTick();
        await vi.waitFor(() =>
          expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
            "false",
          ),
        );
      };
      await waitIdle();
      const input = page.querySelector<HTMLInputElement>(
        '[aria-label="当前样本序号"]',
      )!;
      const read = vi.spyOn(annotationMock, "readImageAnnotationMock");
      // 使用真实输入及键盘事件验证序号规范和任意跳转，不依赖内部方法。
      const enter = async (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await nextTick();
        input.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            keyCode: 13,
            bubbles: true,
          }),
        );
        await waitIdle();
      };
      expect(input.value).toBe("1");
      await enter("5");
      expect(input.value).toBe("5");
      expect(read).toHaveBeenLastCalledWith("sample-5");
      input.dispatchEvent(new FocusEvent("blur"));
      await waitIdle();
      expect(read).toHaveBeenCalledTimes(1);
      await enter("99");
      expect(input.value).toBe("20");
      expect(
        page.querySelector<HTMLButtonElement>('[aria-label="下一样本"]')!
          .disabled,
      ).toBe(true);
      await enter("-3");
      expect(input.value).toBe("1");
      expect(
        page.querySelector<HTMLButtonElement>('[aria-label="上一样本"]')!
          .disabled,
      ).toBe(true);
      await enter("4.9");
      expect(input.value).toBe("4");
      const calls = read.mock.calls.length;
      for (const value of ["", "abc", "Infinity", "4"]) {
        await enter(value);
        expect(input.value).toBe("4");
      }
      expect(read).toHaveBeenCalledTimes(calls);
      input.value = "6";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      input.dispatchEvent(new FocusEvent("blur"));
      await waitIdle();
      expect(input.value).toBe("6");
      expect(read).toHaveBeenLastCalledWith("sample-6");
      click(page, "下一样本");
      await waitIdle();
      expect(input.value).toBe("7");
      click(page, "上一样本");
      await waitIdle();
      expect(input.value).toBe("6");
    },
  );

  it("读取样本期间禁用序号和前后导航，重复确认不发起并行切换", async () => {
    const page = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const snapshot = await readImageAnnotationMock("sample-2");
    let resolveRead!: (value: typeof snapshot) => void;
    const read = vi
      .spyOn(annotationMock, "readImageAnnotationMock")
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveRead = resolve)),
      );
    click(page, "下一样本");
    await nextTick();
    const input = page.querySelector<HTMLInputElement>(
      '[aria-label="当前样本序号"]',
    )!;
    expect(input.disabled).toBe(true);
    for (const label of ["上一样本", "下一样本"])
      expect(
        page.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
          .disabled,
      ).toBe(true);
    input.dispatchEvent(new FocusEvent("blur"));
    expect(read).toHaveBeenCalledTimes(1);
    resolveRead(snapshot);
    await vi.waitFor(() => expect(input.disabled).toBe(false));
    expect(input.value).toBe("2");
  });

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 中可整类显隐，混合状态先全部隐藏，单对象可独立切换",
    async (mode) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.results[0]!.visible = false;
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      testRoute.name = mode;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      /** 读取真实暂存结果，覆盖父级事件接线及两种模式的权限判断。 */
      const getResults = async () =>
        (await readImageAnnotationMock("sample-1")).results;
      click(page, "切换车辆类别可见性");
      await nextTick();
      expect(
        (await getResults())
          .filter((item) => item.label === "车辆")
          .every((item) => !item.visible),
      ).toBe(true);
      expect(
        (await getResults()).filter((item) => item.label !== "车辆"),
      ).toEqual(
        expect.arrayContaining(
          snapshot.results.filter((item) => item.label !== "车辆"),
        ),
      );
      click(page, "切换车辆类别可见性");
      await nextTick();
      expect(
        (await getResults())
          .filter((item) => item.label === "车辆")
          .every((item) => item.visible),
      ).toBe(true);
      click(page, "切换车辆对象可见性");
      await nextTick();
      const results = await getResults();
      expect(results.find((item) => item.id === "result-1")?.visible).toBe(
        false,
      );
      expect(results.find((item) => item.id === "result-2")?.visible).toBe(
        true,
      );
    },
  );

  it.each(["button", "1", "drop"])(
    "通过 %s 切到移动工具清空选择，数据和撤回历史不变",
    async (entry) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      page
        .querySelector<HTMLButtonElement>('[aria-label="多边形工具"]')!
        .click();
      click(page, "选中车辆对象");
      await nextTick();
      expect(
        page.querySelector('[aria-label="测试选中对象"]')?.textContent,
      ).toBe("result-1");
      if (entry === "button")
        page
          .querySelector<HTMLButtonElement>('[aria-label="移动工具"]')!
          .click();
      else if (entry === "1")
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
      else click(page, "拖入移动工具");
      await nextTick();
      expect(
        page.querySelector('[aria-label="测试选中对象"]')?.textContent,
      ).toBe("未选中");
      expect(
        page
          .querySelector('[aria-label="移动工具"]')
          ?.classList.contains("iaw-tool--active"),
      ).toBe(true);
      expect(
        page.querySelector<HTMLButtonElement>('[title="撤回"]')?.disabled,
      ).toBe(true);
      expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
    },
  );

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 中 Esc 取消对象焦点，不删除对象或更换工具",
    async (mode) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      testRoute.name = mode;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      click(page, "选中车辆对象");
      await nextTick();
      const target = [
        ...page.querySelectorAll<HTMLButtonElement>("button"),
      ].find((button) => button.textContent === "选中车辆对象")!;
      target.focus();
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      await nextTick();
      expect(event.defaultPrevented).toBe(true);
      expect(
        page.querySelector('[aria-label="测试选中对象"]')?.textContent,
      ).toBe("未选中");
      expect(document.activeElement).not.toBe(target);
      expect(
        page
          .querySelector('[aria-label="移动工具"]')
          ?.classList.contains("iaw-tool--active"),
      ).toBe(true);
      const undoButton =
        page.querySelector<HTMLButtonElement>('[title="撤回"]');
      if (mode === "image-annotation-quality") {
        // 审核模式已移除撤回按钮，取消焦点后仍不显示。
        expect(undoButton).toBeNull();
      } else {
        expect(undoButton?.disabled).toBe(true);
      }
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
      expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
    },
  );

  it("Esc 可取消输入框中的对象焦点，打开下拉框时优先关闭浮层", async () => {
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "选中环境标签");
    const input = document.createElement("input");
    page.append(input);
    input.setAttribute("aria-expanded", "true");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(page.querySelector('[aria-label="测试选中对象"]')?.textContent).toBe(
      "global-weather",
    );
    input.removeAttribute("aria-expanded");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(page.querySelector('[aria-label="测试选中对象"]')?.textContent).toBe(
      "未选中",
    );
  });

  it.each(["Backspace", "Delete"])(
    "选中对象后按 %s 删除并暂存，撤回恢复完整对象",
    async (key) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      await vi.waitFor(() =>
        expect(
          [...page.querySelectorAll("button")].find(
            (button) => button.textContent === "绘制测试矩形",
          )?.disabled,
        ).toBe(false),
      );
      click(page, "选中车辆对象");
      const before = await readImageAnnotationMock("sample-1");
      expect(before.sequence?.tracks).toHaveLength(3);
      const event = new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(event);
      await nextTick();
      expect(event.defaultPrevented).toBe(true);
      expect(
        (await readImageAnnotationMock("sample-1")).sequence?.tracks,
      ).toHaveLength(2);
      click(page, "撤回");
      await nextTick();
      expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
        before.sequence,
      );
      // 删除后已清空选择，撤回不自动重新选择，重复按键不能误删其他对象。
      const repeated = new KeyboardEvent("keydown", { key, cancelable: true });
      document.dispatchEvent(repeated);
      expect(repeated.defaultPrevented).toBe(false);
    },
  );

  it("输入、弹窗、组合键、输入法和长按重复不会删除选中对象", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    await vi.waitFor(() =>
      expect(
        [...page.querySelectorAll("button")].find(
          (button) => button.textContent === "绘制测试矩形",
        )?.disabled,
      ).toBe(false),
    );
    click(page, "选中车辆对象");
    const before = await readImageAnnotationMock("sample-1");
    for (const selector of [
      "input",
      "textarea",
      "select",
      "contenteditable",
      "dialog",
    ]) {
      const target = document.createElement(
        ["contenteditable", "dialog"].includes(selector) ? "div" : selector,
      );
      if (selector === "contenteditable")
        target.setAttribute("contenteditable", "true");
      if (selector === "dialog") target.setAttribute("role", "dialog");
      page.append(target);
      for (const key of ["Backspace", "Delete"]) {
        const event = new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
      }
      target.remove();
    }
    for (const flags of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { shiftKey: true },
      { isComposing: true },
      { repeat: true },
    ]) {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Delete", ...flags }),
      );
    }
    page.querySelector<HTMLButtonElement>('[aria-label="快捷键"]')!.click();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
    expect(await readImageAnnotationMock("sample-1")).toEqual(before);
  });

  it("未选中对象和选中全局标签时删除快捷键不执行", async () => {
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const before = await readImageAnnotationMock("sample-1");
    for (const selected of [false, true]) {
      if (selected) click(page, "选中环境标签");
      for (const key of ["Backspace", "Delete"]) {
        const event = new KeyboardEvent("keydown", { key, cancelable: true });
        document.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
      }
    }
    expect(await readImageAnnotationMock("sample-1")).toEqual(before);
  });

  it("审核模式下选中的对象不能通过删除快捷键移除", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "选中车辆对象");
    for (const key of ["Backspace", "Delete"])
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
    expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
  });

  it("HTTP 无原生 UUID 仍能保存样本批注，复用当前批次并保留历史，失败保留输入", async () => {
    // 普通 HTTP 只提供 getRandomValues，首条批注和审核批次都需走兼容路径。
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    });
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const initial = await readImageAnnotationMock("sample-1");
    click(page, "样本批注");
    await nextTick();
    const dialog = await vi.waitFor(() => {
      const item = Array.from(
        document.querySelectorAll<HTMLElement>('[role="dialog"]'),
      ).find((element) => element.textContent?.includes("样本批注"));
      expect(item).toBeDefined();
      return item!;
    });
    expect(
      dialog.querySelector<HTMLInputElement>('input[value="must-fix"]')!
        .checked,
    ).toBe(true);
    const input = dialog.querySelector("textarea")!;
    input.value = "所有标签需要贴边";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    dialog
      .querySelector<HTMLInputElement>('input[value="suggestion"]')!
      .click();
    await nextTick();
    click(dialog, "保存");
    await vi.waitFor(() =>
      expect(message.success).toHaveBeenCalledWith("保存成功"),
    );
    const saved = await readImageAnnotationMock("sample-1");
    expect(saved.comments.slice(0, initial.comments.length)).toEqual(
      initial.comments,
    );
    expect(saved.comments.at(-1)).toMatchObject({
      labelName: "样本",
      reason: "所有标签需要贴边",
      type: "suggestion",
      review: { id: saved.activeReview!.id, reviewer: "测试审核人" },
    });
    click(page, "定位样本批注");
    expect(message.warning).not.toHaveBeenCalled();
    click(page, "样本批注");
    await nextTick();
    expect(input.value).toBe("所有标签需要贴边");
    input.value = "修改后的样本意见";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    failMockFileWrites();
    click(dialog, "保存");
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
    expect(input.value).toBe("修改后的样本意见");
    expect(dialog.style.display).not.toBe("none");
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      saved.comments,
    );
    vi.mocked(annotationMock.saveImageAnnotationMock).mockRestore();
    click(dialog, "保存");
    await vi.waitFor(() => expect(message.success).toHaveBeenCalledTimes(2));
    const updated = await readImageAnnotationMock("sample-1");
    expect(updated.activeReview).toEqual(saved.activeReview);
    expect(updated.comments).toHaveLength(saved.comments.length);
    expect(updated.comments.at(-1)).toMatchObject({
      id: saved.comments.at(-1)!.id,
      labelName: "样本",
      reason: "修改后的样本意见",
    });
  });

  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 进入默认选中移动工具并关闭时间轴，审核地址切回标注模式",
    async (routeName) => {
      testRoute.name = routeName;
      const page = mountPage();
      await nextTick();
      expect(page.querySelector('[aria-label="测试时间轴"]')).toBeNull();
      expect(
        page
          .querySelector('[aria-label="移动工具"]')
          ?.classList.contains("iaw-tool--active"),
      ).toBe(true);
      // 审核直达入口会归一到标注路由，常规入口无需重新导航。
      if (routeName === "image-annotation-quality")
        expect(routerReplace).toHaveBeenCalledWith({
          name: "image-annotation-workbench",
        });
      else expect(routerReplace).not.toHaveBeenCalled();
    },
  );
  it.each(["image-annotation-workbench", "image-annotation-quality"])(
    "%s 的对象复制粘贴快捷键与输入框、全局标签和审核模式隔离",
    async (routeName) => {
      const snapshot = await readImageAnnotationMock("sample-1");
      snapshot.results = createImageAnnotationTestResults();
      snapshot.sequence = createSequence(snapshot.results);
      await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
      testRoute.name = routeName;
      const page = mountPage();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
      /** 使用可取消键盘事件，检查原生剪贴板是否被业务快捷键接管。 */
      function shortcut(
        key: string,
        target: EventTarget = document,
        metaKey = false,
      ): KeyboardEvent {
        const event = new KeyboardEvent("keydown", {
          key,
          ctrlKey: !metaKey,
          metaKey,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(event);
        return event;
      }
      expect(shortcut("v").defaultPrevented).toBe(false);
      click(page, "选中车辆对象");
      await nextTick();
      shortcut("c");
      shortcut("v");
      if (routeName === "image-annotation-quality") {
        expect(startPaste).not.toHaveBeenCalled();
        return;
      }
      expect(startPaste).toHaveBeenCalledTimes(1);
      expect(startPaste.mock.calls[0]![0]).toMatchObject({
        id: "result-1",
        label: "车辆",
        visible: true,
      });
      startPaste.mockClear();
      const input = document.createElement("input");
      page.append(input);
      expect(shortcut("c", input).defaultPrevented).toBe(false);
      expect(shortcut("v", input).defaultPrevented).toBe(false);
      expect(startPaste).not.toHaveBeenCalled();
      click(page, "切换车辆对象可见性");
      await nextTick();
      shortcut("v", document, true);
      expect(startPaste).toHaveBeenCalledTimes(1);
      // 复制的是此前快照，不受源对象显隐变化影响。
      expect(startPaste.mock.calls[0]![0].visible).toBe(true);
      click(page, "选中环境标签");
      await nextTick();
      expect(shortcut("c").defaultPrevented).toBe(false);
      click(page, "快捷键");
      await nextTick();
      startPaste.mockClear();
      expect(shortcut("v").defaultPrevented).toBe(false);
      expect(startPaste).not.toHaveBeenCalled();
    },
  );

  it("HTTP 无原生 UUID 绘制后自动暂存，切换样本及重新挂载恢复完整标注", async () => {
    vi.stubGlobal("crypto", {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    });
    let page = mountPage();
    const waitIdle = async () => {
      await nextTick();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
    };
    await waitIdle();
    click(page, "绘制测试矩形");
    const draft = await readImageAnnotationMock("sample-1");
    expect(draft.sequence?.tracks).toHaveLength(1);
    expect(draft.sequence?.tracks[0].keyframes[1].label).toBe("小轿车");
    expect(draft.status).toBe("draft");
    click(page, "下一样本");
    await waitIdle();
    expect(
      (await readImageAnnotationMock("sample-2")).results.every(
        (item) => item.isGlobalTag,
      ),
    ).toBe(true);
    click(page, "上一样本");
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
      draft.sequence,
    );
    dispose();
    page = mountPage();
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
      draft.sequence,
    );
  });

  it("配置面板清除全帧标注并还原审核批注，标注可撤回且不影响其他样本", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    const initialComments = structuredClone(snapshot.comments);
    // 模拟删除初始批注、添加新内容并留有上一轮审核结论的样本。
    snapshot.activeReview = snapshot.comments[0].review;
    snapshot.review = {
      decision: "reject",
      reason: "需要返工",
      type: "must-fix",
    };
    snapshot.comments = [
      { ...snapshot.comments[0], id: "comment-custom", reason: "新增审核意见" },
    ];
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    const track = snapshot.sequence.tracks[0];
    const first = track.keyframes[1];
    track.keyframes[9] = { ...first, x: 70 };
    track.interpolated[5] = { ...first, x: 46 };
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    const otherSample = await readImageAnnotationMock("sample-2");
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    page.querySelector<HTMLButtonElement>('[aria-label="工作台配置"]')!.click();
    await vi.waitFor(() =>
      expect(
        document.querySelector('[aria-label="工作台配置"][role="dialog"]'),
      ).not.toBeNull(),
    );
    document.querySelector<HTMLButtonElement>("#aws-timeline")!.click();
    await nextTick();
    expect(page.querySelector('[aria-label="测试时间轴"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>("#aws-timeline")!.click();
    await nextTick();
    expect(page.querySelector('[aria-label="测试时间轴"]')).toBeNull();
    document.querySelector<HTMLButtonElement>("#aws-quality-mode")!.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "image-annotation-quality",
    });
    click(document.body, "清除数据");
    await vi.waitFor(() =>
      expect(message.success).toHaveBeenCalledWith("当前样本标注数据已清除"),
    );
    const cleared = await readImageAnnotationMock("sample-1");
    expect(cleared.sequence?.tracks).toEqual([]);
    expect(cleared.results.every((result) => result.isGlobalTag)).toBe(true);
    expect(cleared.comments).toEqual(initialComments);
    expect(cleared.activeReview).toBeUndefined();
    expect(cleared.review).toBeUndefined();
    expect(await readImageAnnotationMock("sample-2")).toEqual(otherSample);
    click(page, "撤回");
    click(page, "保存");
    await vi.waitFor(() =>
      expect(message.success).toHaveBeenCalledWith("标注结果已保存"),
    );
    expect((await readImageAnnotationMock("sample-1")).sequence).toEqual(
      snapshot.sequence,
    );
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      initialComments,
    );
    // 重建页面继续读取重置结果，不恢复清除前的批注或审核批次。
    dispose();
    const reopened = mountPage();
    await vi.waitFor(() =>
      expect(reopened.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const restored = await readImageAnnotationMock("sample-1");
    expect(restored.comments).toEqual(initialComments);
    expect(restored.activeReview).toBeUndefined();
    expect(restored.review).toBeUndefined();
  });

  it("清除保存失败时保留原标注、审核批注及历史", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.activeReview = snapshot.comments[0].review;
    snapshot.review = {
      decision: "reject",
      reason: "需要返工",
      type: "must-fix",
    };
    snapshot.comments = snapshot.comments.slice(1);
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    page.querySelector<HTMLButtonElement>('[aria-label="工作台配置"]')!.click();
    await vi.waitFor(() =>
      expect(document.querySelector(".aws-clear")).not.toBeNull(),
    );
    failMockFileWrites();
    click(document.body, "清除数据");
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
    expect(await readImageAnnotationMock("sample-1")).toEqual(snapshot);
    expect(
      page.querySelector<HTMLButtonElement>('[title="撤回"]')!.disabled,
    ).toBe(true);
    expect(message.success).not.toHaveBeenCalled();
  });

  it("对象删除接入工作台，保存后移除指定对象并支持撤回", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    const page = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "删除车辆对象");
    click(page, "保存");
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(
      (await readImageAnnotationMock("sample-1")).sequence?.tracks.some(
        (track) => track.id === "result-1",
      ),
    ).toBe(false);
    click(page, "撤回");
    click(page, "保存");
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(
      (await readImageAnnotationMock("sample-1")).sequence?.tracks.some(
        (track) => track.id === "result-1",
      ),
    ).toBe(true);
  });

  it("移动、矩形、多边形、线段、立体框、点和骨骼配置可用", async () => {
    const page = mountPage();
    await nextTick();
    expect(page.querySelector('[aria-label="矩形工具（AI辅助）"]')).toBeNull();
    const tools = [
      ["1", "移动工具"],
      ["2", "矩形工具"],
      ["7", "点工具"],
      ["4", "线段工具"],
      ["5", "立体框工具"],
      ["3", "多边形工具"],
    ];
    for (const [key, label] of tools) {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      await nextTick();
      expect(
        page
          .querySelector(`.iaw-tools [aria-label="${label}"]`)
          ?.classList.contains("iaw-tool--active"),
      ).toBe(true);
    }
    const cuboidButton = page.querySelector<HTMLButtonElement>(
      '[aria-label="立体框工具"]',
    )!;
    expect(cuboidButton.disabled).toBe(false);
    cuboidButton.click();
    await nextTick();
    expect(cuboidButton.classList.contains("iaw-tool--active")).toBe(true);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "3", bubbles: true }),
    );
    await nextTick();
    const input = document.createElement("input");
    page.append(input);
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "1", bubbles: true }),
    );
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "1", ctrlKey: true }),
    );
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "1", isComposing: true }),
    );
    await nextTick();
    expect(
      page
        .querySelector('[aria-label="多边形工具"]')
        ?.classList.contains("iaw-tool--active"),
    ).toBe(true);
    // 旧的 Q 键不再切换工具。
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "q" }));
    await nextTick();
    expect(
      page
        .querySelector('[aria-label="多边形工具"]')
        ?.classList.contains("iaw-tool--active"),
    ).toBe(true);
    page.querySelector<HTMLButtonElement>('[aria-label="快捷键"]')!.click();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    await nextTick();
    expect(
      page
        .querySelector('[aria-label="多边形工具"]')
        ?.classList.contains("iaw-tool--active"),
    ).toBe(true);
  });

  it("骨骼点工具可以点击选中，审核仍不提供入口", async () => {
    const page = mountPage();
    await nextTick();
    const button = page.querySelector<HTMLButtonElement>(
      '[aria-label="骨骼点工具"]',
    )!;
    expect(button.disabled).toBe(false);
    button.click();
    await nextTick();
    expect(button.classList.contains("iaw-tool--active")).toBe(true);
  });

  it("审核模式快捷键不会启用绘制工具", async () => {
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "6" }));
    await nextTick();
    expect(page.querySelectorAll(".iaw-tools button")).toHaveLength(2);
    expect(
      page
        .querySelector('[aria-label="移动工具"]')
        ?.classList.contains("iaw-tool--active"),
    ).toBe(true);
  });

  it("没有当前审核批次时拒绝删除初始历史卡片的批注", async () => {
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const before = await readImageAnnotationMock("sample-1");
    click(page, "删除样本批注");
    click(page, "删除历史批注");
    await nextTick();
    expect(await readImageAnnotationMock("sample-1")).toEqual(before);
    expect(message.error).not.toHaveBeenCalled();
  });

  it("审核评论对应对象已删除时保持当前选择并提示", async () => {
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "定位已删除对象");
    expect(message.warning).toHaveBeenCalledWith("标签对象已被删除");
  });

  it("审核删除支持暂存，保存失败保留批注，标注模式拒绝删除", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    const review = {
      id: "current-review",
      createdAt: "2026-10-23T10:30:00+08:00",
      reviewer: "测试审核人",
    };
    snapshot.activeReview = review;
    snapshot.comments.push(
      { ...snapshot.comments[0], id: "current-comment-1", review },
      { ...snapshot.comments[1], id: "current-comment-2", review },
    );
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    testRoute.name = "image-annotation-quality";
    let page = mountPage();
    /** 等待页面异步读写结束，确保断言覆盖保存结果。 */
    const waitIdle = async () => {
      await nextTick();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
    };
    await waitIdle();
    const before = await readImageAnnotationMock("sample-1");
    click(page, "删除历史批注");
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      before.comments,
    );
    click(page, "删除样本批注");
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      before.comments,
    );
    click(page, "删除当前批注1");
    await waitIdle();
    const after = await readImageAnnotationMock("sample-1");
    expect(after.comments).toEqual(
      before.comments.filter((comment) => comment.id !== "current-comment-1"),
    );
    expect(after.sequence).toEqual(
      before.sequence ?? createSequence(before.results),
    );
    expect(after.activeReview).toEqual(before.activeReview);
    dispose();
    page = mountPage();
    await waitIdle();
    failMockFileWrites();
    click(page, "删除当前批注2");
    await waitIdle();
    expect(message.error).toHaveBeenCalled();
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      after.comments,
    );
    dispose();
    testRoute.name = "image-annotation-workbench";
    page = mountPage();
    await waitIdle();
    vi.mocked(message.error).mockClear();
    click(page, "删除当前批注2");
    await waitIdle();
    expect(message.error).not.toHaveBeenCalled();
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      after.comments,
    );
  });

  it("驳回仅二次确认，取消不保存，确认保留批注且保存期间禁止重复操作", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    snapshot.activeReview = {
      id: "reject-review",
      createdAt: "2026-11-03 10:00:00",
      reviewer: "测试审核人",
    };
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const before = await readImageAnnotationMock("sample-1");
    const originalSave = annotationMock.saveImageAnnotationMock;
    const save = vi.spyOn(annotationMock, "saveImageAnnotationMock");
    click(page, "驳回");
    const dialog = await vi.waitFor(() => {
      const element = [
        ...document.querySelectorAll<HTMLElement>('[role="dialog"]'),
      ].find((item) => item.textContent?.includes("确定驳回当前样本吗？"));
      expect(element?.textContent).toContain("确定驳回当前样本吗？");
      return element!;
    });
    expect(dialog.querySelector("input, textarea, [role='radio']")).toBeNull();
    click(dialog, "取消");
    await nextTick();
    expect(save).not.toHaveBeenCalled();
    expect(await readImageAnnotationMock("sample-1")).toEqual(before);
    click(page, "驳回");
    await nextTick();
    // 暂缓写入以验证确认按钮、取消和关闭在整个保存期间受保护。
    let releaseSave = () => {};
    const pending = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    save.mockImplementation(async (id, value) => {
      await pending;
      await originalSave(id, value);
    });
    click(dialog, "确认");
    await nextTick();
    click(dialog, "确认");
    click(dialog, "取消");
    await nextTick();
    expect(save).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector(".ant-modal-close")).toBeNull();
    expect(
      [...dialog.querySelectorAll("button")].find((button) =>
        button.textContent?.replace(/\s/g, "").includes("取消"),
      )?.disabled,
    ).toBe(true);
    releaseSave();
    await vi.waitFor(() =>
      expect(message.warning).toHaveBeenCalledWith("样本已驳回"),
    );
    const after = await readImageAnnotationMock("sample-1");
    expect(after.review).toEqual({
      decision: "reject",
      reason: "",
      type: "must-fix",
    });
    expect(after.activeReview).toBeUndefined();
    expect(after.comments).toEqual(before.comments);
    expect(after.sequence).toEqual(before.sequence);
  });

  it("驳回保存失败保留确认框和审核状态，重试成功后才结束审核", async () => {
    testRoute.name = "image-annotation-quality";
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    const before = await readImageAnnotationMock("sample-1");
    const save = vi
      .spyOn(annotationMock, "saveImageAnnotationMock")
      .mockRejectedValueOnce(new Error("write failed"));
    click(page, "驳回");
    await nextTick();
    const dialog = await vi.waitFor(() => {
      const element = [
        ...document.querySelectorAll<HTMLElement>('[role="dialog"]'),
      ].find((item) => item.textContent?.includes("确定驳回当前样本吗？"));
      expect(element?.textContent).toContain("确定驳回当前样本吗？");
      return element!;
    });
    click(dialog, "确认");
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
    expect(dialog.style.display).not.toBe("none");
    expect(await readImageAnnotationMock("sample-1")).toEqual(before);
    expect(message.warning).not.toHaveBeenCalled();
    click(dialog, "确认");
    await vi.waitFor(() =>
      expect(message.warning).toHaveBeenCalledWith("样本已驳回"),
    );
    expect(save).toHaveBeenCalledTimes(2);
    expect((await readImageAnnotationMock("sample-1")).review?.decision).toBe(
      "reject",
    );
  });

  it("多个对象共用审核卡片，重建组件延续会话批次，通过和驳回后开启新批次", async () => {
    const snapshot = await readImageAnnotationMock("sample-1");
    snapshot.results = createImageAnnotationTestResults();
    snapshot.sequence = createSequence(snapshot.results);
    await annotationMock.saveImageAnnotationMock("sample-1", snapshot);
    testRoute.name = "image-annotation-quality";
    let page = mountPage();
    /** 等待异步样本读写完成后再执行后续操作。 */
    const waitIdle = async () => {
      await nextTick();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
    };
    /** 沿用用户逐对象打开弹窗、填写并保存的入口。 */
    const addComment = async (objectName: string) => {
      click(page, `批注${objectName}`);
      await nextTick();
      const dialog = await vi.waitFor(() => {
        const visible = [
          ...document.querySelectorAll<HTMLElement>('[role="dialog"]'),
        ].find(
          (item) =>
            item.style.display !== "none" && item.querySelector("textarea"),
        );
        expect(visible).toBeDefined();
        return visible!;
      });
      const input = dialog.querySelector("textarea")!;
      input.value = `${objectName}边框需调整`;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      click(dialog, "保存");
      await waitIdle();
    };
    await waitIdle();
    await addComment("车辆1");
    const first = (await readImageAnnotationMock("sample-1")).activeReview!;
    expect(first.reviewer).toBe("测试审核人");
    await addComment("车辆2");
    expect(
      (await readImageAnnotationMock("sample-1")).comments
        .slice(-2)
        .map((comment) => comment.review?.id),
    ).toEqual([first.id, first.id]);
    dispose();
    page = mountPage();
    await waitIdle();
    await addComment("车辆1");
    expect((await readImageAnnotationMock("sample-1")).activeReview).toEqual(
      first,
    );
    click(page, "通过");
    await waitIdle();
    expect(
      (await readImageAnnotationMock("sample-1")).activeReview,
    ).toBeUndefined();
    await addComment("车辆2");
    const second = (await readImageAnnotationMock("sample-1")).activeReview!;
    expect(second.id).not.toBe(first.id);
    click(page, "驳回");
    await nextTick();
    const rejectDialog = await vi.waitFor(() => {
      const visible = [
        ...document.querySelectorAll<HTMLElement>('[role="dialog"]'),
      ].find(
        (item) =>
          item.style.display !== "none" && item.textContent?.includes("确认"),
      );
      expect(visible).toBeDefined();
      return visible!;
    });
    click(rejectDialog, "确认");
    await waitIdle();
    expect(
      (await readImageAnnotationMock("sample-1")).activeReview,
    ).toBeUndefined();
    await addComment("车辆1");
    expect(
      (await readImageAnnotationMock("sample-1")).activeReview?.id,
    ).not.toBe(second.id);
    const beforeFailure = await readImageAnnotationMock("sample-1");
    failMockFileWrites();
    click(page, "通过");
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).activeReview).toEqual(
      beforeFailure.activeReview,
    );
    await addComment("车辆2");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "车辆2边框需调整",
    );
    expect((await readImageAnnotationMock("sample-1")).comments).toEqual(
      beforeFailure.comments,
    );
  });

  it("进入设计器显示专属标签页标题，离开后恢复原标题", () => {
    const originalTitle = document.title;
    mountPage();
    expect(document.title).toBe("顺昌2D图像标注设计器");
    dispose();
    dispose = () => {};
    expect(document.title).toBe(originalTitle);
  });

  it("未提交样本修改显示未保存，保存及刷新显示已保存，各样本独立", async () => {
    for (const id of ["sample-1", "sample-2"]) {
      const seed = await readImageAnnotationMock(id);
      await annotationMock.saveImageAnnotationMock(id, {
        ...seed,
        status: "draft",
      });
    }
    const page = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("未保存");
    click(page, "保存");
    await nextTick();
    await vi.waitFor(() =>
      expect(message.success).toHaveBeenCalledWith("标注结果已保存"),
    );
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已保存");
    expect((await readImageAnnotationMock("sample-1")).status).toBe("saved");
    click(page, "下一样本");
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector(".iaw-status-label")?.textContent).toBe(
        "未保存",
      ),
    );
    dispose();
    const reopened = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(reopened.querySelector(".iaw-status-label")?.textContent).toBe(
        "未保存",
      ),
    );
    await vi.waitFor(() =>
      expect(reopened.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(reopened, "上一样本");
    await vi.waitFor(() =>
      expect(reopened.querySelector(".iaw-status-label")?.textContent).toBe(
        "已保存",
      ),
    );
    await vi.waitFor(() =>
      expect(reopened.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(reopened, "绘制测试矩形");
    await nextTick();
    expect(reopened.querySelector(".iaw-status-label")?.textContent).toBe(
      "未保存",
    );
  });

  it("提交停留本样本并锁定，刷新保留，显式编辑才能重新修改", async () => {
    const seed = await readImageAnnotationMock("sample-1");
    seed.results = createImageAnnotationTestResults();
    seed.sequence = createSequence(seed.results);
    await annotationMock.saveImageAnnotationMock("sample-1", seed);
    let page = mountPage();
    // 等待暂存与样本加载结束，避免在禁用按钮期间触发下一次操作。
    const waitIdle = async () => {
      await nextTick();
      await vi.waitFor(() =>
        expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
          "false",
        ),
      );
    };
    await waitIdle();
    click(page, "提交");
    await waitIdle();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已提交");
    expect(page.querySelector('[aria-label="保存"]')).toBeNull();
    expect(page.querySelector('[aria-label="提交"]')).toBeNull();
    expect(page.querySelector('[aria-label="编辑"]')).not.toBeNull();
    expect(
      page.querySelector<HTMLInputElement>('[aria-label="当前样本序号"]')!
        .value,
    ).toBe("1");
    const submitted = await readImageAnnotationMock("sample-1");
    // 子组件即使触发过期写入事件，页面仍须拦截；键盘删除及粘贴同样无效。
    click(page, "选中车辆对象");
    await nextTick();
    click(page, "修复对象名称");
    click(page, "删除车辆对象");
    click(page, "绘制测试矩形");
    for (const key of ["Delete", "Backspace", "2"])
      document.dispatchEvent(new KeyboardEvent("keydown", { key }));
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "v", ctrlKey: true }),
    );
    await waitIdle();
    expect(await readImageAnnotationMock("sample-1")).toEqual(submitted);
    expect(startPaste).not.toHaveBeenCalled();
    click(page, "下一样本");
    await waitIdle();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("未保存");
    click(page, "矩形工具");
    await nextTick();
    click(page, "上一样本");
    await waitIdle();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已提交");
    expect(
      page
        .querySelector('[aria-label="移动工具"]')
        ?.classList.contains("iaw-tool--active"),
    ).toBe(true);
    dispose();
    page = mountPage();
    await waitIdle();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已提交");
    click(page, "切换车辆对象可见性");
    await waitIdle();
    expect((await readImageAnnotationMock("sample-1")).status).toBe(
      "submitted",
    );
    click(page, "编辑");
    await waitIdle();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已保存");
    expect((await readImageAnnotationMock("sample-1")).status).toBe("saved");
    expect(page.querySelector('[aria-label="保存"]')).not.toBeNull();
    expect(page.querySelector('[aria-label="提交"]')).not.toBeNull();
    click(page, "绘制测试矩形");
    await waitIdle();
    expect(
      (await readImageAnnotationMock("sample-1")).sequence?.tracks,
    ).toHaveLength(submitted.sequence!.tracks.length + 1);
  });

  it("解除提交状态保存失败时继续锁定样本", async () => {
    const seed = await readImageAnnotationMock("sample-1");
    await annotationMock.saveImageAnnotationMock("sample-1", {
      ...seed,
      status: "submitted",
    });
    const page = mountPage();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    failMockFileWrites();
    click(page, "编辑");
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("已提交");
    expect(page.querySelector('[aria-label="保存"]')).toBeNull();
    expect((await readImageAnnotationMock("sample-1")).status).toBe(
      "submitted",
    );
  });

  it("提交暂存失败保留当前样本及标注，不提示成功或题目结束", async () => {
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "绘制测试矩形");
    // 等待新对象自动暂存结束，再模拟本次提交失败；暂存期间提交按钮不可点。
    await vi.waitFor(() =>
      expect(
        page.querySelector<HTMLButtonElement>('[aria-label="提交"]')!.disabled,
      ).toBe(false),
    );
    const draft = await readImageAnnotationMock("sample-1");
    failMockFileWrites();
    click(page, "提交");
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
    expect(
      page.querySelector<HTMLInputElement>('[aria-label="当前样本序号"]')!
        .value,
    ).toBe("1");
    expect(await readImageAnnotationMock("sample-1")).toEqual(draft);
    expect(message.success).not.toHaveBeenCalled();
    expect(message.info).not.toHaveBeenCalled();
  });

  it("写入失败保持未保存且不提示成功", async () => {
    const page = mountPage();
    await nextTick();
    failMockFileWrites();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, "保存");
    await nextTick();
    expect(page.querySelector(".iaw-status-label")?.textContent).toBe("未保存");
    expect(message.success).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(message.error).toHaveBeenCalled());
  });
});

// 真实LLM上下文复用原画布事件和保存按钮，传统用例继续使用同一页面。
describe("大模型工作台接入", () => {
  it("试标标注新标签页定位指定样本并只读展示图片和原标注，切图不混入演示结果", async () => {
    const fixture = createLlmWorkbenchContext();
    fixture.reviewLevel = undefined;
    fixture.canEdit = false;
    const second = structuredClone(fixture.sample);
    second.id = "dataset-real-10";
    second.name = "第二张试标图片";
    second.imageUrl = "/second-trial.jpg";
    second.result!.current = {
      data: { targets: [], tags: { road: "郊区" }, caption: "第二张标注描述" },
    };
    second.result!.objects = [];
    second.result!.tags = { road: "郊区" };
    second.result!.caption = "第二张标注描述";
    fixture.task.samples.push(second);
    const frameApi = await import("@/api/image-annotation-workbench");
    // 真实资源经任务上下文读取，不能只在标题中换样本而保留演示底图。
    const frame = vi
      .spyOn(frameApi, "loadAnnotationFrame")
      .mockImplementation(async (id, frame) => {
        const sample = fixture.task.samples.find((sample) => sample.id === id)!;
        return {
          sampleId: id,
          frame,
          sceneOffset: 0,
          imageUrl: sample?.imageUrl,
          imageWidth: sample?.imageWidth,
          imageHeight: sample?.imageHeight,
        };
      });
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    const load = vi
      .spyOn(llmApi, "getLlmWorkbenchContext")
      .mockImplementation(async (_project, _task, id) => ({
        ...fixture,
        sample:
          fixture.task.samples.find((sample) => sample.id === id) ??
          fixture.sample,
      }));
    testRoute.query = {
      projectId: "PJ-LLM",
      taskId: "ann-1",
      itemId: second.id,
    };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(load).toHaveBeenCalledWith("PJ-LLM", "ann-1", second.id);
    expect(
      page.querySelector('[aria-label="当前样本序号"]')?.getAttribute("title"),
    ).toBe(second.name);
    expect(
      page.querySelector("[data-readonly]")?.getAttribute("data-readonly"),
    ).toBe("true");
    expect(page.textContent).toContain("第二张标注描述");
    expect(page.textContent).toContain("郊区");
    expect(frame).toHaveBeenCalledWith(second.id, 1, {
      projectId: "PJ-LLM",
      taskId: "ann-1",
    });
    await vi.waitFor(() =>
      expect(
        page.querySelector("[data-image-url]")?.getAttribute("data-image-url"),
      ).toBe(second.imageUrl),
    );
    expect(
      page
        .querySelector("[data-target-count]")
        ?.getAttribute("data-target-count"),
    ).toBe("0");
    expect(
      page.querySelector('[aria-label="保存修订"]')?.hasAttribute("disabled"),
    ).toBe(true);
    click(page, "切换到夜间主题");
    await nextTick();
    expect(
      page
        .querySelector("main")
        ?.classList.contains("annotation-workbench--light"),
    ).toBe(false);
    expect(page.textContent).toContain("第二张标注描述");
    click(page, "切换到日间主题");
    await nextTick();
    expect(
      page
        .querySelector("main")
        ?.classList.contains("annotation-workbench--light"),
    ).toBe(true);
    click(page, "上一样本");
    await vi.waitFor(() =>
      expect(
        page
          .querySelector('[aria-label="当前样本序号"]')
          ?.getAttribute("title"),
      ).toBe(fixture.sample.name),
    );
    await vi.waitFor(() => expect(page.textContent).toContain("原描述"));
    await vi.waitFor(() =>
      expect(
        page.querySelector("[data-image-url]")?.getAttribute("data-image-url"),
      ).toBe(fixture.sample.imageUrl),
    );
    expect(
      page
        .querySelector("[data-target-count]")
        ?.getAttribute("data-target-count"),
    ).toBe("1");
    expect(page.textContent).not.toContain("第二张标注描述");
    expect(message.error).not.toHaveBeenCalled();
  });

  it("审核入口锁定真实任务模式，允许修订像素坐标并带版本保存", async () => {
    const fixture = createLlmWorkbenchContext();
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    vi.spyOn(llmApi, "getLlmWorkbenchContext").mockResolvedValue(fixture);
    const save = vi
      .spyOn(llmApi, "saveLlmSampleResult")
      .mockResolvedValue(fixture.project);
    testRoute.name = "image-annotation-quality";
    testRoute.query = {
      projectId: "PJ-LLM",
      taskId: "review-1",
      itemId: fixture.sample.id,
    };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(routerReplace).not.toHaveBeenCalled();
    expect(
      page.querySelector("[data-readonly]")?.getAttribute("data-readonly"),
    ).toBe("false");
    expect(
      page.querySelector('[aria-label="当前样本序号"]')?.getAttribute("title"),
    ).toBe("真实样本");
    click(page, "移动模型目标");
    await nextTick();
    expect(page.textContent).not.toContain("本级已审");
    expect(page.querySelector('[data-action="edit"]')).toBeNull();
    const caption = page.querySelector<HTMLTextAreaElement>(
      '[data-field="caption"]',
    )!;
    caption.value = "面板直接修订描述";
    caption.dispatchEvent(new Event("input", { bubbles: true }));
    const road = page.querySelector<HTMLInputElement>('[data-tag="road"]')!;
    road.value = "普通道路";
    road.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    click(page, i18n.global.t("llmImageWorkbench.save"));
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]).toEqual([
      "PJ-LLM",
      "review-1",
      fixture.sample.id,
      expect.objectContaining({
        extra: { keep: true },
        data: expect.objectContaining({
          caption: "面板直接修订描述",
          tags: { road: "普通道路" },
          targets: [
            expect.objectContaining({
              box: [200, 50, 500, 150],
              untouched: "source",
            }),
          ],
        }),
      }),
      fixture.project.revision,
    ]);
    expect(fixture.sample.result?.raw).toMatchObject({
      data: { targets: [{ box: [100, 50, 300, 150] }] },
    });
  });

  it("样本通过与任务提交独立，缺少驳回原因时保留弹窗并不调用审核API", async () => {
    const fixture = createLlmWorkbenchContext();
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    vi.spyOn(llmApi, "getLlmWorkbenchContext").mockResolvedValue(fixture);
    vi.spyOn(llmApi, "saveLlmSampleResult").mockResolvedValue(fixture.project);
    const review = vi
      .spyOn(llmApi, "reviewLlmSample")
      .mockResolvedValue(fixture.project);
    const decide = vi
      .spyOn(llmApi, "decideLlmTask")
      .mockResolvedValue(fixture.project);
    testRoute.query = { projectId: "PJ-LLM", taskId: "review-1" };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, i18n.global.t("llmImageWorkbench.samplePass"));
    await vi.waitFor(() =>
      expect(review).toHaveBeenCalledWith(
        "PJ-LLM",
        "review-1",
        fixture.sample.id,
        "pass",
        undefined,
        fixture.project.revision,
      ),
    );
    expect(decide).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(page.textContent).not.toContain(
      i18n.global.t("llmImageWorkbench.taskReject"),
    );
    expect(page.textContent).not.toContain(
      i18n.global.t("llmImageWorkbench.taskPass"),
    );
    click(page, "提交");
    await vi.waitFor(() => expect(decide).toHaveBeenCalledOnce());
    expect(decide).toHaveBeenCalledWith(
      "PJ-LLM",
      "review-1",
      "pass",
      undefined,
      fixture.project.revision,
    );
    click(page, i18n.global.t("llmImageWorkbench.sampleReject"));
    await nextTick();
    click(document.body, "确认");
    await nextTick();
    expect(decide).toHaveBeenCalledOnce();
    expect(review).toHaveBeenCalledOnce();
    expect(
      document.querySelector('[placeholder="请输入驳回原因"]'),
    ).toBeTruthy();
  });
});
