import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
const api = vi.hoisted(() => ({ template: vi.fn() }));
vi.mock("@/api/semantic-search/scene-prompts", () => ({
  getMultimodalPromptTemplate: api.template,
  SCENE_PROMPT_MAX_LENGTH: 3800,
}));
import Page from "./ScenePromptEditor.vue";
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.resetAllMocks();
});

it("keeps independent scene drafts, shows service defaults and restores only the selected scene", async () => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addListener() {}, removeListener() {} }),
  });
  api.template.mockResolvedValue({ prompt: "服务默认提示词", maxLength: 3800 });
  const prompts = ref<Record<string, string>>({
    "1": "道路已保存提示词",
    "2": "场景二已保存提示词",
  });
  const disabled = ref(false);
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(Page, {
        modelValue: prompts.value,
        "onUpdate:modelValue": (value: Record<string, string>) => {
          prompts.value = value;
        },
        scenes: [
          { id: 1, name: "自动驾驶" },
          { id: 2, name: "医学影像" },
        ],
        disabled: disabled.value,
      }),
  });
  app.use(Antd).use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() =>
    expect(container.querySelector("textarea")?.value).toBe("道路已保存提示词"),
  );
  const textarea = container.querySelector("textarea")!;
  textarea.value = "道路独立草稿";
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(prompts.value).toEqual({
    "1": "道路独立草稿",
    "2": "场景二已保存提示词",
  });
  container
    .querySelector<HTMLElement>(".ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")]
    .find((item) => item.textContent === "医学影像")!
    .click();
  await nextTick();
  expect(textarea.value).toBe("场景二已保存提示词");
  textarea.value = "场景二草稿";
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  expect(prompts.value["1"]).toBe("道路独立草稿");
  container
    .querySelector<HTMLButtonElement>('button[aria-label="恢复默认提示词"]')!
    .click();
  await nextTick();
  expect(textarea.value).toBe("服务默认提示词");
  expect(prompts.value).toEqual({ "1": "道路独立草稿" });
  disabled.value = true;
  await nextTick();
  expect(textarea.disabled).toBe(true);
  expect(container.querySelectorAll(".ant-select-disabled")).toHaveLength(1);
});
