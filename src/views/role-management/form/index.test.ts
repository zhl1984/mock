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

  it("编辑旧角色时排除工作总览及运维授权", async () => {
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
        {
          id: 13,
          parentId: 0,
          menuName: "运维管理",
          menuType: 1,
          permissionKey: "system-management",
          children: [
            {
              id: 14,
              parentId: 13,
              menuName: "模型管理",
              menuType: 2,
              permissionKey: "model-config",
              children: [],
            },
          ],
        },
      ],
    });
    const container = mountRoleForm();
    await vi.waitFor(() => {
      expect(getRolePermissionsApi).toHaveBeenCalledWith(7);
      expect(container.querySelector(".ant-spin-spinning")).toBeNull();
    });
    expect(container.textContent).not.toContain("运维管理");
    expect(container.textContent).not.toContain("模型管理");
    const workbench = findPermissionNode(
      container,
      "工作台",
    ).querySelector<HTMLInputElement>("input")!;
    expect(workbench.checked).toBe(false);
    workbench.click();
    await nextTick();
    expect(workbench.checked).toBe(true);
    const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
    tabs.find((tab) => tab.textContent?.includes("数据权限"))!.click();
    await nextTick();
    expect(container.textContent).not.toContain("运维管理");
    const operation = container.querySelector<HTMLInputElement>(
      '[role="group"][aria-label="项目管理"] input',
    )!;
    expect(operation.checked).toBe(false);
    operation.click();
    await nextTick();
    expect(operation.checked).toBe(true);
    tabs.find((tab) => tab.textContent?.includes("功能权限"))!.click();
    await nextTick();
    expect(
      findPermissionNode(container, "工作台").querySelector("input")?.checked,
    ).toBe(true);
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

  it("新增角色的两个权限页签均隐藏运维，数据操作可独立选择", async () => {
    const container = mountRoleForm();
    await nextTick();
    expect(container.textContent).not.toContain("运维管理");
    const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
    tabs.find((tab) => tab.textContent?.includes("数据权限"))!.click();
    await nextTick();
    expect(container.textContent).not.toContain("运维管理");
    const operations = container.querySelector(
      '[role="group"][aria-label="项目管理"]',
    )!;
    const option = [...operations.querySelectorAll("label")].find(
      (item) => item.textContent?.replace(/\s/g, "") === "编辑",
    )!;
    const checkbox = option.querySelector<HTMLInputElement>("input")!;
    expect(checkbox.checked).toBe(false);
    checkbox.click();
    await nextTick();
    expect(checkbox.checked).toBe(true);
    const row = operations.parentElement!;
    const rowCheckbox = row.querySelector<HTMLInputElement>("input")!;
    const actionCheckboxes = [
      ...operations.querySelectorAll<HTMLInputElement>("input"),
    ];
    const taskCheckbox = container.querySelector<HTMLInputElement>(
      '[role="group"][aria-label="任务管理"] input',
    )!;
    expect(
      rowCheckbox
        .closest("label")
        ?.querySelector(".ant-checkbox-indeterminate"),
    ).not.toBeNull();
    rowCheckbox.click();
    await nextTick();
    expect(rowCheckbox.checked).toBe(true);
    expect(actionCheckboxes.every((input) => input.checked)).toBe(true);
    expect(taskCheckbox.checked).toBe(false);
    rowCheckbox.click();
    await nextTick();
    expect(rowCheckbox.checked).toBe(false);
    expect(actionCheckboxes.every((input) => !input.checked)).toBe(true);
    expect(saveRoleApi).not.toHaveBeenCalled();
    expect(
      container.querySelector('[role="group"][aria-label="工作台"]'),
    ).toBeNull();
    const sceneActions = container.querySelector(
      '[role="group"][aria-label="场景列表"]',
    );
    expect(sceneActions?.textContent?.replace(/\s/g, "")).toBe(
      "新建编辑删除创建评估",
    );
    const groupActions = container.querySelector(
      '[role="group"][aria-label="分组管理"]',
    );
    expect(groupActions?.textContent?.replace(/\s/g, "")).toBe("新建编辑删除");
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
