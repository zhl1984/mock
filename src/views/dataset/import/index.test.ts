import { createApp, h, nextTick } from "vue";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDatasetCatalogMock } from "@/api/dataset-catalog";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import zhCN from "@/locales/messages/zh-CN";
import ImportPage from "./index.vue";

const cleanups: Array<() => void> = [];

/** 挂载真实表单和内存路由，验证模拟导入的用户流程。 */
async function mountImportPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/dataset/import",
        name: "dataset-import",
        component: ImportPage,
      },
      {
        path: "/dataset",
        name: "dataset",
        component: { render: () => h("div") },
      },
    ],
  });
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(RouterView) });
  app.provide(MAIN_LAYOUT_BREADCRUMB, () => undefined);
  app.use(router);
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  await router.push("/dataset/import");
  await router.isReady();
  app.mount(host);
  await nextTick();
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  return { host, router };
}

/** 等待表单校验与组件事件完成。 */
async function flushForm(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 50));
  await nextTick();
}

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe("数据集模拟导入页面", () => {
  it("数据归属禁用，空表单展示必填提示且不创建数据", async () => {
    const { host, router } = await mountImportPage();
    const owner = host.querySelector<HTMLInputElement>("input[disabled]");
    expect(owner?.value).toBe("平台自有");
    const before = getDatasetCatalogMock().length;
    const submit = [...host.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("确认导入"),
    );
    submit?.click();
    await flushForm();
    expect(host.textContent).toContain("请输入数据集名称");
    expect(host.textContent).toContain("请选择数据格式");
    expect(host.textContent).toContain("请选择文件");
    expect(router.currentRoute.value.name).toBe("dataset-import");
    expect(getDatasetCatalogMock()).toHaveLength(before);
  });

  it("选择格式与文件后创建模拟记录并返回目录", async () => {
    const { host, router } = await mountImportPage();
    const name = host.querySelector<HTMLInputElement>(
      "input.ant-input:not([disabled])",
    )!;
    name.value = "示例导入";
    name.dispatchEvent(new Event("input", { bubbles: true }));
    const selector = host.querySelector(".ant-select-selector")!;
    selector.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await flushForm();
    const option = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ].find((element) => element.textContent?.trim() === "COCO");
    expect(option).toBeDefined();
    option?.click();
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["{}"], "sample.json", { type: "application/json" });
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [file],
    });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await flushForm();
    const submit = [...host.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("确认导入"),
    );
    submit?.click();
    await flushForm();
    expect(router.currentRoute.value.name).toBe("dataset");
    expect(getDatasetCatalogMock()[0]).toMatchObject({
      name: "示例导入",
      type: "image",
      sourceFileName: "sample.json",
    });
  });
});
