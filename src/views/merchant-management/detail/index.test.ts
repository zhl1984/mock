import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import MerchantDetail from "./index.vue";

const mocks = vi.hoisted(() => ({
  detail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/api/merchant", () => ({
  getMerchantDetailApi: mocks.detail,
  createMerchantApi: mocks.create,
  updateMerchantApi: mocks.update,
}));
vi.mock("ant-design-vue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ant-design-vue")>()),
  message: { success: mocks.success, error: mocks.error },
}));

const merchant = {
  id: 7,
  merchantName: "测试商户",
  loginName: "merchant",
  contact: "联系人",
  contactWay: "13800138000",
  expireDate: "2026-10-08",
};
const cleanups: Array<() => void> = [];

/** 等待接口回显和 Ant Design 字段注册完成。 */
async function settle(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 按按钮的可见中文查找，兼容 Ant Design 中文字符自动间距。 */
function findButton(
  host: HTMLElement,
  text: string,
): HTMLButtonElement | undefined {
  return [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === text.replace(/\s/g, ""),
  );
}

/** 点击真实 DOM 按钮，缺失时让测试立即给出可读错误。 */
function click(host: HTMLElement, text: string): void {
  const button = findButton(host, text);
  if (!button) throw new Error(`未找到按钮：${text}`);
  button.click();
}

/** 通过可见标签关联输入控件，不依赖 Ant Design 自动生成的表单 ID。 */
function inputFor(host: HTMLElement, name: string): HTMLInputElement {
  const label = [...host.querySelectorAll<HTMLLabelElement>("label")].find(
    (item) =>
      item.textContent === i18n.global.t(`merchantManagement.fields.${name}`),
  );
  const input = label
    ?.closest(".ant-form-item")
    ?.querySelector<HTMLInputElement>("input");
  if (!input) throw new Error(`未找到表单字段：${name}`);
  return input;
}

/** 使用原生输入事件保留真实 v-model 与校验链路。 */
async function fill(
  host: HTMLElement,
  name: string,
  value: string,
): Promise<void> {
  const input = inputFor(host, name);
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

/** 挂载真实 Form、Input 与页面路由，只替换业务请求和提示。 */
async function mountPage(mode: "create" | "edit" | "view" = "create") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/merchant-management",
        name: "merchant-management",
        component: { template: "<div>商户列表</div>" },
      },
      {
        path: "/merchant-management/create",
        name: "merchant-create",
        component: MerchantDetail,
      },
      {
        path: "/merchant-management/:id/edit",
        name: "merchant-edit",
        component: MerchantDetail,
      },
      {
        path: "/merchant-management/:id",
        name: "merchant-view",
        component: MerchantDetail,
      },
    ],
  });
  await router.push({
    name: `merchant-${mode}`,
    params: mode === "create" ? {} : { id: 7 },
  });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.component("DmAppFormHeader", {
    template: "<div><slot name='title' /><slot name='subtitle' /></div>",
  });
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await settle();
  return { host, router };
}

/** 提供有效的新增业务字段，授权日期使用页面自己的初始值。 */
async function fillCreate(host: HTMLElement): Promise<void> {
  await fill(host, "merchantName", merchant.merchantName);
  await fill(host, "loginName", merchant.loginName);
  await fill(host, "contact", merchant.contact);
  await fill(host, "contactWay", merchant.contactWay);
}

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.detail.mockResolvedValue({ ...merchant, loginPassword: "******" });
  mocks.create.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue(undefined);
  // 仅固定自然日，真实校验定时器和 Vue 更新仍正常运行。
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 8, 23, 12));
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("商户新增和详情页面", () => {
  it("新增默认日期为 15 天后，表单无密码输入并提交固定初始密码", async () => {
    const { host, router } = await mountPage();
    expect(inputFor(host, "expireDate").value).toBe("2026-10-08");
    expect(host.querySelector('input[type="password"]')).toBeNull();
    expect(mocks.detail).not.toHaveBeenCalled();
    await fillCreate(host);
    click(host, "保存");
    await vi.waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith({
      merchantName: merchant.merchantName,
      loginName: merchant.loginName,
      contact: merchant.contact,
      contactWay: merchant.contactWay,
      expireDate: merchant.expireDate,
      loginPassword: "admin123456",
    });
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("merchant-management"),
    );
  });

  it("查看模式全部字段不可编辑且没有保存入口", async () => {
    const { host } = await mountPage("view");
    expect(mocks.detail).toHaveBeenCalledWith(7);
    expect(findButton(host, "保存")).toBeUndefined();
    const inputs = [...host.querySelectorAll<HTMLInputElement>("input")];
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.every((input) => input.disabled)).toBe(true);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("详情失败禁止提交，重试成功后可继续编辑", async () => {
    mocks.detail.mockRejectedValueOnce(new Error("详情读取失败"));
    const { host } = await mountPage("edit");
    expect(host.textContent).toContain("详情读取失败");
    expect(findButton(host, "保存")?.disabled).toBe(true);
    click(host, "保存");
    expect(mocks.update).not.toHaveBeenCalled();
    click(host, i18n.global.t("merchantManagement.actions.retry"));
    await settle();
    expect(mocks.detail).toHaveBeenCalledTimes(2);
    expect(findButton(host, "保存")?.disabled).toBe(false);
    expect(inputFor(host, "merchantName").value).toBe(merchant.merchantName);
  });

  it("编辑保存不回传详情中的密码掩码", async () => {
    const { host } = await mountPage("edit");
    await fill(host, "merchantName", "更新商户");
    click(host, "保存");
    await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
    expect(mocks.update).toHaveBeenCalledWith(7, {
      merchantName: "更新商户",
      loginName: merchant.loginName,
      contact: merchant.contact,
      contactWay: merchant.contactWay,
      expireDate: merchant.expireDate,
    });
  });

  it("连续保存只发一次请求，提交期间取消不能离开页面", async () => {
    let resolveSave: () => void = () => undefined;
    mocks.create.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { host, router } = await mountPage();
    await fillCreate(host);
    click(host, "保存");
    click(host, "保存");
    await vi.waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    click(host, "取消");
    expect(router.currentRoute.value.name).toBe("merchant-create");
    resolveSave();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("merchant-management"),
    );
  });

  it("无效手机号由真实表单拦截，不发送创建请求", async () => {
    const { host } = await mountPage();
    await fillCreate(host);
    await fill(host, "contactWay", "12345678901");
    click(host, "保存");
    await nextTick();
    await Promise.resolve();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("保存业务失败保留输入并允许重试", async () => {
    mocks.update.mockRejectedValueOnce(new Error("商户名称已存在"));
    const { host, router } = await mountPage("edit");
    await fill(host, "merchantName", "待修正名称");
    click(host, "保存");
    await vi.waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("商户名称已存在"),
    );
    expect(router.currentRoute.value.name).toBe("merchant-edit");
    expect(inputFor(host, "merchantName").value).toBe("待修正名称");
    await fill(host, "merchantName", "修正后的名称");
    click(host, "保存");
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("merchant-management"),
    );
    expect(mocks.update).toHaveBeenCalledTimes(2);
  });
});
