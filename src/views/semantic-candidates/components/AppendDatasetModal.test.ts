import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
const api = vi.hoisted(() => ({ targets: vi.fn(), append: vi.fn() }));
vi.mock("@/api/semantic-search/append-targets", () => ({
  getAppendDatasetTargets: api.targets,
}));
vi.mock("@/api/semantic-search", () => ({
  appendCandidatesToDataset: api.append,
}));
import Page from "./AppendDatasetModal.vue";
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.resetAllMocks();
});

/** 通过真实弹窗、公共表格和分页验证交互，不读取模板源码。 */
function mount() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addListener() {}, removeListener() {} }),
  });
  const open = ref(true),
    complete = vi.fn(),
    cancel = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(Page, {
        open: open.value,
        sampleIds: ["a", "b"],
        onComplete: complete,
        onCancel: cancel,
      }),
  });
  app.use(Antd).use(i18n).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  return { open, complete, cancel };
}

it("shows ten rows, searches ID/name and preserves single selection across pages", async () => {
  api.targets.mockResolvedValue(
    Array.from({ length: 12 }, (_, index) => ({
      id: index + 1,
      datasetCode: `202611100000${String(index).padStart(2, "0")}`,
      name: `道路图像${index}`,
      itemCount: index,
      disabled: false,
    })),
  );
  const { complete } = mount();
  await vi.waitFor(() =>
    expect(
      document.querySelectorAll(".ant-table-tbody tr[data-row-key]"),
    ).toHaveLength(10),
  );
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const first = dialog.querySelector<HTMLInputElement>('input[type="radio"]')!;
  first.click();
  await nextTick();
  dialog
    .querySelector<HTMLButtonElement>(".ant-pagination-next button")!
    .click();
  await vi.waitFor(() =>
    expect(dialog.querySelectorAll("tr[data-row-key]")).toHaveLength(2),
  );
  const search = dialog.querySelector<HTMLInputElement>(
    'input[aria-label="搜索数据集ID或名称"]',
  )!;
  search.value = "道路图像0";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() =>
    expect(dialog.querySelectorAll("tr[data-row-key]")).toHaveLength(1),
  );
  expect(
    dialog.querySelector<HTMLInputElement>('input[type="radio"]')?.checked,
  ).toBe(true);
  search.value = "20261110000011";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => expect(dialog.textContent).toContain("道路图像11"));
  dialog.querySelector<HTMLInputElement>('input[type="radio"]')!.click();
  await nextTick();
  api.append.mockResolvedValue({
    datasetId: 12,
    added: 1,
    skipped: 1,
    removed: 2,
  });
  dialog
    .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")!
    .click();
  await vi.waitFor(() =>
    expect(complete).toHaveBeenCalledWith({
      datasetId: 12,
      added: 1,
      skipped: 1,
      removed: 2,
    }),
  );
  expect(api.append).toHaveBeenCalledWith(12, ["a", "b"]);
});

it("keeps selected target on failure, blocks duplicate submit and allows cancel without writes", async () => {
  api.targets.mockResolvedValue([
    {
      id: 1,
      datasetCode: "001",
      name: "已有图像集",
      itemCount: 0,
      disabled: false,
    },
  ]);
  const { cancel, complete } = mount();
  await vi.waitFor(() =>
    expect(document.querySelector('input[type="radio"]')).not.toBeNull(),
  );
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
  const confirm = dialog.querySelector<HTMLButtonElement>(
    ".ant-modal-footer .ant-btn-primary",
  )!;
  expect(confirm.disabled).toBe(true);
  dialog.querySelector<HTMLInputElement>('input[type="radio"]')!.click();
  await nextTick();
  let reject!: (error: Error) => void;
  api.append.mockImplementation(
    () =>
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
  );
  confirm.click();
  confirm.click();
  await nextTick();
  expect(api.append).toHaveBeenCalledTimes(1);
  reject(new Error("候选已变更"));
  await vi.waitFor(() => expect(dialog.textContent).toContain("候选已变更"));
  expect(
    dialog.querySelector<HTMLInputElement>('input[type="radio"]')?.checked,
  ).toBe(true);
  expect(complete).not.toHaveBeenCalled();
  dialog
    .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-default")!
    .click();
  expect(cancel).toHaveBeenCalled();
});
