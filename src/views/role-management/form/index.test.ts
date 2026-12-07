import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import { i18n } from "@/locales";
import {
  getRoleListApi,
  getRolePermissionsApi,
  saveRoleApi,
} from "@/api/member-management";

const routeState = vi.hoisted(() => ({
  fullPath: "/role-management/create",
  name: "role-management-create",
  params: {} as { id?: string },
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => routeState,
    useRouter: () => ({ push: vi.fn() }),
  };
});

vi.mock("@/api/member-management", () => ({
  getMemberListApi: vi.fn().mockResolvedValue({ list: [] }),
  getWorkGroupListApi: vi.fn().mockResolvedValue([]),
  getRoleListApi: vi.fn(),
  getRolePermissionsApi: vi.fn(),
  saveRoleApi: vi.fn(),
}));

import RoleFormPage from "./index.vue";

const mountedApps: Array<() => void> = [];

/** 挂载新增角色页面，复用统一的插件和面包屑注入。 */
function mountRoleForm(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(RoleFormPage);
  app
    .use(createPinia())
    .use(i18n)
    .use(Antd)
    .component("DmAppFormPageShell", DmAppFormPageShell)
    .provide(MAIN_LAYOUT_BREADCRUMB, vi.fn());
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

/** 按完整标题查找权限节点，避免同名菜单影响父子联动断言。 */
function findPermissionNode(
  container: HTMLElement,
  title: string,
): HTMLElement {
  const node = Array.from(
    container.querySelectorAll<HTMLElement>(
      ".rfp-tree-group-row, .rfp-tree-leaf",
    ),
  ).find(
    (item) =>
      item.querySelector(".rfp-tree-title")?.textContent?.trim() === title,
  );
  if (!node) throw new Error(`未找到权限节点：${title}`);
  return node;
}

beforeEach(() => {
  routeState.name = "role-management-create";
  routeState.fullPath = "/role-management/create";
  routeState.params = {};
  vi.clearAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("角色功能权限", () => {
  it("配置管理可独立勾选提示词模板权限", async () => {
    const container = mountRoleForm();
    await nextTick();
    const group = findPermissionNode(container, "配置管理");
    const templates = findPermissionNode(container, "提示词模板");
    const checkbox = templates.querySelector<HTMLInputElement>("input");

    expect(group.closest("section")?.contains(templates)).toBe(true);
    expect(checkbox?.checked).toBe(false);
    checkbox?.click();
    await nextTick();
    expect(checkbox?.checked).toBe(true);
    expect(group.querySelector(".ant-checkbox-indeterminate")).not.toBeNull();
  });

  it("描述字段使用统一文案并保留输入内容", async () => {
    const container = mountRoleForm();
    await nextTick();
    const textarea = container.querySelector("textarea")!;
    expect(
      textarea.closest(".ant-form-item")?.querySelector("label")?.textContent,
    ).toBe("描述");
    expect(textarea.placeholder).toBe("请输入描述");
    textarea.value = "配置数据审核权限";
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(textarea.value).toBe("配置数据审核权限");
  });

  it("二级页面不重复显示标题说明且底部操作统一为取消和确认", async () => {
    const container = mountRoleForm();
    await nextTick();

    expect(container.textContent).not.toContain("创建角色并填写基础信息");
    const actionTexts = Array.from(
      container.querySelectorAll<HTMLElement>(".afp-actions .ant-btn"),
    ).map((button) => button.textContent?.replace(/\s/g, ""));
    expect(actionTexts).toEqual(["确认", "取消"]);
  });

  it("生产中心按菜单顺序展示工作台、项目管理、任务管理和数据集管理", async () => {
    const container = mountRoleForm();
    await nextTick();

    const text = container.textContent ?? "";
    const productionStart = text.indexOf("生产中心");
    const configurationStart = text.indexOf("配置管理", productionStart);
    const productionText = text.slice(productionStart, configurationStart);

    expect(productionStart).toBeGreaterThanOrEqual(0);
    expect(productionText.match(/工作台/g)).toHaveLength(1);
    expect(productionText).toContain("项目管理");
    expect(productionText).toContain("任务管理");
    expect(productionText).toContain("数据集管理");
    expect(productionText.indexOf("工作台")).toBeLessThan(
      productionText.indexOf("项目管理"),
    );
    expect(productionText.indexOf("项目管理")).toBeLessThan(
      productionText.indexOf("任务管理"),
    );
    expect(productionText.indexOf("任务管理")).toBeLessThan(
      productionText.indexOf("数据集管理"),
    );
  });

  it("编辑旧角色时清理已退役的工作总览授权", async () => {
    routeState.name = "role-management-edit";
    routeState.fullPath = "/role-management/7/edit";
    routeState.params = { id: "7" };
    const role = { id: 7, roleName: "已有角色", roleCode: "R7", createdAt: "" };
    vi.mocked(getRoleListApi).mockResolvedValue([role]);
    vi.mocked(getRolePermissionsApi).mockResolvedValue({
      ...role,
      menuTree: [
        {
          id: 12,
          parentId: 1,
          menuName: "工作总览",
          menuType: 2,
          permissionKey: "work-overview",
          children: [],
        },
      ],
    });
    const container = mountRoleForm();
    await vi.waitFor(() => {
      expect(getRolePermissionsApi).toHaveBeenCalledWith(7);
      expect(container.querySelector(".ant-spin-spinning")).toBeNull();
    });
    const workbench = findPermissionNode(
      container,
      "工作台",
    ).querySelector<HTMLInputElement>("input")!;
    expect(workbench.checked).toBe(false);
    workbench.click();
    await nextTick();
    expect(workbench.checked).toBe(true);
    const submit = [
      ...container.querySelectorAll<HTMLButtonElement>(".afp-actions button"),
    ].find((button) => button.textContent?.replace(/\s/g, "") === "确认");
    expect(submit).toBeDefined();
    submit!.click();
    await vi.waitFor(() => {
      expect(saveRoleApi).toHaveBeenCalledWith(7, "已有角色", "", [
        "workbench",
      ]);
    });
  });

  it("运维权限与侧栏一致并支持父组联动", async () => {
    const container = mountRoleForm();
    await nextTick();
    const operations = findPermissionNode(container, "运维管理");
    const section = operations.closest("section");
    const items = [...(section?.querySelectorAll(".rfp-tree-leaf") ?? [])];
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "商户列表",
      "数据集",
      "模型管理",
      "工作流",
    ]);
    expect(container.textContent).not.toContain("检索服务配置");

    const dataset = findPermissionNode(
      container,
      "数据集",
    ).querySelector<HTMLInputElement>("input")!;
    dataset.click();
    await nextTick();
    expect(dataset.checked).toBe(true);
    expect(
      operations.querySelector(".ant-checkbox-indeterminate"),
    ).not.toBeNull();

    const group = operations.querySelector<HTMLInputElement>("input")!;
    group.click();
    await nextTick();
    expect(group.checked).toBe(true);
    expect(items.every((item) => item.querySelector("input")?.checked)).toBe(
      true,
    );

    group.click();
    await nextTick();
    expect(items.every((item) => !item.querySelector("input")?.checked)).toBe(
      true,
    );
  });

  it("每个树节点都有复选框并支持父子联动与半选状态", async () => {
    const container = mountRoleForm();
    await nextTick();

    const treeNodes = Array.from(
      container.querySelectorAll<HTMLElement>(
        ".rfp-tree-group-row, .rfp-tree-leaf",
      ),
    ).filter((node) => node.querySelector(".rfp-tree-title"));
    expect(treeNodes.length).toBeGreaterThan(0);
    treeNodes.forEach((node) => {
      expect(node.querySelector(".ant-checkbox")).not.toBeNull();
    });
    expect(container.textContent).not.toContain("设计器");
    expect(container.textContent).not.toContain("2D图像标注");

    const productionNode = findPermissionNode(container, "生产中心");
    productionNode.querySelector<HTMLElement>(".ant-checkbox-input")?.click();
    await nextTick();

    const projectNode = findPermissionNode(container, "项目管理");
    const taskNode = findPermissionNode(container, "任务管理");
    expect(
      productionNode
        .querySelector(".ant-checkbox")
        ?.classList.contains("ant-checkbox-checked"),
    ).toBe(true);
    expect(
      projectNode
        .querySelector(".ant-checkbox")
        ?.classList.contains("ant-checkbox-checked"),
    ).toBe(true);

    taskNode.querySelector<HTMLElement>(".ant-checkbox-input")?.click();
    await nextTick();

    expect(
      productionNode
        .querySelector(".ant-checkbox")
        ?.classList.contains("ant-checkbox-indeterminate"),
    ).toBe(true);
    expect(
      taskNode
        .querySelector(".ant-checkbox")
        ?.classList.contains("ant-checkbox-checked"),
    ).toBe(false);
  });
});
