import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { i18n } from "@/locales";

const apiMocks = vi.hoisted(() => ({
  createWorkGroupApi: vi.fn(),
  getMemberListApi: vi.fn(),
  getWorkGroupDetailApi: vi.fn(),
  updateWorkGroupApi: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());

vi.mock("@/stores/member", () => ({
  useMemberStore: () => ({ refresh }),
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => ({
      fullPath: "/group-management/create",
      name: "group-management-create",
      params: {},
    }),
    useRouter: () => ({ push: vi.fn() }),
  };
});

vi.mock("@/api/member-management", () => apiMocks);

import GroupFormPage from "./index.vue";

const mountedApps: Array<() => void> = [];

/** 等待挂载钩子内的成员接口完成并刷新页面。 */
async function flushUi(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

/** 挂载新增分组页，并注册页面依赖的公共组件与注入。 */
function mountGroupForm(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(GroupFormPage);
  app
    .use(i18n)
    .use(Antd)
    .component("DmAppFormPageShell", DmAppFormPageShell)
    .provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  apiMocks.getMemberListApi.mockResolvedValue({
    list: [
      {
        email: "quality@example.com",
        id: 1,
        loginName: "quality-a",
        phone: "",
        roleCode: "R3",
        roleId: 3,
        roleName: "质检员",
        userName: "质检员A",
        workGroupId: null,
        workGroupName: null,
      },
    ],
    pageNo: 1,
    pageSize: 100,
    stat: {
      annotatorNum: 0,
      projectManagerNum: 0,
      qualityInspectorNum: 1,
      systemAdminNum: 0,
      totalMemberNum: 1,
    },
    total: 1,
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("分组成员选择", () => {
  it("保存后刷新列表使用的组织数据", async () => {
    apiMocks.createWorkGroupApi.mockResolvedValue({ id: 101 });
    refresh.mockResolvedValue(undefined);
    const container = mountGroupForm();
    await flushUi();
    const input = container.querySelector<HTMLInputElement>(
      "input:not([type=checkbox])",
    )!;
    input.value = "新建分组";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const save = container.querySelector<HTMLButtonElement>(
      "button.ant-btn-primary",
    );
    expect(save).toBeDefined();
    save?.click();
    await flushUi();
    expect(apiMocks.createWorkGroupApi).toHaveBeenCalledWith(
      expect.objectContaining({ groupName: "新建分组" }),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("移除本页成员行并支持从已选列表删除成员", async () => {
    const container = mountGroupForm();
    await flushUi();

    expect(container.textContent).not.toContain("本页成员");
    const candidate = container.querySelector<HTMLElement>(
      ".gfp-member-item .ant-checkbox-input",
    );
    candidate?.click();
    await nextTick();

    const selectedItem =
      container.querySelector<HTMLElement>(".gfp-selected-item");
    expect(selectedItem?.textContent).toContain("质检员A");
    const removeButton =
      selectedItem?.querySelector<HTMLButtonElement>(".gfp-remove-member");
    expect(removeButton?.textContent?.trim()).toBe("删除");
    removeButton?.click();
    await nextTick();

    expect(container.querySelector(".gfp-selected-item")).toBeNull();
    expect(
      container
        .querySelector(".gfp-member-item .ant-checkbox")
        ?.classList.contains("ant-checkbox-checked"),
    ).toBe(false);
  });
});
