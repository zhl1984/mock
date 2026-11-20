import { useMockFileStorage } from "@/test/mock-file-storage";
import { createApp, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import FormPageShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { getScenarioDesignListApi } from "@/api/scenario-design";
import { loadSearchState, saveSettings } from "@/api/semantic-search";
import ScenarioCreate from "./index.vue";

const { push, route } = vi.hoisted(() => ({
  push: vi.fn(),
  route: {
    name: "scenario-create",
    path: "/scenario-config/create",
    params: { id: "" },
  },
}));
// 只隔离页面跳转；表单校验、控件和设计 API 均执行真实代码。
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ push }),
  useRoute: () => route,
}));
vi.mock("@/views/search-settings/useSearchSettingsAccess", async () => {
  const { ref } = await import("vue");
  return {
    useSearchSettingsAccess: () => ({
      admin: ref(true),
      role: ref("R0"),
      permissions: ref(["search-settings"]),
    }),
  };
});
let dispose = () => {};

useMockFileStorage();

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  push.mockReset();
  Object.assign(route, {
    name: "scenario-create",
    path: "/scenario-config/create",
    params: { id: "" },
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((media: string) => ({
      media,
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

it("编辑场景回填既有提示词，清空后只移除当前场景的覆盖", async () => {
  const { settings } = await loadSearchState();
  await saveSettings("R0", {
    ...settings,
    multimodal: {
      enabled: true,
      endpoint: "https://example.test/api",
      model: "visual",
      scenePrompts: { "1": "原提示词", "2": "另一场景提示词" },
    },
  });
  Object.assign(route, {
    name: "scenario-edit",
    path: "/scenario-config/1/edit",
    params: { id: "1" },
  });
  const original = (await getScenarioDesignListApi()).find(
    (scene) => scene.id === 1,
  );
  const page = mountPage();
  await vi.waitFor(() =>
    expect(page.querySelector("textarea")?.value).toBe("原提示词"),
  );
  const input = page.querySelector<HTMLInputElement>("input")!;
  const prompt = page.querySelector("textarea")!;
  expect(input.value).toBe(original?.name);
  input.value = "调整后的场景";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  prompt.value = "";
  prompt.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  page.querySelector<HTMLButtonElement>("button")!.click();
  await vi.waitFor(() =>
    expect(push).toHaveBeenCalledWith({ name: "scenario-config" }),
  );
  expect(
    (await getScenarioDesignListApi()).find((scene) => scene.id === 1),
  ).toEqual({ ...original, name: "调整后的场景" });
  expect((await loadSearchState()).settings.multimodal?.scenePrompts).toEqual({
    "2": "另一场景提示词",
  });
});

afterEach(() => {
  dispose();
  message.destroy();
});

/** 挂载真实二级页面壳和控件，以用户输入验证创建行为。 */
function mountPage(): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(ScenarioCreate);
  app.use(Antd).use(i18n);
  app.component("DmAppFormPageShell", FormPageShell);
  app.provide(MAIN_LAYOUT_BREADCRUMB, () => {});
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

describe("新增场景", () => {
  it("空名称显示字段错误且不会创建场景", async () => {
    const before = await getScenarioDesignListApi();
    const page = mountPage();
    page.querySelector<HTMLButtonElement>("button")!.click();
    await vi.waitFor(() =>
      expect(page.textContent).toContain("请输入场景名称"),
    );
    expect(await getScenarioDesignListApi()).toEqual(before);
  });

  it("只填写名称即可创建场景，不再要求旧配置", async () => {
    const page = mountPage();
    const input = page.querySelector<HTMLInputElement>("input")!;
    input.value = "表单验收场景";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    page.querySelector<HTMLButtonElement>("button")!.click();
    await vi.waitFor(async () => {
      expect((await getScenarioDesignListApi())[0]).toMatchObject({
        name: "表单验收场景",
        description: "",
        dataAssetCount: 0,
        projectCount: 0,
        generationTaskCount: 0,
        generationModelCount: 0,
      });
    });
  });

  it("取消已填写的草稿不会保存", async () => {
    const before = await getScenarioDesignListApi();
    const page = mountPage();
    const input = page.querySelector<HTMLInputElement>("input")!;
    input.value = "未提交草稿";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    page.querySelectorAll<HTMLButtonElement>("button")[1]!.click();
    expect(await getScenarioDesignListApi()).toEqual(before);
  });
});
