import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/locales";
import { createImageAnnotationTestResults } from "@/test/image-annotation-fixtures";
import AnnotationResultPanel from "./AnnotationResultPanel.vue";

let dispose = () => {};
afterEach(() => {
  dispose();
  document.body.innerHTML = "";
});

/** 用真实对象驱动异常列表，不依赖模拟错误接口或独立存储。 */
function mountPanel(showValidation = true) {
  const results = ref(createImageAnnotationTestResults());
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(() =>
    h(AnnotationResultPanel, {
      results: results.value,
      showValidation,
    }),
  );
  app.use(i18n).use(Antd).mount(host);
  dispose = () => app.unmount();
  return { host, results };
}

async function openTab(host: HTMLElement) {
  host
    .querySelector<HTMLButtonElement>('[role="tab"][aria-label="异常校验"]')!
    .click();
  await nextTick();
}

async function search(host: HTMLElement, value: string) {
  const input = host.querySelector<HTMLInputElement>(
    '[aria-label="搜索异常信息"]',
  )!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

describe("真实对象异常校验", () => {
  it("默认名无异常，清空和修复实时更新卡片及数量，清除对象清除异常", async () => {
    const { host, results } = mountPanel();
    await openTab(host);
    expect(host.textContent).toContain("暂无异常信息");
    expect(host.querySelector(".arp-validation-count")).toBeNull();
    results.value[0]!.labelName = "";
    results.value[1]!.labelName = "   ";
    await nextTick();
    expect(host.querySelectorAll(".avl-card")).toHaveLength(2);
    expect(host.querySelector(".avl-name")?.textContent).toBe("车辆1");
    expect(host.querySelector(".avl-message")?.textContent).toBe(
      "必填属性缺失",
    );
    expect(host.querySelector(".arp-validation-count")?.textContent).toBe("2");
    await search(host, "车辆1");
    expect(host.querySelectorAll(".avl-card")).toHaveLength(1);
    expect(host.querySelector(".arp-validation-count")?.textContent).toBe("2");
    await search(host, "不存在");
    expect(host.textContent).toContain("暂无匹配的异常信息");
    await search(host, "必填属性缺失");
    expect(host.querySelectorAll(".avl-card")).toHaveLength(2);
    results.value[0]!.labelName = "已修复";
    await nextTick();
    expect(host.querySelectorAll(".avl-card")).toHaveLength(1);
    results.value = [];
    await nextTick();
    expect(host.querySelectorAll(".avl-card")).toHaveLength(0);
    expect(host.querySelector(".arp-validation-count")).toBeNull();
  });

  it("移除筛选入口，关闭和重开保留实时结果", async () => {
    const { host, results } = mountPanel();
    results.value[0]!.labelName = "";
    await openTab(host);
    expect(host.querySelector(".arp-filter-button")).toBeNull();
    expect(host.querySelectorAll(".avl-card")).toHaveLength(1);
    host
      .querySelector<HTMLButtonElement>('[aria-label="关闭异常校验面板"]')!
      .click();
    await nextTick();
    expect(host.querySelector(".arp-content")).toBeNull();
    await openTab(host);
    expect(host.querySelectorAll(".avl-card")).toHaveLength(1);
  });

  it("超过99条显示99+并保留真实可访问数量", async () => {
    const { host, results } = mountPanel();
    const source = results.value[0]!;
    results.value = Array.from({ length: 100 }, (_, index) => ({
      ...source,
      id: `object-${index}`,
      order: index + 1,
      labelName: "",
    }));
    await nextTick();
    expect(host.querySelector(".arp-validation-count")?.textContent).toBe(
      "99+",
    );
    expect(
      host.querySelector(".arp-validation-count")?.getAttribute("aria-label"),
    ).toBe("100 条异常");
  });

  it("共用面板未启用时不增加异常入口", () => {
    const { host } = mountPanel(false);
    expect(
      host.querySelector('[role="tab"][aria-label="异常校验"]'),
    ).toBeNull();
  });
});
