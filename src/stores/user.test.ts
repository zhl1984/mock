import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import type { MemberInfo, MenuTreeNode } from "@/api/auth";
import { useUserStore } from "@/stores/user";

const baseMenuTree: MenuTreeNode[] = [
  {
    id: 2,
    parentId: 0,
    menuName: "数据总览",
    menuType: 2,
    permissionKey: "executive-dashboard",
    children: [],
  },
  {
    id: 3,
    parentId: 0,
    menuName: "配置中心",
    menuType: 1,
    permissionKey: "config",
    children: [
      {
        id: 4,
        parentId: 3,
        menuName: "标签管理",
        menuType: 2,
        permissionKey: "label-management",
        children: [],
      },
      {
        id: 5,
        parentId: 3,
        menuName: "规则中心",
        menuType: 2,
        permissionKey: "rule-center",
        children: [],
      },
      {
        id: 6,
        parentId: 3,
        menuName: "质量方案",
        menuType: 2,
        permissionKey: "quality-plan",
        children: [],
      },
      {
        id: 7,
        parentId: 3,
        menuName: "模型配置",
        menuType: 2,
        permissionKey: "model-config",
        children: [],
      },
    ],
  },
];

/** 创建包含完整字段的用户资料，确保测试数据与真实接口结构一致。 */
function createMember(
  loginName: string,
  menuTree: MenuTreeNode[] = baseMenuTree,
): MemberInfo {
  return {
    id: 1,
    loginName,
    userName: "系统管理员",
    phone: "13800138000",
    email: `${loginName}@example.com`,
    roleId: 1,
    roleCode: "R1",
    roleName: "系统管理员",
    workGroupId: null,
    workGroupName: null,
    jobDescription: "维护平台配置",
    menuTree,
  };
}

/** 收集可用于路由授权的非分组权限键。 */
function getLeafPermissionKeys(menuTree: readonly MenuTreeNode[]): string[] {
  return menuTree.flatMap((menu) => [
    ...(menu.menuType === 1 ? [] : [menu.permissionKey]),
    ...getLeafPermissionKeys(menu.children),
  ]);
}

describe("user store local design menus", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("本地开发时为 admin 按目标分组投影菜单，且不修改接口菜单树", () => {
    const member = createMember("admin");
    const store = useUserStore();

    store.setUser(member);

    const productionCenter = store.menus.find(
      (menu) => menu.permissionKey === "production-center",
    );
    const operationsManagement = store.menus.find(
      (menu) => menu.permissionKey === "operations-management",
    );

    expect(
      productionCenter?.children.map((menu) => menu.permissionKey),
    ).toEqual(
      expect.arrayContaining([
        "label-management",
        "rule-center",
        "quality-plan",
      ]),
    );
    expect(
      operationsManagement?.children.map((menu) => menu.permissionKey),
    ).toEqual(expect.arrayContaining(["model-config"]));
    expect(
      store.menus
        .flatMap((menu) => menu.children)
        .filter((menu) => menu.permissionKey === "label-management"),
    ).toHaveLength(1);
    expect(
      store.menus.some((menu) => menu.permissionKey === "system-management"),
    ).toBe(true);
    expect(member.menuTree).toEqual(baseMenuTree);
  });

  it("本地开发时不修改非 admin 账号的菜单", () => {
    const member = createMember("project-manager");
    const store = useUserStore();

    store.setUser(member);

    expect(store.menus).toEqual(baseMenuTree);
  });

  it("本地开发时不会引入服务端未授予的页面权限", () => {
    const sparseMenuTree: MenuTreeNode[] = [
      {
        id: 2,
        parentId: 0,
        menuName: "数据总览",
        menuType: 2,
        permissionKey: "executive-dashboard",
        children: [],
      },
      {
        id: 3,
        parentId: 0,
        menuName: "配置中心",
        menuType: 1,
        permissionKey: "config",
        children: [
          {
            id: 4,
            parentId: 3,
            menuName: "标签管理",
            menuType: 3,
            permissionKey: "label-management",
            children: [],
          },
        ],
      },
    ];
    const store = useUserStore();

    store.setUser(createMember("admin", sparseMenuTree));

    expect(getLeafPermissionKeys(store.menus).sort()).toEqual([
      "executive-dashboard",
      "label-management",
      "merchant-management",
    ]);
  });

  it("服务端已授予商户权限时只保留运维管理中的唯一入口", () => {
    const serverMerchantMenu: MenuTreeNode[] = [
      {
        id: 19,
        parentId: 0,
        menuName: "商户管理",
        menuType: 1,
        permissionKey: "merchant",
        children: [
          {
            id: 20,
            parentId: 19,
            menuName: "商户列表",
            menuType: 2,
            permissionKey: "merchant-management",
            children: [],
          },
        ],
      },
    ];
    const store = useUserStore();

    store.setUser(createMember("admin", serverMerchantMenu));

    expect(
      getLeafPermissionKeys(store.menus).filter(
        (permissionKey) => permissionKey === "merchant-management",
      ),
    ).toHaveLength(1);
    expect(
      store.menus
        .find((menu) => menu.permissionKey === "operations-management")
        ?.children.map((menu) => menu.permissionKey),
    ).toContain("merchant-management");
    expect(
      store.menus.some((menu) => menu.permissionKey === "system-management"),
    ).toBe(false);
  });
});
