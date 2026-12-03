import Antd from "ant-design-vue";
import { createApp, nextTick } from "vue";
import { expect, it, vi } from "vitest";
import FormPageShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";
import Page from "./index.vue";
import { makeSnapshot, writeSnapshot } from "./snapshot";

const api = vi.hoisted(() => ({
  saveSettings: vi.fn(),
  saveTemplate: vi.fn(),
  load: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({
    user: { merchantId: 105, roleCode: "R0" },
    menus: [],
  }),
}));
vi.mock("@/api/semantic-search", () => ({
  loadSearchState: api.load,
  saveSettings: api.saveSettings,
}));
vi.mock("@/api/prompt-templates", () => ({
  listProjectPromptTemplates: api.list,
  resolveRerankAnnotationPrompt: () => "描述图片",
  saveRerankAnnotationSettings: api.saveTemplate,
}));

it("更换提示词模板后独立保存，重新进入仍显示新模板名称", async () => {
  const settings = {
    endpoint: "",
    model: "",
    connections: [],
    threshold: 0.55,
    historyDays: 30,
    reranker: { enabled: true, endpoint: "", model: "", threshold: 0.5 },
  };
  writeSnapshot(
    105,
    makeSnapshot(settings, { enabled: true, templateId: "000007" }, "旧模板"),
  );
  api.load.mockResolvedValue({ settings });
  api.list.mockResolvedValue([
    { id: "000007", name: "旧模板" },
    { id: "000008", name: "新模板" },
  ]);
  api.saveTemplate.mockResolvedValue(undefined);
  api.saveSettings.mockRejectedValue(new Error("检索参数保存失败"));
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
  const host = document.createElement("div");
  document.body.append(host);
  /** Open the real configuration form with its ordinary Ant controls. */
  function mount() {
    const app = createApp(Page).use(i18n).use(Antd);
    app.component("DmAppFormPageShell", FormPageShell);
    app.provide(MAIN_LAYOUT_BREADCRUMB, () => {});
    app.mount(host);
    return app;
  }
  let app = mount();
  try {
    const select = host
      .querySelector('[aria-label="提示词"]')
      ?.closest(".ant-select");
    expect(select?.textContent).toContain("旧模板");
    select
      ?.querySelector(".ant-select-selector")
      ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() => {
      const option = [
        ...document.querySelectorAll<HTMLElement>(
          ".ant-select-item-option-content",
        ),
      ].find((item) => item.textContent === "新模板");
      expect(option).toBeDefined();
      option!.click();
    });
    await nextTick();
    [...host.querySelectorAll("button")]
      .find((button) => button.textContent === "保存配置")!
      .click();
    await vi.waitFor(() =>
      expect(api.saveTemplate).toHaveBeenCalledWith({
        enabled: true,
        templateId: "000008",
      }),
    );
    await vi.waitFor(() =>
      expect(
        JSON.parse(
          localStorage.getItem("search-settings-display:v1:105") ?? "null",
        )?.templateName,
      ).toBe("新模板"),
    );
    app.unmount();
    app = mount();
    expect(
      host.querySelector('[aria-label="提示词"]')?.closest(".ant-select")
        ?.textContent,
    ).toContain("新模板");
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.saveSettings).not.toHaveBeenCalled();
  } finally {
    app.unmount();
    host.remove();
    vi.unstubAllGlobals();
    localStorage.removeItem("search-settings-display:v1:105");
  }
});
