import Antd, { Modal } from "ant-design-vue";
import { createApp } from "vue";
import { expect, it, vi } from "vitest";
import { getMerchantListApi } from "@/api/merchant";
import DmInput from "@/components/Input.vue";
import { i18n } from "@/locales";
import MerchantList from "./index.vue";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));

it("删除商户后保留有效的第 3 页，末页删空后显示第 2 页的记录", async () => {
  const third = await getMerchantListApi({ pageNo: 3, pageSize: 10 });
  expect(third.list.length).toBeGreaterThan(1);
  const confirmation = vi.spyOn(Modal, "confirm").mockImplementation(vi.fn());
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(MerchantList)
    .use(i18n)
    .use(Antd)
    .component("DmInput", DmInput);
  const activePage = () =>
    container.querySelector(".ant-pagination-item-active")?.textContent;
  const rows = () => container.querySelectorAll(".ant-table-row");
  try {
    app.mount(container);
    const pageThree = await vi.waitFor(() => {
      const page = container.querySelector<HTMLElement>(
        ".ant-pagination-item-3",
      );
      expect(page).not.toBeNull();
      return page!;
    });
    pageThree.click();
    for (let count = third.list.length; count > 0; count -= 1) {
      await vi.waitFor(() => {
        expect(activePage()).toBe("3");
        expect(rows()).toHaveLength(count);
      });
      const remove = [...rows()[0]!.querySelectorAll("button")].find(
        (button) =>
          button.textContent?.trim() ===
          i18n.global.t("merchantManagement.actions.delete"),
      );
      expect(remove).toBeDefined();
      remove!.click();
      await confirmation.mock.lastCall?.[0].onOk?.();
    }
    await vi.waitFor(() => {
      expect(activePage()).toBe("2");
      expect(rows()).toHaveLength(10);
    });
  } finally {
    app.unmount();
    container.remove();
    confirmation.mockRestore();
    vi.unstubAllGlobals();
  }
});
