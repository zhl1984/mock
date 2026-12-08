import { MENU_TREE } from "./menuTree";

/** 商户角色可分配的菜单，排除系统管理员专属运维模块。 */
export const TENANT_ROLE_MENUS = MENU_TREE.filter(
  (group) => group.permissionKey !== "system-management",
);

/** 每个子功能对应的操作名，用菜单键限定授权作用域。 */
const operations: Record<string, readonly string[]> = {
  "project-overview": ["export"],
  "scenario-config": ["create", "edit", "delete", "evaluation"],
  "development-config": ["create", "edit", "delete"],
  "scene-search": [
    "download",
    "addCandidate",
    "deleteHistory",
    "clearCandidates",
    "export",
    "appendDataset",
    "generateDataset",
  ],
  "project-management": [
    "create",
    "edit",
    "delete",
    "export",
    "reassign",
    "rerun",
    "stop",
  ],
  "task-management": ["reassign", "rerun", "stop"],
  "dataset-management": [
    "create",
    "edit",
    "copy",
    "delete",
    "import",
    "startAnnotation",
  ],
  "label-management": ["create", "edit", "copy", "delete", "export"],
  "prompt-templates": ["create", "edit", "copy", "delete"],
  "rule-center": ["create", "edit", "copy", "delete"],
  "quality-plan": ["create", "edit", "delete"],
  "member-management": ["create", "edit", "delete", "resetPassword"],
  "group-management": ["create", "edit", "delete"],
  "permission-management": ["create", "edit", "delete"],
};

export const ROLE_DATA_ACTIONS: Readonly<Record<string, readonly string[]>> =
  Object.fromEntries(
    Object.entries(operations).map(([menu, names]) => [
      menu,
      names.map((name) => `${menu}:${name}`),
    ]),
  );
