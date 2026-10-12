/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";

const apiMocks = vi.hoisted(() => ({
  getMemberListApi: vi.fn(),
  getWorkGroupDetailApi: vi.fn(),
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

vi.mock("@/api/member-management", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/api/member-management")>();
  return { ...actual, ...apiMocks };
});

import GroupForm from "./index.vue";

const members = [
  {
    id: 1,
    userName: "孙七",
    email: "sun@example.com",
    loginName: "sun",
    phone: "",
    roleCode: "R1",
    roleId: 1,
    roleName: "标注员",
    workGroupId: null,
    workGroupName: null,
  },
  {
    id: 2,
    userName: "赵六",
    email: "zhao@example.com",
    loginName: "zhao",
    phone: "",
    roleCode: "R1",
    roleId: 1,
    roleName: "标注员",
    workGroupId: null,
    workGroupName: null,
  },
];

let app: ReturnType<typeof createApp> | undefined;

async function mountForm(): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  app = createApp(GroupForm);
  app.use(i18n).use(Antd);
  app.component(
    "DmAppFormPageShell",
    defineComponent({
      setup(_, { slots }) {
        return () => h("div", [slots.default?.(), slots.actions?.()]);
      },
    }),
  );
  app.component(
    "DmAppFormHeader",
    defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          h("header", slots),
    }),
  );
  app.provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  await nextTick();
  await nextTick();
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
  apiMocks.getMemberListApi.mockResolvedValue({ list: members, total: 2 });
  apiMocks.getWorkGroupDetailApi.mockResolvedValue({
    id: 1,
    groupName: "测试分组",
    groupType: "ANNOTATION",
    memberCount: 0,
    members: [],
  });
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("group form member picker", () => {
  it("removes the duplicated current-page checkbox and supports removing one selected member", async () => {
    const container = await mountForm();
    const memberCheckboxes = container.querySelectorAll(
      ".gfp-list .ant-checkbox-input",
    );
    expect(memberCheckboxes).toHaveLength(2);
    expect(container.textContent).not.toContain("本页成员");

    (memberCheckboxes[0] as HTMLInputElement).click();
    await nextTick();
    expect(container.textContent).toContain("孙七");

    const removeButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="移除成员孙七"]',
    );
    expect(removeButton).not.toBeNull();
    removeButton?.click();
    await nextTick();

    expect(
      container.querySelector(".gfp-selected-list")?.textContent,
    ).not.toContain("孙七");
    expect((memberCheckboxes[0] as HTMLInputElement).checked).toBe(false);
  });
});
