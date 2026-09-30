import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { QualityPlan } from "@/api/quality-plan";
import QualityPlanForm from "./QualityPlanForm.vue";

// 表单只消费字典与类型，隔离 HTTP 初始化而不替换真实输入和校验组件。
vi.mock("@/api/http", () => ({ default: {} }));

const cleanups: Array<() => void> = [];
const scrollIntoView = vi.fn();

/** 构造独立详情，验证编辑副本和已有层级 ID 不被承载方式迁移破坏。 */
function detail(id = 1): QualityPlan {
  return {
    id,
    name: `方案${id}`,
    description: "现有说明",
    levels: [
      {
        id: 11,
        draftKey: "level-11",
        name: "初检",
        levelOrder: 1,
        scope: "full",
        sampleRate: 100,
        executionMode: "single",
        assignmentMode: "automatic",
      },
    ],
  };
}

/** 挂载真实表单，以可变 props 模拟路由页面复用和详情加载。 */
async function mountForm(mode: "create" | "view" | "edit" = "create") {
  const props = reactive({
    mode,
    plan: mode === "create" ? null : detail(),
    detailLoading: false,
    submitting: false,
  });
  const submitted = vi.fn();
  const cancelled = vi.fn();
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp({
    render: () =>
      h(QualityPlanForm, {
        ...props,
        onSubmit: submitted,
        onCancel: cancelled,
      }),
  });
  app.use(i18n);
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  return { host, props, submitted, cancelled };
}

/** 按用户可见文案寻找按钮，测试不依赖内部方法和源码字符串。 */
function button(host: HTMLElement, label: string): HTMLButtonElement {
  const target = [...host.querySelectorAll("button")].find(
    (element) => element.textContent?.replace(/\s/g, "") === label,
  );
  if (!target) throw new Error(`未找到按钮：${label}`);
  return target;
}

/** 输入事件走真实 v-model，使提交与校验覆盖实际用户输入路径。 */
async function inputValue(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
});

afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

describe("质量方案二级页表单", () => {
  it("新建保留默认初检与全量100，增加层级使用连续默认名称", async () => {
    const { host } = await mountForm();
    const inputs = host.querySelectorAll<HTMLInputElement>("input");
    expect(inputs[0].value).toBe("");
    expect(
      host.querySelector<HTMLInputElement>('input[value="初检"]'),
    ).not.toBeNull();
    const ratio = host.querySelector<HTMLInputElement>(
      ".ant-input-number-input",
    )!;
    expect(ratio.value).toBe("100");
    expect(ratio.disabled).toBe(true);
    button(host, "增加一级").click();
    await nextTick();
    expect(
      host.querySelector<HTMLInputElement>('input[value="第2级"]'),
    ).not.toBeNull();
  });

  it("查看立即回填且全部只读，只提供关闭操作", async () => {
    const { host, submitted, cancelled } = await mountForm("view");
    expect(host.querySelector<HTMLInputElement>("input")?.value).toBe("方案1");
    expect(
      [...host.querySelectorAll<HTMLInputElement>("input")].every(
        (input) => input.disabled,
      ),
    ).toBe(true);
    expect(host.textContent).not.toContain("增加一级");
    expect(host.querySelector('[aria-label="删除本级"]')).toBeNull();
    button(host, "关闭").click();
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(submitted).not.toHaveBeenCalled();
  });

  it("编辑使用独立草稿，切换方案和模式重新回填并清空旧校验", async () => {
    const { host, props } = await mountForm("edit");
    await inputValue(
      host.querySelector<HTMLInputElement>("input")!,
      "本地修改",
    );
    expect(props.plan?.name).toBe("方案1");
    props.plan = detail(2);
    await nextTick();
    expect(host.querySelector<HTMLInputElement>("input")?.value).toBe("方案2");
    props.mode = "create";
    props.plan = null;
    await nextTick();
    expect(host.querySelector<HTMLInputElement>("input")?.value).toBe("");
  });

  it("真实必填校验失败会定位错误字段，修正后连续确认只提交一次", async () => {
    const { host, submitted } = await mountForm();
    button(host, "新建方案").click();
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(submitted).not.toHaveBeenCalled();
    expect(host.textContent).toContain(
      i18n.global.t("qualityPlan.validation.name"),
    );
    await inputValue(
      host.querySelector<HTMLInputElement>("input")!,
      "新增方案",
    );
    const submit = button(host, "新建方案");
    submit.click();
    submit.click();
    await vi.waitFor(() => expect(submitted).toHaveBeenCalledTimes(1));
    expect(submitted.mock.calls[0][0]).toMatchObject({
      name: "新增方案",
      levels: [{ name: "初检", scope: "full", sampleRate: 100 }],
    });
  });

  it("详情加载和保存期间不能提交，保存期间取消也无效", async () => {
    const { host, props, submitted, cancelled } = await mountForm("edit");
    props.detailLoading = true;
    await nextTick();
    expect(button(host, "保存").disabled).toBe(true);
    button(host, "保存").click();
    props.detailLoading = false;
    props.submitting = true;
    await nextTick();
    button(host, "取消").click();
    button(host, "保存").click();
    expect(submitted).not.toHaveBeenCalled();
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("异步校验期间切换方案不会提交旧草稿", async () => {
    const { host, props, submitted } = await mountForm("edit");
    button(host, "保存").click();
    props.plan = detail(2);
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(host.querySelector<HTMLInputElement>("input")?.value).toBe("方案2");
    expect(submitted).not.toHaveBeenCalled();
  });
});
