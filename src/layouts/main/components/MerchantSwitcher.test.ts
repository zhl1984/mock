import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  current: vi.fn(),
  switch: vi.fn(),
}));
vi.mock("@/api/merchant-switch", () => ({
  getSwitchableMerchants: mocks.list,
  getDisplayMerchant: mocks.current,
  switchDisplayMerchant: mocks.switch,
}));
import MerchantSwitcher from "./MerchantSwitcher.vue";
let dispose = () => {};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.current.mockResolvedValue({ id: 1, name: "测试商户" });
  mocks.list.mockResolvedValue([
    { id: 1, name: "测试商户", contact: "张三", contactWay: "13800138000" },
    { id: 2, name: "其他商户A", contact: "李四", contactWay: "13342222222" },
  ]);
  mocks.switch.mockImplementation(
    async (item: { id: number; name: string }) => ({
      id: item.id,
      name: item.name,
    }),
  );
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());
/** 通过真实按钮打开商户弹窗，以用户行为验证搜索与选择。 */
async function mountSwitcher() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(MerchantSwitcher);
  app.use(Antd).use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  container.querySelector<HTMLButtonElement>("button")!.click();
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain("其他商户A"),
  );
  return container;
}
it("默认显示商户并可按联系方式搜索，切换后更新顶栏", async () => {
  const container = await mountSwitcher();
  const input = document.body.querySelector<HTMLInputElement>(
    'input[placeholder="请输入商户关键词"]',
  )!;
  input.value = "1334";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  const buttons = [
    ...document.body.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="切换商户 其他商户A"]',
    ),
  ];
  expect(buttons).toHaveLength(1);
  buttons[0]!.click();
  await vi.waitFor(() =>
    expect(container.querySelector("button")?.textContent).toContain(
      "其他商户A",
    ),
  );
  expect(mocks.switch).toHaveBeenCalledTimes(1);
});
it("当前商户禁用，切换失败保留当前身份", async () => {
  const container = await mountSwitcher();
  expect(
    [...document.body.querySelectorAll<HTMLButtonElement>("button")]
      .filter((b) => b.textContent?.trim() === "当前商户")
      .every((b) => b.disabled),
  ).toBe(true);
  mocks.switch.mockRejectedValue(new Error("保存失败"));
  document.body
    .querySelector<HTMLButtonElement>(
      'button[aria-label="切换商户 其他商户A"]',
    )!
    .click();
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain("保存失败"),
  );
  expect(container.querySelector("button")?.textContent).toContain("测试商户");
});
