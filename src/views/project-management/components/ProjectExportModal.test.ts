import { createApp, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import ProjectExportModal from "./ProjectExportModal.vue";

let cleanup = () => {};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** 挂载真实弹窗，以用户可操作的下拉框和按钮验证配置交互。 */
async function mountModal() {
  const open = ref(true);
  const confirm = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    render: () =>
      h(ProjectExportModal, {
        open: open.value,
        "onUpdate:open": (value: boolean) => (open.value = value),
        onConfirm: confirm,
      }),
  }).use(i18n);
  app.mount(host);
  cleanup = () => {
    app.unmount();
    host.remove();
  };
  await nextTick();
  return { open, confirm };
}

/** 通过可见按钮文案触发弹窗操作。 */
function clickButton(label: string) {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>("button"),
  ].find((item) => item.textContent?.replace(/\s/g, "") === label);
  expect(button).toBeDefined();
  button!.click();
}

/** 打开真实下拉并选择指定格式，避免直接修改组件内部状态。 */
async function chooseFormat(label: string) {
  document
    .querySelector(".ant-select-selector")!
    .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await vi.waitFor(() => {
    expect(document.querySelectorAll(".ant-select-item-option").length).toBe(3);
  });
  const option = [
    ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
  ].find((item) => item.textContent === label);
  expect(option).toBeDefined();
  option!.click();
  await nextTick();
}

describe("项目导出配置", () => {
  it("未选择格式时保留弹窗并提示必填，取消不确认配置", async () => {
    const { open, confirm } = await mountModal();
    clickButton("确认");
    await vi.waitFor(() => {
      expect(
        document.querySelector(".ant-form-item-explain-error")?.textContent,
      ).toBe("请选择导出格式");
    });
    expect(open.value).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    clickButton("取消");
    await nextTick();
    expect(open.value).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([
    ["COCO", "COCO"],
    ["Pascal VOC 图片数据集", "PASCAL_VOC"],
    ["YOLO 图片数据集", "YOLO"],
  ])("选择 %s 后确认返回对应格式并关闭", async (label, value) => {
    const { open, confirm } = await mountModal();
    await chooseFormat(label);
    clickButton("确认");
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith(value));
    expect(open.value).toBe(false);
  });

  it("取消后重新打开不保留上次选择，右上角关闭不确认配置", async () => {
    const { open, confirm } = await mountModal();
    await chooseFormat("YOLO 图片数据集");
    clickButton("取消");
    await nextTick();
    open.value = true;
    await nextTick();
    clickButton("确认");
    await vi.waitFor(() => {
      expect(
        document.querySelector(".ant-form-item-explain-error")?.textContent,
      ).toBe("请选择导出格式");
    });
    document.querySelector<HTMLButtonElement>(".ant-modal-close")!.click();
    await nextTick();
    expect(open.value).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });
});
