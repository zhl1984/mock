import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Scenario } from "@/api/scenario";
import { i18n } from "@/locales";
import ScenarioList from "./index.vue";
import { message } from "ant-design-vue";
const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  refresh: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@/stores/scenario", () => ({
  useScenarioStore: () => ({
    status: "initialized",
    initialize: mocks.initialize,
    refresh: mocks.refresh,
    scenarios: [
      {
        id: 1,
        sceneName: "Medical",
        description: "CT imaging",
        createdAt: "",
        defaultScene: true,
      },
      {
        id: 2,
        sceneName: "驾驶",
        description: "道路数据",
        createdAt: "",
        defaultScene: false,
      },
    ],
  }),
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/api/scenario", () => ({
  deleteScenarioApi: vi.fn(),
}));
let cleanup = () => undefined as void;
/** 表格替身仅展示传入集合，隔离公共表格分页实现，验证页面的前端搜索边界。 */
function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(ScenarioList);
  app.component(
    "DmAppTable",
    defineComponent({
      props: {
        dataSource: { type: Array<Scenario>, required: true },
        onRefresh: { type: Function, default: undefined },
      },
      setup:
        (props, { slots }) =>
        () =>
          h("section", [
            slots.titleTool?.(),
            props.onRefresh
              ? h("button", { onClick: () => props.onRefresh?.() }, "刷新")
              : null,
            h(
              "ul",
              props.dataSource.map((item) =>
                h("li", { key: item.id }, item.sceneName),
              ),
            ),
            ...props.dataSource.map((record) =>
              slots.bodyCell?.({ column: { key: "sceneName" }, record }),
            ),
            ...props.dataSource.map((record) =>
              slots.bodyCell?.({ column: { key: "actions" }, record }),
            ),
          ]),
    }),
  );
  app.use(i18n);
  app.mount(host);
  cleanup = () => {
    app.unmount();
    host.remove();
  };
  return host;
}
/** 输入搜索条件，等待派生集合更新。 */
async function search(host: HTMLElement, value: string) {
  const input = host.querySelector("input")!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.initialize.mockResolvedValue(undefined);
  mocks.refresh.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("场景列表前端搜索", () => {
  it("默认场景禁用删除，普通场景仍可删除", async () => {
    const host = mount();
    await nextTick();
    const deleteButtons = Array.from(host.querySelectorAll("button")).filter(
      (button) => button.textContent?.replace(/\s/g, "") === "删除",
    );
    expect(deleteButtons).toHaveLength(2);
    expect(deleteButtons[0]!.disabled).toBe(true);
    expect(deleteButtons[1]!.disabled).toBe(false);
    const names = host.querySelectorAll(".scp-name");
    expect(names[0]?.getAttribute("title")).toBe("Medical");
    expect(names[0]?.textContent).toBe("Medical");
  });

  it("查看可点击且携带当前行 ID 跳转场景详情", async () => {
    const host = mount();
    await nextTick();
    const viewButtons = Array.from(host.querySelectorAll("button")).filter(
      (button) => button.textContent?.replace(/\s/g, "") === "查看",
    );
    expect(viewButtons).toHaveLength(2);
    expect(viewButtons[1]!.disabled).toBe(false);
    viewButtons[1]!.click();
    expect(mocks.push).toHaveBeenCalledWith({
      name: "scenario-detail",
      params: { id: 2 },
    });
  });

  it("名称忽略大小写、描述可匹配、清空恢复，不重复请求缓存", async () => {
    const host = mount();
    await nextTick();
    await search(host, " medical ");
    expect(host.querySelector("ul")?.textContent).toBe("Medical");
    await search(host, "道路");
    expect(host.querySelector("ul")?.textContent).toBe("驾驶");
    await search(host, "不存在");
    expect(host.querySelectorAll("li")).toHaveLength(0);
    await search(host, "");
    expect(host.querySelectorAll("li")).toHaveLength(2);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.initialize).not.toHaveBeenCalled();
  });
});

// 列表暂时不提供手动刷新入口，加载错误仍由既有提示渠道处理。
it("加载失败不重复 message，且不显示刷新按钮", async () => {
  const errorMessage = vi.spyOn(message, "error");
  mocks.refresh.mockRejectedValueOnce(new Error("invalid page size"));
  const host = mount();
  await vi.waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
  await nextTick();
  expect(errorMessage).not.toHaveBeenCalled();
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(
    Array.from(host.querySelectorAll("button")).find(
      (button) => button.textContent === "刷新",
    ),
  ).toBeUndefined();
  expect(mocks.initialize).not.toHaveBeenCalled();
});
