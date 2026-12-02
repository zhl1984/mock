import { deepMap2 } from "@/utils/tree";

import type { MenuTreeNode } from "@/api/auth";

/** 菜单树原始数据，仅描述业务字段，id 与 parentId 由 MENU_TREE 导出时生成。 */
interface MenuTreeSourceNode {
  menuName: string;
  menuType: number;
  permissionKey: string;
  children: MenuTreeSourceNode[];
}

const MENU_TREE_SOURCE: MenuTreeSourceNode[] = [
  {
    menuName: "数据总览",
    menuType: 1,
    permissionKey: "dashboard",
    children: [
      {
        menuName: "数据总览",
        menuType: 2,
        permissionKey: "executive-dashboard",
        children: [],
      },
      {
        menuName: "项目总览",
        menuType: 2,
        permissionKey: "project-overview",
        children: [],
      },
      {
        menuName: "工作总览",
        menuType: 2,
        permissionKey: "work-overview",
        children: [],
      },
    ],
  },
  {
    menuName: "场景中心",
    menuType: 1,
    permissionKey: "config",
    children: [
      {
        menuName: "场景看板",
        menuType: 2,
        permissionKey: "scene-dashboard",
        children: [],
      },
      {
        menuName: "场景列表",
        menuType: 2,
        permissionKey: "scenario-config",
        children: [
          {
            menuName: "开发配置",
            menuType: 3,
            permissionKey: "development-config",
            children: [],
          },
        ],
      },
      {
        menuName: "场景检索",
        menuType: 2,
        permissionKey: "scene-search",
        children: [
          {
            menuName: "检索配置",
            menuType: 3,
            permissionKey: "search-settings",
            children: [],
          },
          {
            menuName: "候选库",
            menuType: 3,
            permissionKey: "semantic-candidates",
            children: [
              {
                menuName: "导出清单",
                menuType: 3,
                permissionKey: "semantic-candidates-export",
                children: [],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    menuName: "生产中心",
    menuType: 1,
    permissionKey: "production-center",
    children: [
      {
        menuName: "工作台",
        menuType: 2,
        permissionKey: "workbench",
        children: [],
      },
      {
        menuName: "项目管理",
        menuType: 2,
        permissionKey: "project-management",
        children: [],
      },
      {
        menuName: "任务管理",
        menuType: 2,
        permissionKey: "task-management",
        children: [],
      },
      {
        menuName: "数据集管理",
        menuType: 2,
        permissionKey: "dataset-management",
        children: [],
      },
    ],
  },
  {
    menuName: "配置管理",
    menuType: 1,
    permissionKey: "configuration-management",
    children: [
      {
        menuName: "标签模板",
        menuType: 2,
        permissionKey: "label-management",
        children: [],
      },
      {
        menuName: "提示词模板",
        menuType: 2,
        permissionKey: "prompt-templates",
        children: [],
      },
      {
        menuName: "规则管理",
        menuType: 2,
        permissionKey: "rule-center",
        children: [],
      },
      {
        menuName: "质检方案",
        menuType: 2,
        permissionKey: "quality-plan",
        children: [],
      },
    ],
  },
  {
    menuName: "团队管理",
    menuType: 1,
    permissionKey: "member",
    children: [
      {
        menuName: "成员管理",
        menuType: 2,
        permissionKey: "member-management",
        children: [],
      },
      {
        menuName: "分组管理",
        menuType: 2,
        permissionKey: "group-management",
        children: [],
      },
      {
        menuName: "角色权限",
        menuType: 2,
        permissionKey: "permission-management",
        children: [],
      },
    ],
  },
  {
    menuName: "运维管理",
    menuType: 1,
    permissionKey: "system-management",
    children: [
      {
        menuName: "商户列表",
        menuType: 2,
        permissionKey: "merchant-management",
        children: [],
      },
      {
        menuName: "数据集",
        menuType: 2,
        permissionKey: "platform-datasets",
        children: [],
      },
      {
        menuName: "模型管理",
        menuType: 2,
        permissionKey: "model-config",
        children: [],
      },
      {
        menuName: "工作流",
        menuType: 2,
        permissionKey: "ops-workflows",
        children: [],
      },
      {
        menuName: "系统配置",
        menuType: 2,
        permissionKey: "system-settings",
        children: [],
      },
    ],
  },
  {
    menuName: "设计器",
    menuType: 1,
    permissionKey: "designers",
    children: [
      {
        menuName: "2D图像标注",
        menuType: 2,
        permissionKey: "image-annotation-workbench",
        children: [],
      },
      {
        menuName: "点云设计器",
        menuType: 2,
        permissionKey: "point-cloud-designer",
        children: [],
      },
    ],
  },
];

/** 模块级自增 id，按前序遍历顺序保证全树唯一。 */
let nextMenuId = 1;

/**
 * 平台侧边菜单树：由原始数据派生，节点 id 唯一，根节点 parentId 为 0。
 * 使用前序映射（deepMap2），父节点 id 生成后再映射子节点，子节点可直接引用。
 */
export const MENU_TREE: MenuTreeNode[] = deepMap2<
  MenuTreeSourceNode,
  MenuTreeNode
>(MENU_TREE_SOURCE, (node, _index, parent) => {
  // children 实际由 deepMap2 统一用映射后的子树覆盖，此处仅需满足返回类型。
  return {
    ...node,
    id: nextMenuId++,
    parentId: parent ? parent.id : 0,
    children: [] as MenuTreeNode[],
  };
}) as MenuTreeNode[];
