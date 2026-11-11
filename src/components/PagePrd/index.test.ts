import { createApp, h, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import PagePrdHost from "./index.vue";
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** 使用真实Vue路由与页面输入，确认旁栏不通过导航或重建业务页实现。 */
async function mount() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/login",
        component: { render: () => h("input", { "aria-label": "账号" }) },
      },
      {
        path: "/admin/login",
        component: { render: () => h("p", "管理端登录") },
      },
      { path: "/other", component: { render: () => h("p", "其他业务页") } },
      {
        path: "/uitool/image-annotation",
        meta: { layout: "fullscreen" },
        component: {
          render: () => h("main", { style: "height:100%" }, "2D工作台"),
        },
      },
      {
        path: "/uitool/point-cloud-designer",
        meta: { layout: "fullscreen" },
        component: {
          render: () =>
            h("iframe", { title: "点云工作台", style: "height:100%" }),
        },
      },
    ],
  });
  await router.push("/login?redirect=/project-management#anchor");
  await router.isReady();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () => h(PagePrdHost, null, { default: () => h(RouterView) }),
  });
  app.use(router);
  app.use(i18n);
  app.mount(container);
  dispose = () => app.unmount();
  await nextTick();
  return { router, container };
}

describe("原地址上的PRD宿主", () => {
  it("全屏工作台恢复PRD入口，展开收起保留业务实例及参数", async () => {
    const { container, router } = await mount();
    for (const path of [
      "/uitool/image-annotation",
      "/uitool/point-cloud-designer",
    ]) {
      await router.push(path + "?taskId=T1&itemId=S1#canvas");
      await nextTick();
      const url = router.currentRoute.value.fullPath;
      const business = container.querySelector(
        "main, iframe[title='点云工作台']",
      );
      container.querySelector<HTMLButtonElement>(".pph-entry")!.click();
      await nextTick();
      expect(container.querySelector(".pph-host--open")).not.toBeNull();
      const frame = container.querySelector<HTMLIFrameElement>(".pph-frame")!;
      window.dispatchEvent(
        new MessageEvent("message", {
          origin: location.origin,
          source: frame.contentWindow,
          data: { source: "page-prd", type: "visibility", open: false },
        }),
      );
      await nextTick();
      expect(container.querySelector(".pph-entry")).not.toBeNull();
      expect(container.querySelector(".pph-host--open")).toBeNull();
      expect(container.querySelector(".pph-host--inactive")).toBeNull();
      expect(container.querySelector("main, iframe[title='点云工作台']")).toBe(
        business,
      );
      expect(router.currentRoute.value.fullPath).toBe(url);
    }
  });
  it("默认不创建文档窗口，展开收起不改变URL、页面实例及输入", async () => {
    const { container, router } = await mount();
    const input = container.querySelector("input")!;
    input.value = "保持输入";
    expect(container.querySelector("iframe")).toBeNull();
    container.querySelector<HTMLButtonElement>(".pph-entry")!.click();
    await nextTick();
    const frame = container.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toContain(
      "__page-prd/index.html?embedded=1&page=%2Flogin",
    );
    expect(router.currentRoute.value.fullPath).toBe(
      "/login?redirect=/project-management#anchor",
    );
    expect(container.querySelector("input")).toBe(input);
    expect(input.value).toBe("保持输入");
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: location.origin,
        source: frame.contentWindow,
        data: { source: "page-prd", type: "visibility", open: false },
      }),
    );
    await nextTick();
    expect(
      container.querySelector<HTMLElement>(".pph-panel")!.style.display,
    ).toBe("none");
    expect(container.querySelector("input")).toBe(input);
    expect(router.currentRoute.value.fullPath).toBe(
      "/login?redirect=/project-management#anchor",
    );
  });
  it("拒绝非当前窗口消息，跟随原路由且不给未知页面添加入口", async () => {
    const { container, router } = await mount();
    container.querySelector<HTMLButtonElement>(".pph-entry")!.click();
    await nextTick();
    const frame = container.querySelector("iframe")!;
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://untrusted.test",
        source: frame.contentWindow,
        data: { source: "page-prd", type: "visibility", open: false },
      }),
    );
    await nextTick();
    expect(
      container.querySelector<HTMLElement>(".pph-panel")!.style.display,
    ).not.toBe("none");
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: location.origin,
        source: frame.contentWindow,
        data: { source: "page-prd", type: "ready" },
      }),
    );
    await nextTick();
    const send = vi.spyOn(frame.contentWindow!, "postMessage");
    await router.push("/admin/login");
    await nextTick();
    expect(send).toHaveBeenCalledWith(
      { source: "page-prd-host", type: "context", path: "/admin/login" },
      location.origin,
    );
    expect(container.querySelector("iframe")).toBe(frame);
    await router.push("/other");
    await nextTick();
    expect(container.textContent).toContain("其他业务页");
    expect(container.querySelector(".pph-entry")).toBeNull();
  });
});
