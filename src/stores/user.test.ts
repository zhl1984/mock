import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("设计菜单按目标分组投影且不修改接口菜单树", () => {
    const member = createMember("admin");
    const store = useUserStore();

    store.setUser(member);

    const configurationManagement = store.menus.find(
      (menu) => menu.permissionKey === "configuration-management",
    );
    const operationsManagement = store.menus.find(
      (menu) => menu.permissionKey === "system-management",
    );

    expect(
      configurationManagement?.children.map((menu) => menu.permissionKey),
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
    expect(getLeafPermissionKeys(store.menus)).not.toContain("search-settings");
  });

  it("平台数据集默认对系统管理员开放，普通角色需显式授权", () => {
    const store = useUserStore();
    const permission: MenuTreeNode = {
      id: 81,
      parentId: 0,
      menuName: "数据集管理",
      menuType: 2,
      permissionKey: "platform-datasets",
      children: [],
    };
    store.setUser(createMember("merchant"));
    expect(getLeafPermissionKeys(store.menus)).not.toContain(
      "platform-datasets",
    );
    store.setUser(createMember("merchant", [permission]));
    expect(getLeafPermissionKeys(store.menus)).toContain("platform-datasets");
    store.setUser({ ...createMember("system"), roleCode: "R0" });
    expect(getLeafPermissionKeys(store.menus)).toContain("platform-datasets");
  });

  it("设计菜单在生产中心按固定顺序补齐全部页面入口", () => {
    const store = useUserStore();
    store.setUser(
      createMember("admin", [
        {
          id: 60,
          parentId: 0,
          menuName: "生产中心",
          menuType: 1,
          permissionKey: "production-center",
          children: [
            {
              id: 61,
              parentId: 60,
              menuName: "项目管理",
              menuType: 2,
              permissionKey: "project-management",
              children: [],
            },
            {
              id: 62,
              parentId: 60,
              menuName: "标注任务",
              menuType: 2,
              permissionKey: "annotation-task",
              children: [],
            },
          ],
        },
      ]),
    );

    expect(
      store.menus
        .find((menu) => menu.permissionKey === "production-center")
        ?.children.map((menu) => menu.permissionKey),
    ).toEqual([
      "workbench",
      "project-management",
      "task-management",
      "dataset-management",
    ]);
  });

  it("普通账号也能访问完整设计菜单且不会修改接口菜单树", () => {
    const member = createMember("project-manager", []);
    const store = useUserStore();

    store.setUser(member);

    expect(getLeafPermissionKeys(store.menus).sort()).toEqual(
      [
        "dataset-management",
        "development-config",
        "executive-dashboard",
        "group-management",
        "image-annotation-workbench",
        "label-management",
        "member-management",
        "model-config",
        "model-test",
        "ops-workflows",
        "permission-management",
        "point-cloud-designer",
        "project-management",
        "project-overview",
        "prompt-templates",
        "quality-plan",
        "rule-center",
        "scenario-config",
        "scene-dashboard",
        "scene-search",
        "semantic-candidates",
        "task-management",
        "workbench",
      ].sort(),
    );
    expect(member.menuTree).toEqual([]);
  });

  it("生产构建也为普通账号补齐设计菜单", () => {
    vi.stubEnv("DEV", false);
    const store = useUserStore();

    store.setUser(createMember("reviewer", []));

    expect(getLeafPermissionKeys(store.menus)).toEqual(
      expect.arrayContaining([
        "workbench",
        "project-management",
        "task-management",
        "label-management",
      ]),
    );
    expect(getLeafPermissionKeys(store.menus)).not.toContain(
      "merchant-management",
    );
  });

  it("补齐设计菜单时保留服务端额外权限且不重复静态权限", () => {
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

    store.setUser(
      createMember("operator", [
        ...sparseMenuTree,
        {
          id: 90,
          parentId: 0,
          menuName: "服务端扩展",
          menuType: 2,
          permissionKey: "server-extension",
          children: [],
        },
      ]),
    );

    const permissionKeys = getLeafPermissionKeys(store.menus);
    expect(permissionKeys).toContain("server-extension");
    expect(
      permissionKeys.filter((key) => key === "label-management"),
    ).toHaveLength(1);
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
        .find((menu) => menu.permissionKey === "system-management")
        ?.children.map((menu) => menu.permissionKey),
    ).toContain("merchant-management");
    expect(
      store.menus.some(
        (menu) => menu.permissionKey === "operations-management",
      ),
    ).toBe(false);
  });

  it("合并旧运维与系统分组，配置管理位于团队管理之前，权限键保持唯一", () => {
    const store = useUserStore();
    store.setUser(
      createMember("admin", [
        ...baseMenuTree,
        {
          id: 60,
          parentId: 0,
          menuName: "项目生产",
          menuType: 1,
          permissionKey: "project",
          children: [
            {
              id: 61,
              parentId: 60,
              menuName: "项目管理",
              menuType: 2,
              permissionKey: "project-management",
              children: [],
            },
          ],
        },
        {
          id: 30,
          parentId: 0,
          menuName: "团队管理",
          menuType: 1,
          permissionKey: "member",
          children: [
            {
              id: 31,
              parentId: 30,
              menuName: "成员管理",
              menuType: 2,
              permissionKey: "member-management",
              children: [],
            },
          ],
        },
        {
          id: 40,
          parentId: 0,
          menuName: "旧运维",
          menuType: 1,
          permissionKey: "operations-management",
          children: [
            {
              id: 41,
              parentId: 40,
              menuName: "模型管理",
              menuType: 2,
              permissionKey: "model-config",
              children: [],
            },
          ],
        },
        {
          id: 50,
          parentId: 0,
          menuName: "系统管理",
          menuType: 1,
          permissionKey: "system-management",
          children: [
            {
              id: 51,
              parentId: 50,
              menuName: "商户列表",
              menuType: 2,
              permissionKey: "merchant-management",
              children: [],
            },
          ],
        },
      ]),
    );
    const keys = store.menus.map((menu) => menu.permissionKey);
    expect(keys.slice(keys.indexOf("production-center"))).toEqual([
      "production-center",
      "configuration-management",
      "member",
      "system-management",
      "designers",
    ]);
    expect(keys).not.toContain("operations-management");
    const system = store.menus.filter(
      (menu) => menu.permissionKey === "system-management",
    );
    expect(system).toHaveLength(1);
    expect(system[0].menuName).toBe("运维管理");
    expect(system[0].children.map((menu) => menu.permissionKey)).toEqual([
      "merchant-management",
      "model-config",
      "model-test",
      "ops-workflows",
    ]);
    expect(
      store.menus
        .find((node) => node.permissionKey === "config")
        ?.children.find((node) => node.permissionKey === "scene-search")
        ?.children.map((node) => node.permissionKey),
    ).toContain("search-settings");
    expect(
      getLeafPermissionKeys(store.menus).filter(
        (key) => key === "model-config",
      ),
    ).toHaveLength(1);
    expect(
      store.menus
        .find((menu) => menu.permissionKey === "configuration-management")
        ?.children.find((menu) => menu.permissionKey === "quality-plan")
        ?.menuName,
    ).toBe("质检方案");
  });
  it("检索配置复用原始运维授权，普通设计账号不因补齐运维菜单获得权限", () => {
    const store = useUserStore();
    store.setUser(createMember("ordinary", []));
    expect(getLeafPermissionKeys(store.menus)).not.toContain("search-settings");
    store.setUser(
      createMember("admin", [
        {
          id: 40,
          parentId: 0,
          menuName: "运维管理",
          menuType: 1,
          permissionKey: "system-management",
          children: [],
        },
      ]),
    );
    expect(getLeafPermissionKeys(store.menus)).toContain("search-settings");
    vi.stubEnv("DEV", false);
    store.setUser(
      createMember("admin", [
        {
          id: 40,
          parentId: 0,
          menuName: "运维管理",
          menuType: 1,
          permissionKey: "system-management",
          children: [],
        },
      ]),
    );
    expect(getLeafPermissionKeys(store.menus)).not.toContain("search-settings");
    store.setUser({ ...createMember("system-admin", []), roleCode: "R0" });
    expect(getLeafPermissionKeys(store.menus)).toContain("search-settings");
    store.setUser(createMember("ordinary", []));
    expect(getLeafPermissionKeys(store.menus)).not.toContain("search-settings");
  });
});
