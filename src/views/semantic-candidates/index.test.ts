import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createApp, h, nextTick } from "vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import Antd, { Modal, message } from "ant-design-vue";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbCallback,
} from "@/constants/inject";
import { initialSearchState } from "@/api/semantic-search/seed";
import { TABLE_PAGE_SIZE } from "@/constants/table";
import { useUserStore } from "@/stores/user";
import Page from "./index.vue";
let dispose = () => {};
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  dispose();
  vi.restoreAllMocks();
});
describe("候选库二级页面", () => {
  it("面包屑以场景检索开始，分页沿用平台默认页大小和总数文案", async () => {
    const state = structuredClone(initialSearchState);
    state.candidates = Array.from({ length: 24 }, (_, i) => ({
      sampleId: `img-${String(i + 1).padStart(3, "0")}`,
      addedAt: new Date().toISOString(),
      contexts: [],
      generatedIds: [],
    }));
    await writeTestMockRecord("semantic-search-design-v1", state);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/semantic-candidates", component: Page },
        {
          path: "/semantic-candidates/create",
          component: { render: () => h("div", "生成数据集") },
        },
      ],
    });
    await router.push("/semantic-candidates");
    let breadcrumb: MainLayoutBreadcrumbCallback | undefined;
    const app = createApp({ render: () => h(RouterView) });
    app.provide(MAIN_LAYOUT_BREADCRUMB, (callback) => {
      breadcrumb = callback;
    });
    const pinia = createPinia();
    app.use(pinia).use(router).use(Antd).use(i18n);
    useUserStore(pinia).setLocalDesignAdmin();
    const container = document.createElement("div");
    document.body.append(container);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card")).toHaveLength(
        TABLE_PAGE_SIZE,
      ),
    );
    const actual = breadcrumb!(
      [{ path: "/semantic-candidates", title: "候选库" }],
      router.currentRoute.value,
    );
    expect(actual.map((item) => item.title)).toEqual(["场景检索", "候选库"]);
    expect(container.textContent).not.toContain("当前商户共享");
    expect(container.textContent).not.toContain("交互演示：");
    expect(container.querySelector(".sig-in")).toBeNull();
    expect(container.querySelector(".sig-caption")?.textContent).toContain(
      "未生成",
    );
    expect(
      container.querySelector(".ant-pagination-total-text")?.textContent,
    ).toMatch(/24/);
    expect(
      container.querySelector(".ant-pagination-options-size-changer"),
    ).not.toBeNull();
    container
      .querySelector<HTMLElement>(".ant-pagination-next button")!
      .click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card")).toHaveLength(4),
    );
    const heading = container.querySelector(".scp-heading")!;
    expect(heading.querySelector("h1")?.textContent?.trim()).toBe("候选库");
    /** 实际点击图标验证原跨页选择、导出及生成入口保持可用。 */
    function action(label: string): HTMLButtonElement {
      const button = heading.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`,
      );
      expect(button, label).not.toBeNull();
      expect(button!.querySelector("svg"), label).not.toBeNull();
      expect(button!.textContent?.trim(), label).toBe("");
      return button!;
    }
    const selectPage = action("选择当前页");
    const selectAll = action("全选");
    const clear = action("取消选择");
    const exportList = action("导出清单");
    const generate = action("生成数据集");
    expect(clear.disabled).toBe(true);
    expect(generate.disabled).toBe(true);
    expect(exportList.disabled).toBe(false);
    selectPage.click();
    await nextTick();
    expect(selectPage.getAttribute("aria-pressed")).toBe("true");
    expect(heading.textContent).toContain("已选 4 张");
    container
      .querySelector<HTMLElement>(".ant-pagination-prev button")!
      .click();
    await nextTick();
    selectPage.click();
    await nextTick();
    expect(heading.textContent).toContain("已选 24 张");
    selectPage.click();
    await nextTick();
    expect(heading.textContent).toContain("已选 4 张");
    selectAll.click();
    await nextTick();
    expect(heading.textContent).toContain("已选 24 张");
    action("取消选择").click();
    await nextTick();
    expect(heading.textContent).toContain("已选 0 张");
    exportList.click();
    await nextTick();
    expect(document.body.textContent).toContain("导出候选清单");
    document.body.querySelector<HTMLButtonElement>(".ant-modal-close")!.click();
    await nextTick();
    action("选择当前页").click();
    await nextTick();
    expect(action("清空候选库").disabled).toBe(false);
    const confirm = vi.spyOn(Modal, "confirm");
    const success = vi.spyOn(message, "success");
    const error = vi.spyOn(message, "error");
    const keyword =
      container.querySelector<HTMLInputElement>(".scp-actions input")!;
    keyword.value = "img-001";
    keyword.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(container.querySelectorAll(".sig-card")).toHaveLength(1);
    action("清空候选库").click();
    await nextTick();
    expect(useSemanticSearchStore(pinia).candidates).toHaveLength(24);
    expect(heading.textContent).toContain("已选 20 张");
    Modal.destroyAll();
    const workingFetch = fetch;
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("save failed")));
    action("清空候选库").click();
    const failedConfirmation = confirm.mock.calls.at(-1)![0];
    await expect(failedConfirmation.onOk!()).rejects.toThrow();
    expect(error).toHaveBeenCalled();
    expect(useSemanticSearchStore(pinia).candidates).toHaveLength(24);
    expect(heading.textContent).toContain("已选 20 张");
    Modal.destroyAll();
    // 恢复文件传输后验证确认清空确实落盘，保留原图及数据集。
    vi.stubGlobal("fetch", workingFetch);
    action("清空候选库").click();
    await confirm.mock.calls.at(-1)![0].onOk!();
    await nextTick();
    expect(useSemanticSearchStore(pinia).candidates).toHaveLength(0);
    expect(heading.textContent).toContain("已选 0 张");
    expect(action("清空候选库").disabled).toBe(true);
    expect(success).toHaveBeenCalledWith("候选库已清空");
    const saved = await readTestMockRecord("semantic-search-design-v1");
    expect(saved).toMatchObject({ candidates: [], datasets: state.datasets });
    // 恢复样本以继续验证既有生成入口。
    await writeTestMockRecord("semantic-search-design-v1", state);
    await useSemanticSearchStore(pinia).refresh();
    keyword.value = "";
    keyword.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    action("选择当前页").click();
    await nextTick();
    Modal.destroyAll();

    action("生成数据集").click();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe(
        "/semantic-candidates/create",
      ),
    );
    expect(
      String(router.currentRoute.value.query.samples).split(","),
    ).toHaveLength(TABLE_PAGE_SIZE);
  });
});
