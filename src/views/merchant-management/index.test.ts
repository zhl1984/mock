import { createApp, nextTick, type PropType } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { TABLE_PAGE_SIZE } from "@/constants/table";
import type { DmTableQuery } from "@/components/Table/types";
import MerchantManagement from "./index.vue";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  remove: vi.fn(),
  reset: vi.fn(),
  confirm: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/api/merchant", () => ({
  getMerchantListApi: mocks.list,
  deleteMerchantApi: mocks.remove,
  resetMerchantPasswordApi: mocks.reset,
}));
vi.mock("ant-design-vue", () => ({
  Modal: { confirm: mocks.confirm },
  message: {
    success: mocks.success,
    error: mocks.error,
  },
}));
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent, h, ref } = await import("vue");
  return {
    default: defineComponent({
      props: {
        dataSource: {
          type: Array as PropType<Array<{ id: number; merchantName: string }>>,
          required: true,
        },
        pagination: {
          type: Object as PropType<{ current: number; pageSize: number }>,
          required: true,
        },
        columns: {
          type: Array as PropType<Array<{ key?: string; sorter?: boolean }>>,
          required: true,
        },
      },
      emits: ["filter"],
      setup(props, { emit, slots }) {
        // 保留表格查询状态，模拟内置排序在翻页及调整页容量时一并派发。
        const sorter = ref<DmTableQuery["sorter"]>({});
        // 只替换公共表格，保留父页面操作插槽与 filter 协议。
        return () =>
          h("div", [
            h(
              "button",
              {
                onClick: () =>
                  emit("filter", {
                    filters: {},
                    sorter: sorter.value,
                    pagination: {
                      current: 2,
                      pageSize: props.pagination.pageSize,
                    },
                  }),
              },
              "下一页",
            ),
            h(
              "button",
              {
                onClick: () =>
                  emit("filter", {
                    filters: {},
                    sorter: sorter.value,
                    pagination: { current: 2, pageSize: 50 },
                  }),
              },
              "调整每页条数",
            ),
            ...(props.columns.some(
              (column) => column.key === "expireDate" && column.sorter,
            )
              ? (["ascend", "descend", undefined] as const).map((order) =>
                  h(
                    "button",
                    {
                      onClick: () => {
                        sorter.value = { field: "expireDate", order };
                        emit("filter", {
                          filters: {},
                          sorter: sorter.value,
                          pagination: { ...props.pagination },
                        });
                      },
                    },
                    order ?? "取消排序",
                  ),
                )
              : []),
            slots.titleTool?.(),
            ...props.dataSource.map((record) =>
              h("div", [
                record.merchantName,
                slots.bodyCell?.({ column: { key: "actions" }, record }),
              ]),
            ),
          ]);
      },
    }),
  };
});

const record = {
  id: 7,
  merchantName: "测试商户",
  loginName: "merchant",
  contact: "联系人",
  contactWay: "13800138000",
  expireDate: "2026-10-08",
};
const cleanups: Array<() => void> = [];

/** 等待接口结果与页面渲染，避免只检查尚未更新的虚拟节点。 */
async function settle(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}

/** 通过可见文案点击真实操作按钮，不访问页面内部方法。 */
function button(host: HTMLElement, text: string): HTMLButtonElement {
  const result = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === text.replace(/\s/g, ""),
  );
  if (!result) throw new Error(`未找到按钮：${text}`);
  return result;
}

/** 使用真实嵌套路由挂载，保证列表与二级页面的生命周期一致。 */
async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/merchant-management",
        name: "merchant-management",
        component: MerchantManagement,
        children: [
          {
            path: "create",
            name: "merchant-create",
            component: { template: "<div>商户新增页</div>" },
          },
        ],
      },
    ],
  });
  await router.push("/merchant-management");
  const host = document.createElement("div");
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(host);
  cleanups.push(() => app.unmount());
  await settle();
  return { host, router };
}

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.list.mockResolvedValue({
    pageNo: 1,
    pageSize: TABLE_PAGE_SIZE,
    total: TABLE_PAGE_SIZE + 1,
    list: [record],
  });
  mocks.remove.mockResolvedValue(undefined);
  mocks.reset.mockResolvedValue(undefined);
  mocks.confirm.mockReturnValue({ destroy: vi.fn() });
});
afterEach(() => cleanups.splice(0).forEach((dispose) => dispose()));

describe("商户列表用户交互", () => {
  it("截止日期升序、降序及取消排序映射接口参数，并重置页码", async () => {
    const { host } = await mountPage();
    expect(mocks.list).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: TABLE_PAGE_SIZE,
    });

    for (const [action, ascSort] of [
      ["ascend", true],
      ["descend", false],
      ["取消排序", undefined],
    ] as const) {
      button(host, "下一页").click();
      await settle();
      expect(mocks.list.mock.lastCall?.[0].pageNo).toBe(2);

      button(host, action).click();
      await settle();
      expect(mocks.list).toHaveBeenLastCalledWith({
        pageNo: 1,
        pageSize: TABLE_PAGE_SIZE,
        sortField: ascSort === undefined ? undefined : "expireDate",
        ascSort,
      });
    }
  });

  it("排序条件在翻页、调整页容量及往返新增页后保持", async () => {
    const { host, router } = await mountPage();
    button(host, "descend").click();
    await settle();
    button(host, "下一页").click();
    await settle();
    expect(mocks.list).toHaveBeenLastCalledWith({
      pageNo: 2,
      pageSize: TABLE_PAGE_SIZE,
      sortField: "expireDate",
      ascSort: false,
    });

    button(host, "调整每页条数").click();
    await settle();
    const expected = {
      pageNo: 1,
      pageSize: 50,
      sortField: "expireDate",
      ascSort: false,
    };
    expect(mocks.list).toHaveBeenLastCalledWith(expected);
    await router.push({ name: "merchant-create" });
    await settle();
    await router.push({ name: "merchant-management" });
    await settle();
    expect(mocks.list).toHaveBeenLastCalledWith(expected);
  });

  it("每页条数变化发送到 API 并回第一页", async () => {
    const { host } = await mountPage();
    button(host, "调整每页条数").click();
    await settle();
    expect(mocks.list).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: 50,
    });
  });

  it("删除末页最后一条后回退到最后有效页", async () => {
    const { host } = await mountPage();
    button(host, "下一页").click();
    await settle();
    button(host, i18n.global.t("merchantManagement.actions.delete")).click();
    const confirmation = mocks.confirm.mock.lastCall?.[0];
    expect(mocks.remove).not.toHaveBeenCalled();
    mocks.list.mockResolvedValueOnce({ total: TABLE_PAGE_SIZE, list: [] });
    mocks.list.mockResolvedValueOnce({
      total: TABLE_PAGE_SIZE,
      list: [record],
    });

    await confirmation.onOk();
    await settle();
    expect(mocks.remove).toHaveBeenCalledWith(7);
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageNo: 1 }),
    );
    expect(mocks.list.mock.calls.at(-2)?.[0]).toMatchObject({ pageNo: 2 });
    expect(host.textContent).toContain("测试商户");
  });

  it("删除失败保留当前页数据和确认流程，不误报成功", async () => {
    const { host } = await mountPage();
    button(host, "下一页").click();
    await settle();
    button(host, i18n.global.t("merchantManagement.actions.delete")).click();
    const confirmation = mocks.confirm.mock.lastCall?.[0];
    mocks.remove.mockRejectedValueOnce(new Error("商户有关联数据"));
    await expect(confirmation.onOk()).rejects.toThrow("商户有关联数据");
    await settle();

    expect(mocks.list).toHaveBeenCalledTimes(2);
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageNo: 2 }),
    );
    expect(host.textContent).toContain("测试商户");
    expect(mocks.error).toHaveBeenCalledWith("商户有关联数据");
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("重置密码须先确认，确认后调用接口并提示成功", async () => {
    const { host } = await mountPage();
    button(
      host,
      i18n.global.t("merchantManagement.actions.resetPassword"),
    ).click();
    const confirmation = mocks.confirm.mock.lastCall?.[0];
    expect(mocks.reset).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    await confirmation.onOk();
    expect(mocks.reset).toHaveBeenCalledWith(7);
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.list).toHaveBeenCalledTimes(1);
    expect(mocks.success).toHaveBeenCalledWith(
      i18n.global.t("merchantManagement.feedback.resetSuccess"),
    );
  });

  it("重置失败保留确认流程和列表数据，并可重试", async () => {
    const { host } = await mountPage();
    const resetButton = button(
      host,
      i18n.global.t("merchantManagement.actions.resetPassword"),
    );
    resetButton.click();
    const confirmation = mocks.confirm.mock.lastCall?.[0];
    mocks.reset.mockRejectedValueOnce(new Error("管理员账号不存在"));

    await expect(confirmation.onOk()).rejects.toThrow("管理员账号不存在");
    await settle();
    expect(mocks.error).toHaveBeenCalledWith("管理员账号不存在");
    expect(mocks.success).not.toHaveBeenCalled();
    expect(resetButton.disabled).toBe(false);
    expect(host.textContent).toContain("测试商户");
    expect(mocks.list).toHaveBeenCalledTimes(1);

    await confirmation.onOk();
    expect(mocks.reset).toHaveBeenCalledTimes(2);
    expect(mocks.success).toHaveBeenCalledWith(
      i18n.global.t("merchantManagement.feedback.resetSuccess"),
    );
  });

  it("重置请求期间禁用该行操作且不重复提交，结束后恢复", async () => {
    // 控制请求完成时机，以验证真实异步期间的按钮状态和重复确认。
    let resolveReset!: () => void;
    mocks.reset.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveReset = resolve;
      }),
    );
    const { host } = await mountPage();
    button(
      host,
      i18n.global.t("merchantManagement.actions.resetPassword"),
    ).click();
    const confirmation = mocks.confirm.mock.lastCall?.[0];
    const pending = confirmation.onOk();
    await settle();

    for (const action of ["edit", "resetPassword", "delete"]) {
      expect(
        button(host, i18n.global.t(`merchantManagement.actions.${action}`))
          .disabled,
      ).toBe(true);
    }
    await confirmation.onOk();
    expect(mocks.reset).toHaveBeenCalledTimes(1);
    expect(mocks.success).not.toHaveBeenCalled();

    resolveReset();
    await pending;
    await settle();
    for (const action of ["edit", "resetPassword", "delete"]) {
      expect(
        button(host, i18n.global.t(`merchantManagement.actions.${action}`))
          .disabled,
      ).toBe(false);
    }
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });

  it("系统商户禁用重置操作，不打开确认或调用接口", async () => {
    mocks.list.mockResolvedValueOnce({
      pageNo: 1,
      pageSize: TABLE_PAGE_SIZE,
      total: 1,
      list: [{ ...record, id: 1 }],
    });
    const { host } = await mountPage();
    const resetButton = button(
      host,
      i18n.global.t("merchantManagement.actions.resetPassword"),
    );
    expect(resetButton.disabled).toBe(true);
    resetButton.click();
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.reset).not.toHaveBeenCalled();
  });

  it("进入新增页后返回保留列表的分页参数", async () => {
    const { host, router } = await mountPage();
    button(host, "调整每页条数").click();
    await settle();
    await router.push({ name: "merchant-create" });
    await settle();
    expect(router.currentRoute.value.name).toBe("merchant-create");
    await router.push({ name: "merchant-management" });
    await settle();
    expect(mocks.list).toHaveBeenLastCalledWith({
      pageNo: 1,
      pageSize: 50,
    });
  });
});
