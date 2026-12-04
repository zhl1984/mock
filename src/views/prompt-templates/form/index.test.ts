import Antd from "ant-design-vue";
import { createApp, defineComponent, h, nextTick } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Page from "./index.vue";

const api = vi.hoisted(() => ({
  trial: vi.fn(),
  structure: vi.fn(),
  getTemplate: vi.fn(),
}));
vi.mock("@/api/prompt-template-trial", () => ({
  preparePromptTrialImage: async () => "data:image/png;base64,AA==",
  runPromptTemplateTrial: api.trial,
}));
vi.mock("@/api/llm-image-project/prompt-preview", () => ({
  getLlmPromptStructurePreview: api.structure,
}));
vi.mock("@/api/prompt-templates", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/api/prompt-templates")>();
  return {
    ...actual,
    getPromptTemplate: api.getTemplate,
  };
});

const FormShellStub = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h("div", [slots.default?.(), slots.actions?.()]),
});

it("locks the prompt until both sample requests settle", async () => {
  const trial = Promise.withResolvers<{ output: string }>();
  const structure = Promise.withResolvers<never>();
  api.trial.mockReturnValue(trial.promise);
  api.structure.mockReturnValue(structure.promise);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/create", name: "prompt-templates-create", component: Page },
    ],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(Page).use(router).use(i18n).use(Antd);
  app.component("DmAppFormPageShell", FormShellStub);
  await router.push("/create");
  app.mount(host);
  try {
    const prompt = host.querySelector<HTMLTextAreaElement>("textarea")!;
    prompt.value = "Describe the image";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    const upload = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(upload, "files", {
      value: [new File(["image"], "sample.png", { type: "image/png" })],
    });
    upload.dispatchEvent(new Event("change", { bubbles: true }));
    const run = host.querySelector<HTMLButtonElement>(
      "button:has(.anticon-play-circle)",
    )!;
    await vi.waitFor(() => expect(run.disabled).toBe(false));
    run.click();
    await nextTick();
    expect(prompt.disabled).toBe(true);
    trial.resolve({ output: "Sample description" });
    await vi.waitFor(() =>
      expect(
        Array.from(host.querySelectorAll("textarea")).some(
          (field) => field.value === "Sample description",
        ),
      ).toBe(true),
    );
    expect(prompt.disabled).toBe(true);
    structure.reject(new Error("Structure unavailable"));
    await vi.waitFor(() => expect(prompt.disabled).toBe(false));
  } finally {
    app.unmount();
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("displays system variable definitions, inserts placeholders, and expands the 2D schema", async () => {
  api.getTemplate.mockResolvedValue({
    id: "000012",
    name: "道路2D工作台标准标注提示词",
    prompt: "分析 {image}，尺寸 {image_width}×{image_height}\n{schema}",
    description: "标准对齐模板",
    types: ["objectDetection", "structuredTags"],
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/prompt-templates/:id/edit",
        name: "prompt-templates-edit",
        component: Page,
      },
      {
        path: "/prompt-templates/:id",
        name: "prompt-templates-detail",
        component: Page,
      },
    ],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(Page).use(router).use(i18n).use(Antd);
  app.component("DmAppFormPageShell", FormShellStub);
  await router.push("/prompt-templates/000012/edit");
  app.mount(host);
  try {
    const prompt = await vi.waitFor(() => {
      const el = host.querySelector<HTMLTextAreaElement>(
        'textarea[data-prompt-editor="true"]',
      );
      expect(el?.value).toContain("{schema}");
      return el!;
    });
    expect(host.textContent).toContain("4 个变量");
    expect(host.textContent).toContain("已在正文中引用");

    const expandButton = Array.from(host.querySelectorAll("button")).find(
      (btn) => btn.textContent?.includes("展开完整 Schema"),
    )!;
    expandButton.click();
    await nextTick();
    expect(host.textContent).toContain('"licensePlate"');

    // Clear prompt and test inserting a system variable chip
    prompt.value = "";
    prompt.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const chip = Array.from(host.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("+ {image}"),
    )!;
    chip.click();
    await nextTick();
    expect(prompt.value).toContain("{image}");

    // Switching to another template edit or detail view preserves original layout without variable definitions
    await router.push("/prompt-templates/000011/edit");
    await nextTick();
    expect(
      host.querySelector('textarea[data-prompt-editor="true"]'),
    ).toBeNull();
    expect(host.textContent).not.toContain("变量定义");

    await router.push("/prompt-templates/000012");
    await vi.waitFor(() =>
      expect(
        host.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(true),
    );
    expect(host.querySelector('input[type="file"]')).toBeNull();
  } finally {
    app.unmount();
    host.remove();
    vi.unstubAllGlobals();
  }
});
