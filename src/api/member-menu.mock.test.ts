import { describe, expect, it } from "vitest";

import type { MenuTreeNode } from "@/api/auth";
import {
  EXECUTIVE_DATA_OVERVIEW_MENU_KEY,
  EXECUTIVE_PROJECT_OVERVIEW_MENU_KEY,
  mockUsersMeMenuTree,
} from "@/api/member-menu.mock";

function createMenu(
  partial: Pick<MenuTreeNode, "id" | "permissionKey"> & Partial<MenuTreeNode>,
): MenuTreeNode {
  return {
    parentId: 0,
    menuName: partial.permissionKey,
    menuType: 2,
    children: [],
    ...partial,
  };
}

describe("users/me 数据总览菜单 mock", () => {
  it("按接口节点格式把数据总览替换成分组，并保留其他菜单", () => {
    const project = createMenu({
      id: 1,
      menuName: "项目管理",
      permissionKey: "project-management",
    });
    const overview = createMenu({
      id: 2,
      menuName: "数据总览",
      permissionKey: "executive-dashboard",
    });

    const result = mockUsersMeMenuTree([project, overview]);

    expect(result[0]).toBe(project);
    expect(result[1]).toEqual({
      id: 2,
      parentId: 0,
      menuName: "数据总览",
      menuType: 1,
      permissionKey: "executive-dashboard",
      children: [
        {
          id: -91001,
          parentId: 2,
          menuName: "数据总览",
          menuType: 2,
          permissionKey: EXECUTIVE_DATA_OVERVIEW_MENU_KEY,
          children: [],
        },
        {
          id: -91002,
          parentId: 2,
          menuName: "项目总览",
          menuType: 2,
          permissionKey: EXECUTIVE_PROJECT_OVERVIEW_MENU_KEY,
          children: [],
        },
      ],
    });
  });

  it("嵌套在其他分组下的数据总览同样替换，且不改分组本身", () => {
    const overview = createMenu({
      id: 2,
      parentId: 8,
      menuName: "数据总览",
      permissionKey: "executive-dashboard",
    });
    const group = createMenu({
      id: 8,
      menuName: "总览",
      permissionKey: "overview",
      menuType: 1,
      children: [overview],
    });

    const result = mockUsersMeMenuTree([group]);

    expect(result[0]?.menuType).toBe(1);
    expect(result[0]?.children[0]?.menuType).toBe(1);
    expect(result[0]?.children[0]?.children).toHaveLength(2);
  });
});
