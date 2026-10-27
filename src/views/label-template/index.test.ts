import { message, Modal } from "ant-design-vue";
import {
  copyLabelTemplateApi,
  deleteLabelTemplateApi,
} from "@/api/label-template";
import { createApp, nextTick } from "vue";
import type { PropType } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  LabelTemplateRecord,
  LabelTemplateTypeGroup,
} from "@/api/label-template";
import type { DmTableColumn } from "@/components/Table/types";
import DmInput from "@/components/Input.vue";
import { i18n } from "@/locales";
import LabelTemplatePage from "./index.vue";

const { getTypes, getList, mountedOptions } = vi.hoisted(() => ({
  getTypes: vi.fn(),
  getList: vi.fn(),
  mountedOptions: vi.fn(),
}));
vi.mock("@/api/label-template", () => ({
  getLabelTemplateTypesApi: getTypes,
  getLabelTemplateListApi: getList,
  copyLabelTemplateApi: vi.fn(),
  deleteLabelTemplateApi: vi.fn(),
}));
vi.mock("@/components/Table/index.vue", async () => {
  const { defineComponent, h, onMounted } = await import("vue");
  return {
    default: defineComponent({
      props: {
        dataSource: {
          type: Array as PropType<LabelTemplateRecord[]>,
          default: () => [],
        },
        columns: {
          type: Array as PropType<DmTableColumn<LabelTemplateRecord>[]>,
          required: true,
        },
      },
      setup(props, { slots }) {
        // 模拟字段管理器只读取首次列配置，快照不跟随后续 reactive 更新。
        onMounted(() => {
          const category = props.columns.find(
            (column) => column.key === "categoryId",
          );
          mountedOptions(
            category?.filters?.map((option) => ({ ...option })) ?? [],
          );
        });
        return () =>
          h("div", { role: "table" }, [
            slots.titleTool?.(),
            ...props.dataSource.map((record) =>
              h("div", { "data-row": record.id }, [
                props.columns
                  .find((column) => column.key === "categoryId")
                  ?.customRender?.({ record } as Parameters<
                    NonNullable<
                      DmTableColumn<LabelTemplateRecord>["customRender"]
                    >
                  >[0]),
                slots.bodyCell?.({ column: { key: "actions" }, record }),
              ]),
            ),
          ]);
      },
    }),
  };
});

const cleanups: Array<() => void> = [];
const groups: LabelTemplateTypeGroup[] = [
  { id: "image", name: "图像", types: [] },
  { id: "text", name: "文本", types: [] },
];

/** 真实列表加载和路由编排，表格仅记录其首次收到的业务列配置。 */
async function mountPage(path = "/label-template") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/label-template",
        name: "label-template",
        component: LabelTemplatePage,
        children: [
          {
            path: "create",
            name: "label-template-create",
            component: { template: "<div>新增二级页</div>" },
          },
          {
            path: ":id/edit",
            name: "label-template-edit",
            component: { template: "<div>编辑二级页</div>" },
          },
        ],
      },
    ],
  });
  await router.push(path);
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.component("DmInput", DmInput);
  app.mount(host);
  cleanups.push(() => app.unmount());
  await nextTick();
  return { host, router };
}

beforeEach(() => {
  vi.clearAllMocks();
  getTypes.mockResolvedValue(groups);
  getList.mockResolvedValue({ list: [], total: 0 });
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanups.splice(0).forEach((cleanup) => cleanup());
  document.body.innerHTML = "";
});

describe("标签模板列表类型筛选初始化", () => {
  it("新增按钮进入二级页，隐藏并保留父列表，返回时刷新", async () => {
    const { host, router } = await mountPage();
    await vi.waitFor(() => expect(host.textContent).toContain("新增模板"));
    const createButton = [...host.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("新增模板"),
    );
    createButton?.click();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("label-template-create"),
    );
    expect(host.textContent).toContain("新增二级页");
    expect(host.querySelector<HTMLElement>("section")?.style.display).toBe(
      "none",
    );
    getList.mockClear();
    await router.push({ name: "label-template" });
    await vi.waitFor(() => expect(getList).toHaveBeenCalledOnce());
    expect(host.querySelector<HTMLElement>("section")?.style.display).not.toBe(
      "none",
    );
  });

  it("直达新增页不会加载隐藏列表，返回后才查询列表", async () => {
    const { router } = await mountPage("/label-template/create");
    await nextTick();
    expect(getList).not.toHaveBeenCalled();
    await router.push({ name: "label-template" });
    await vi.waitFor(() => expect(getList).toHaveBeenCalledOnce());
  });

  it("类型加载期间不挂载表格，首次列配置直接包含接口候选", async () => {
    getList.mockResolvedValue({
      list: [{ ...templateRow(true), categoryId: "", categoryName: "2D图像" }],
      total: 1,
    });
    let resolveTypes!: (value: LabelTemplateTypeGroup[]) => void;
    getTypes.mockReturnValue(
      new Promise((resolve) => {
        resolveTypes = resolve;
      }),
    );
    const { host } = await mountPage();
    expect(mountedOptions).not.toHaveBeenCalled();
    expect(host.querySelector('[role="table"]')).toBeNull();
    resolveTypes([
      { ...groups[0]!, types: [{ id: "1", name: "2D图像", description: "" }] },
      groups[1]!,
    ]);
    await vi.waitFor(() =>
      expect(mountedOptions).toHaveBeenCalledExactlyOnceWith([
        { text: "图像", value: "image" },
        { text: "文本", value: "text" },
      ]),
    );
    expect(host.querySelector('[role="table"]')).not.toBeNull();
    expect(host.querySelector('[data-row="1"]')?.textContent).toContain("图像");
    expect(host.querySelector('[data-row="1"]')?.textContent).not.toContain(
      "2D图像",
    );
  });

  it("类型失败可重试，重新挂载的表格首次配置包含恢复后的候选", async () => {
    const errorToast = vi.spyOn(message, "error");
    getList.mockResolvedValue({ list: [templateRow(true)], total: 1 });
    getTypes.mockRejectedValueOnce(new Error("类型接口异常"));
    const { host } = await mountPage();
    await vi.waitFor(() =>
      expect(errorToast).toHaveBeenCalledWith("类型接口异常"),
    );
    expect(host.textContent).not.toContain("类型接口异常");
    expect(host.querySelector('[data-row="1"]')).not.toBeNull();
    expect(errorToast).toHaveBeenCalledTimes(1);
    expect(mountedOptions).toHaveBeenCalledExactlyOnceWith([]);
    let resolveRetry!: (value: LabelTemplateTypeGroup[]) => void;
    getTypes.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      }),
    );
    const retry = [...host.querySelectorAll("button")].find(
      (button) => button.textContent?.replace(/\s/g, "") === "重试",
    );
    expect(retry).toBeDefined();
    retry?.click();
    await nextTick();
    expect(host.querySelector('[role="table"]')).toBeNull();
    expect(getTypes).toHaveBeenCalledTimes(2);
    resolveRetry(groups);
    await vi.waitFor(() => expect(mountedOptions).toHaveBeenCalledTimes(2));
    expect(mountedOptions).toHaveBeenLastCalledWith([
      { text: "图像", value: "image" },
      { text: "文本", value: "text" },
    ]);
    expect(host.textContent).not.toContain("类型接口异常");
  });
});

/** 列表夹具只声明服务端真实业务字段，状态用于授权按钮回归。 */
function templateRow(modifiable?: boolean): LabelTemplateRecord {
  return {
    id: "1",
    name: "模板",
    typeId: "1",
    typeName: "图像",
    categoryId: "image",
    categoryName: "图像",
    modelMatched: false,
    creatorName: "用户",
    description: "",
    modifiable,
  };
}

/** 按可见操作名查找实际按钮，避免依赖组件 CSS 实现。 */
function action(host: HTMLElement, name: string): HTMLButtonElement {
  const button = [
    ...host.querySelectorAll<HTMLButtonElement>("[data-row] button"),
  ].find((item) => item.textContent?.replace(/\s/g, "") === name);
  if (!button) throw new Error(`缺少操作 ${name}`);
  return button;
}

describe("模板列表可修改状态", () => {
  it("true 允许确认删除并刷新列表", async () => {
    getList.mockResolvedValue({ list: [templateRow(true)], total: 1 });
    vi.mocked(deleteLabelTemplateApi).mockResolvedValue(undefined);
    const confirm = vi.spyOn(Modal, "confirm");
    const { host } = await mountPage();
    await vi.waitFor(() =>
      expect(host.querySelector("[data-row]")).not.toBeNull(),
    );
    action(host, "删除").click();
    expect(confirm).toHaveBeenCalledOnce();
    const requestCount = getList.mock.calls.length;
    await confirm.mock.calls[0]?.[0].onOk?.();
    expect(deleteLabelTemplateApi).toHaveBeenCalledWith("1");
    expect(getList.mock.calls.length).toBeGreaterThan(requestCount);
    Modal.destroyAll();
  });

  it.each([false, undefined])(
    "状态 %s 禁止编辑删除但允许复制进入新副本",
    async (modifiable) => {
      getList.mockResolvedValue({ list: [templateRow(modifiable)], total: 1 });
      vi.mocked(copyLabelTemplateApi).mockResolvedValue({
        id: "2",
      });
      const confirm = vi.spyOn(Modal, "confirm");
      const { host, router } = await mountPage();
      await vi.waitFor(() =>
        expect(host.querySelector("[data-row]")).not.toBeNull(),
      );
      expect(action(host, "编辑").disabled).toBe(true);
      expect(action(host, "删除").disabled).toBe(true);
      expect(action(host, "编辑").getAttribute("title")).toBeNull();
      expect(action(host, "删除").getAttribute("title")).toBeNull();
      const errorMessage = vi.spyOn(message, "error");
      action(host, "编辑").click();
      action(host, "删除").click();
      expect(router.currentRoute.value.name).toBe("label-template");
      expect(confirm).not.toHaveBeenCalled();
      expect(deleteLabelTemplateApi).not.toHaveBeenCalled();
      expect(errorMessage).not.toHaveBeenCalled();
      expect(action(host, "复制").disabled).toBe(false);
      action(host, "复制").click();
      await vi.waitFor(() =>
        expect(router.currentRoute.value.params.id).toBe("2"),
      );
    },
  );

  it("删除确认期间状态变化后静默停止，不请求删除或弹出引用提示", async () => {
    getList.mockResolvedValue({ list: [templateRow(true)], total: 1 });
    const confirm = vi.spyOn(Modal, "confirm");
    const errorMessage = vi.spyOn(message, "error");
    const { host, router } = await mountPage();
    await vi.waitFor(() =>
      expect(host.querySelector("[data-row]")).not.toBeNull(),
    );
    action(host, "删除").click();
    getList.mockResolvedValue({ list: [templateRow(false)], total: 1 });
    await router.push("/label-template/create");
    await router.push("/label-template");
    await vi.waitFor(() => expect(action(host, "删除").disabled).toBe(true));
    await confirm.mock.calls[0]?.[0].onOk?.();
    expect(deleteLabelTemplateApi).not.toHaveBeenCalled();
    expect(errorMessage).not.toHaveBeenCalled();
    Modal.destroyAll();
  });

  it("true 放行编辑，返回列表后依据新状态置灰", async () => {
    getList.mockResolvedValue({ list: [templateRow(true)], total: 1 });
    const { host, router } = await mountPage();
    await vi.waitFor(() =>
      expect(host.querySelector("[data-row]")).not.toBeNull(),
    );
    expect(action(host, "删除").disabled).toBe(false);
    action(host, "编辑").click();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.params.id).toBe("1"),
    );
    getList.mockResolvedValue({ list: [templateRow(false)], total: 1 });
    await router.push("/label-template");
    await vi.waitFor(() => expect(action(host, "编辑").disabled).toBe(true));
    getList.mockResolvedValue({ list: [templateRow(true)], total: 1 });
    await router.push("/label-template/create");
    await router.push("/label-template");
    await vi.waitFor(() => expect(action(host, "编辑").disabled).toBe(false));
  });
});
