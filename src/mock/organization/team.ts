import { createLocalSnapshot } from "@/mock/shared/local-snapshot";
import type {
  CreateMemberInput,
  CreateWorkGroupInput,
  MemberListData,
  MemberListParams,
  MemberRecordDto,
  RoleDto,
  RoleMenuNode,
  RolePermissionsDto,
  UpdateWorkGroupInput,
  WorkGroupDto,
  WorkGroupListParams,
} from "@/api/member-management";
import { MENU_TREE } from "@/router/menuTree";
import { cloneDeep } from "@/utils/lodash";

const roleNames = [
  "系统管理员",
  "项目经理",
  "标注员",
  "质检员",
  "数据集维护员",
  "标签维护员",
  "模型维护员",
  "场景配置员",
  "运营专员",
  "统计观察员",
  "规则维护员",
  "质检方案维护员",
];
const roleKeys = [
  [],
  ["project-management", "dataset-management", "task-management"],
  ["workbench"],
  ["workbench"],
  ["dataset-management"],
  ["label-management"],
  ["model-config"],
  ["scenario-config"],
  ["ops-workflows"],
  ["project-overview"],
  ["rule-center"],
  ["quality-plan"],
];
const roles: RolePermissionsDto[] = roleNames.map((roleName, index) => ({
  id: index + 1,
  roleCode: `R${index + 1}`,
  roleName,
  createdAt: "2026-09-23T09:30:00",
  ...(index % 3 ? { description: `负责${roleName}相关工作` } : {}),
  menuTree:
    index === 0
      ? cloneDeep(MENU_TREE)
      : selectMenus(MENU_TREE, new Set(roleKeys[index])),
}));

/** 保留角色已选菜单及其祖先，让权限树能够完整回填。 */
function selectMenus(
  tree: readonly RoleMenuNode[],
  keys: Set<string>,
): RoleMenuNode[] {
  return tree.flatMap((node) => {
    if (keys.has(node.permissionKey)) return [cloneDeep(node)];
    const children = selectMenus(node.children, keys);
    return children.length ? [{ ...node, children }] : [];
  });
}

type GroupRecord = Omit<WorkGroupDto, "memberCount" | "members">;
const groupNames = [
  "本地设计工作组",
  "核心质检组",
  "平台管理组",
  "交付管理组",
  "医学标注一组",
  "自动驾驶标注组",
  "医学标注二组",
  "医学质检组",
  "驾驶质检组",
  "综合质检组",
  "具身数据组",
  "图像标注组",
  "点云复核组",
  "多模态样本组",
];
const groups: GroupRecord[] = groupNames.map((groupName, index) => ({
  id: index + 1,
  groupName,
  groupType: /质检|复核/.test(groupName) ? "QUALITY" : "ANNOTATION",
  createdAt: "2026-09-20T09:30:00",
  ...(index % 4 ? { description: `承接${groupName}的生产任务` } : {}),
}));
const originalPeople = [
  "林玥",
  "韩真",
  "孟晓",
  "钟洁",
  "许安",
  "罗航",
  "宋宁",
  "周敏",
  "顾言",
  "方晴",
];
const initialRoleIds = [3, 4, 1, 2, 3, 3, 3, 4, 4, 4];
const initialGroupIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const members: MemberRecordDto[] = Array.from({ length: 32 }, (_, index) => {
  const role =
    roles[(initialRoleIds[index] ?? (index % roles.length) + 1) - 1]!;
  const group =
    index < 10
      ? groups[initialGroupIds[index]! - 1]
      : index % 3
        ? groups[index % groups.length]
        : undefined;
  const userName =
    originalPeople[index] ??
    `${originalPeople[index % originalPeople.length]}（${index + 1}）`;
  const loginName = index === 0 ? "operator" : `member-${index + 1}`;
  return {
    id: index + 1001,
    loginName,
    userName,
    phone: `1380000${String(index).padStart(4, "0")}`,
    email: index % 4 ? `${loginName}@example.com` : "",
    roleId: role.id,
    roleCode: role.roleCode,
    roleName: role.roleName,
    workGroupId: group?.id ?? null,
    workGroupName: group?.groupName ?? null,
    createdAt: `2026-09-${String((index % 23) + 1).padStart(2, "0")}T09:30:00`,
    ...(index % 3 ? { lastLoginAt: "2026-11-26T10:30:00" } : {}),
    ...(index % 4 ? { jobDescription: `负责${role.roleName}工作` } : {}),
  };
});
const initialTeam = {
  members,
  groups,
  roles,
  nextMemberId: 1100,
  nextGroupId: 100,
  nextRoleId: 100,
};
type Team = typeof initialTeam;
const team = createLocalSnapshot(
  "organization-team-v1",
  initialTeam,
  (value): value is Team => {
    const state = value as Partial<Team> | null;
    return (
      Array.isArray(state?.members) &&
      Array.isArray(state.groups) &&
      Array.isArray(state.roles) &&
      Number.isSafeInteger(state.nextMemberId) &&
      Number.isSafeInteger(state.nextGroupId) &&
      Number.isSafeInteger(state.nextRoleId)
    );
  },
);
const memberPasswords = new Map<number, string>();

/** 读取唯一分组记录，找不到时保持错误状态。 */
function findGroup(state: Team, groupId: number): GroupRecord {
  const { groups } = state;
  const group = groups.find(({ id }) => id === groupId);
  if (!group) throw new Error("工作分组不存在");
  return group;
}

/** 读取指定角色并附带明确的错误反馈。 */
function findRole(state: Team, roleId: number): RolePermissionsDto {
  const { roles } = state;
  const role = roles.find(({ id }) => id === roleId);
  if (!role) throw new Error("角色不存在");
  return role;
}

/** 读取指定成员，编辑和分配共用同一份会话数据。 */
function findMember(state: Team, memberId: number): MemberRecordDto {
  const { members } = state;
  const member = members.find(({ id }) => id === memberId);
  if (!member) throw new Error("成员不存在");
  return member;
}

/** 基于成员归属实时计算分组摘要和详情。 */
function groupDetail(state: Team, group: GroupRecord): WorkGroupDto {
  const { members } = state;
  const assigned = members.filter((member) => member.workGroupId === group.id);
  return {
    ...group,
    memberCount: assigned.length,
    members: assigned.map(({ id, userName, roleName }) => ({
      id,
      userName,
      roleName,
    })),
  };
}

/** 按原始字段过滤、排序并分页，统计信息使用全部当前成员。 */
export async function listMembers(
  params: MemberListParams,
): Promise<MemberListData> {
  const state = await team.read();
  const { members } = state;
  const keyword = params.keyword?.trim().toLowerCase() ?? "";
  const rows = members.filter(
    (member) =>
      (params.roleId === undefined || member.roleId === params.roleId) &&
      (params.workGroupId === undefined ||
        member.workGroupId === params.workGroupId) &&
      [member.userName, member.loginName, member.email, member.phone].some(
        (value) => value.toLowerCase().includes(keyword),
      ),
  );
  const field = params.sortField;
  if (
    field &&
    params.sortOrder &&
    [
      "userName",
      "loginName",
      "createdAt",
      "lastLoginAt",
      "roleName",
      "workGroupName",
    ].includes(field)
  ) {
    const sortKey = field as keyof MemberRecordDto;
    const direction = params.sortOrder === "descend" ? -1 : 1;
    rows.sort(
      (a, b) =>
        direction *
        String(a[sortKey] ?? "").localeCompare(
          String(b[sortKey] ?? ""),
          "zh-CN",
        ),
    );
  }
  const pageNo = Math.max(1, Math.trunc(params.pageNo ?? 1) || 1);
  const pageSize = Math.max(1, Math.trunc(params.pageSize ?? 10) || 10);
  const countRole = (roleId: number) =>
    members.filter((row) => row.roleId === roleId).length;
  return {
    pageNo,
    pageSize,
    total: rows.length,
    list: cloneDeep(rows.slice((pageNo - 1) * pageSize, pageNo * pageSize)),
    stat: {
      totalMemberNum: members.length,
      systemAdminNum: countRole(1),
      projectManagerNum: countRole(2),
      annotatorNum: countRole(3),
      qualityInspectorNum: countRole(4),
    },
  };
}

/** 先验证成员信息和关联，再构建可原子写入的完整记录。 */
function buildMember(
  state: Team,
  data: CreateMemberInput,
  id: number,
  previous?: MemberRecordDto,
): MemberRecordDto {
  const { members } = state;
  const loginName = data.loginName.trim();
  const userName = data.userName.trim();
  const phone = data.phone?.trim() ?? "";
  if (!loginName || !userName) throw new Error("请填写成员名称和登录账号");
  if (
    members.some(
      (item) =>
        item.id !== id &&
        item.loginName.toLowerCase() === loginName.toLowerCase(),
    )
  ) {
    throw new Error("账号名称存在重复，请修改");
  }
  if (
    phone &&
    members.some(
      (item) =>
        item.id !== id &&
        item.phone.replace(/\s/g, "") === phone.replace(/\s/g, ""),
    )
  ) {
    throw new Error("手机号已被其他成员使用");
  }
  const role = findRole(state, data.roleId);
  const group =
    data.workGroupId === undefined
      ? undefined
      : findGroup(state, data.workGroupId);
  return {
    id,
    loginName,
    userName,
    phone,
    email: data.email ?? previous?.email ?? "",
    jobDescription: data.jobDescription,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
    lastLoginAt: previous?.lastLoginAt,
    roleId: role.id,
    roleCode: role.roleCode,
    roleName: role.roleName,
    workGroupId: group?.id ?? null,
    workGroupName: group?.groupName ?? null,
  };
}

/** 创建成员并返回隔离后的业务快照。 */
export async function addMember(
  data: CreateMemberInput,
): Promise<MemberRecordDto> {
  const member = await team.update((state) => {
    const { members } = state;
    const member = buildMember(state, data, state.nextMemberId);
    state.nextMemberId += 1;
    members.unshift(member);
    return cloneDeep(member);
  });
  if (data.loginPassword) memberPasswords.set(member.id, data.loginPassword);
  return member;
}

/** 编辑成员仍保留原登录账号和创建时间。 */
export async function changeMember(
  id: number,
  data: CreateMemberInput,
): Promise<MemberRecordDto> {
  return team.update((state) => {
    const previous = findMember(state, id);
    const next = buildMember(
      state,
      { ...data, loginName: previous.loginName },
      id,
      previous,
    );
    Object.assign(previous, next);
    return cloneDeep(previous);
  });
}

/** 按演示规则将成员密码恢复为默认值并保留在会话内。 */
export async function resetMemberPassword(id: number): Promise<void> {
  const state = await team.read();
  findMember(state, id);
  memberPasswords.set(id, "demo123456");
}

/** 删除成员并更新角色与分组统计。 */
export async function removeMember(id: number): Promise<void> {
  await team.update((state) => {
    const { members } = state;
    members.splice(members.indexOf(findMember(state, id)), 1);
  });
  memberPasswords.delete(id);
}

/** 角色列表按当前成员归属计算账户数。 */
export async function listRoles(): Promise<RoleDto[]> {
  const state = await team.read();
  const { roles, members } = state;
  return roles.map(({ menuTree: _menuTree, ...role }) => ({
    ...role,
    userCount: members.filter((member) => member.roleId === role.id).length,
  }));
}

/** 返回指定角色权限的独立树副本。 */
export async function readRolePermissions(
  id: number,
): Promise<RolePermissionsDto> {
  const state = await team.read();
  return cloneDeep(findRole(state, id));
}

/** 校验角色名称并由选中的菜单键构造权限树。 */
function buildRole(
  state: Team,
  id: number,
  name: string,
  description: string,
  permissionKeys: string[],
  previous?: RolePermissionsDto,
): RolePermissionsDto {
  const { roles } = state;
  const roleName = name.trim();
  if (
    !roleName ||
    roles.some((role) => role.id !== id && role.roleName === roleName)
  ) {
    throw new Error("请输入未使用的角色名称");
  }
  return {
    id,
    roleName,
    roleCode: previous?.roleCode ?? `R${id}`,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
    description: description.trim(),
    menuTree: selectMenus(MENU_TREE, new Set(permissionKeys)),
  };
}

/** 新增独立角色，下次加载时用于成员表单和权限配置。 */
export async function addRole(
  name: string,
  description: string,
  permissionKeys: string[],
): Promise<RolePermissionsDto> {
  return team.update((state) => {
    const { roles } = state;
    const role = buildRole(
      state,
      state.nextRoleId,
      name,
      description,
      permissionKeys,
    );
    state.nextRoleId += 1;
    roles.unshift(role);
    return cloneDeep(role);
  });
}

/** 更新角色，并同步成员列表使用的角色名称。 */
export async function changeRole(
  id: number,
  name: string,
  description: string,
  permissionKeys: string[],
): Promise<RolePermissionsDto> {
  return team.update((state) => {
    const { members } = state;
    const previous = findRole(state, id);
    const updated = buildRole(
      state,
      id,
      name,
      description,
      permissionKeys,
      previous,
    );
    Object.assign(previous, updated);
    members
      .filter((member) => member.roleId === id)
      .forEach((member) => {
        member.roleName = updated.roleName;
      });
    return cloneDeep(updated);
  });
}

/** 拒绝删除仍被成员使用的角色，防止出现失效权限引用。 */
export async function removeRole(id: number): Promise<void> {
  return team.update((state) => {
    const { members, roles } = state;
    const role = findRole(state, id);
    if (members.some((member) => member.roleId === id))
      throw new Error("当前角色仍有账号使用");
    roles.splice(roles.indexOf(role), 1);
  });
}

/** 查询工作分组并按用途和名称筛选，由调用页面分页。 */
export async function listGroups(
  params: WorkGroupListParams,
): Promise<WorkGroupDto[]> {
  const state = await team.read();
  const { groups } = state;
  const keyword = params.keyword?.trim().toLowerCase() ?? "";
  return groups
    .filter(
      (group) =>
        (!params.groupType || group.groupType === params.groupType) &&
        group.groupName.toLowerCase().includes(keyword),
    )
    .map((group) => groupDetail(state, group));
}

/** 检查分组名并在编辑时排除当前分组。 */
function validateGroupName(
  state: Team,
  groupName: string,
  id?: number,
): string {
  const { groups } = state;
  const name = groupName.trim();
  if (
    !name ||
    groups.some((group) => group.id !== id && group.groupName === name)
  ) {
    throw new Error("请输入未使用的工作分组名称");
  }
  return name;
}

/** 默认新建标注分组，调用方可显式指定质检用途。 */
export async function addGroup(
  data: CreateWorkGroupInput,
): Promise<WorkGroupDto> {
  return team.update((state) => {
    const { groups } = state;
    const group: GroupRecord = {
      id: state.nextGroupId,
      groupName: validateGroupName(state, data.groupName),
      groupType: data.groupType ?? "ANNOTATION",
      description: data.description,
      createdAt: new Date().toISOString(),
    };
    // 同一草稿写入分组和成员归属，任何成员校验失败均不提交。
    for (const memberId of data.memberIds ?? []) {
      const member = findMember(state, memberId);
      member.workGroupId = group.id;
      member.workGroupName = group.groupName;
    }
    state.nextGroupId += 1;
    groups.unshift(group);
    return groupDetail(state, group);
  });
}

/** 查询分组资料及当前成员。 */
export async function readGroup(id: number): Promise<WorkGroupDto> {
  const state = await team.read();
  return groupDetail(state, findGroup(state, id));
}

/** 先验证全部成员 ID，再整体替换分组关系；未提供成员集合时只更新资料。 */
export async function changeGroup(
  id: number,
  data: UpdateWorkGroupInput,
): Promise<WorkGroupDto> {
  return team.update((state) => {
    const { members } = state;
    const group = findGroup(state, id);
    const groupName = validateGroupName(state, data.groupName, id);
    const selected =
      data.memberIds === undefined ? undefined : new Set(data.memberIds);
    selected?.forEach((memberId) => findMember(state, memberId));
    group.groupName = groupName;
    group.groupType = data.groupType ?? group.groupType;
    group.description = data.description ?? group.description;
    for (const member of members) {
      if (
        selected?.has(member.id) ||
        (!selected && member.workGroupId === id)
      ) {
        member.workGroupId = id;
        member.workGroupName = groupName;
      } else if (member.workGroupId === id) {
        member.workGroupId = null;
        member.workGroupName = null;
      }
    }
    return groupDetail(state, group);
  });
}

/** 有成员的分组须先解除分配，避免静默改变成员归属。 */
export async function removeGroup(id: number): Promise<void> {
  return team.update((state) => {
    const { groups, members } = state;
    const group = findGroup(state, id);
    if (members.some((member) => member.workGroupId === id)) {
      throw new Error("当前分组已分配成员，请先解除分配");
    }
    groups.splice(groups.indexOf(group), 1);
  });
}
