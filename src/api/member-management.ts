import {
  addGroup,
  addMember,
  changeGroup,
  changeMember,
  listGroups,
  listMembers,
  listRoles,
  readGroup,
  readRolePermissions,
  removeGroup,
  removeMember,
  resetMemberPassword,
  addRole,
  changeRole,
  removeRole,
} from "@/mock/organization/team";

/** OpenAPI 统一响应包装，业务数据位于 data 字段。 */
export interface MemberApiResponse<T> {
  code: string;
  data: T;
  message: string;
}

export type MemberRoleCode = "R1" | "R2" | "R3" | "R4" | string;
export type WorkGroupType = "ANNOTATION" | "QUALITY";

export interface MemberListParams {
  keyword?: string;
  pageNo?: number;
  pageSize?: number;
  roleId?: number;
  workGroupId?: number;
  sortField?: string;
  sortOrder?: "ascend" | "descend";
}

export interface MemberRecordDto {
  createdAt?: string;
  email: string;
  id: number;
  jobDescription?: string;
  lastLoginAt?: string;
  loginName: string;
  phone: string;
  roleCode: MemberRoleCode;
  roleId: number;
  roleName: string;
  userName: string;
  workGroupId: number | null;
  workGroupName: string | null;
}

export interface MemberStatistics {
  annotatorNum: number;
  projectManagerNum: number;
  qualityInspectorNum: number;
  systemAdminNum: number;
  totalMemberNum: number;
}

export interface MemberListData {
  list: MemberRecordDto[];
  pageNo: number;
  pageSize: number;
  stat: MemberStatistics;
  total: number;
}

export interface CreateMemberInput {
  /** 按设计稿新增成员页不采集邮箱与密码，两字段改为可选；默认值策略待后端确认。 */
  email?: string;
  jobDescription?: string;
  loginName: string;
  loginPassword?: string;
  phone?: string;
  roleId: number;
  userName: string;
  workGroupId?: number;
}

export interface RoleDto {
  createdAt?: string;
  description?: string;
  id: number;
  roleCode: MemberRoleCode;
  roleName: string;
  userCount?: number;
}

export interface RoleMenuNode {
  children: RoleMenuNode[];
  id: number;
  menuName: string;
  menuType: number;
  parentId: number;
  permissionKey: string;
}

export interface RolePermissionsDto extends RoleDto {
  menuTree: RoleMenuNode[];
}

export interface WorkGroupMemberDto {
  id: number;
  roleName: string;
  userName: string;
}

export interface WorkGroupDto {
  createdAt?: string;
  description?: string;
  groupName: string;
  groupType: WorkGroupType;
  id: number;
  memberCount: number;
  members: WorkGroupMemberDto[];
}

export interface WorkGroupListParams {
  groupType?: WorkGroupType;
  keyword?: string;
}

export interface CreateWorkGroupInput {
  description?: string;
  groupName: string;
  /** 按设计稿新增分组页不展示分组用途；groupType 默认策略待后端确认。 */
  groupType?: WorkGroupType;
  memberIds?: number[];
}

export type UpdateWorkGroupInput = CreateWorkGroupInput;

/** 分页查询本地成员，支持关键字、角色、分组和排序条件。 */
export async function getMemberListApi(
  params: MemberListParams = {},
): Promise<MemberListData> {
  return listMembers(params);
}

/** 创建成员；可选工作分组通过 workGroupId 传递所属分组。 */
export async function createMemberApi(
  data: CreateMemberInput,
): Promise<MemberRecordDto> {
  return addMember(data);
}

/** 更新成员基本资料、角色和工作分组，返回新快照。 */
export async function updateMemberApi(
  id: number,
  data: CreateMemberInput,
): Promise<MemberRecordDto> {
  return changeMember(id, data);
}

/** 重置当前会话中的演示成员密码。 */
export async function resetMemberPasswordApi(id: number): Promise<void> {
  await resetMemberPassword(id);
}

/** 删除指定成员，同步角色和分组统计。 */
export async function deleteMemberApi(id: number): Promise<void> {
  await removeMember(id);
}

/** 查询全部角色，为列表和成员表单提供角色 ID。 */
export async function getRoleListApi(): Promise<RoleDto[]> {
  return listRoles();
}

/** 查询指定角色的菜单权限树。 */
export async function getRolePermissionsApi(
  roleId: number,
): Promise<RolePermissionsDto> {
  return readRolePermissions(roleId);
}

/** 保存角色名称、说明和授权菜单，返回角色详情。 */
export async function saveRoleApi(
  id: number | null,
  name: string,
  description: string,
  permissionKeys: string[],
): Promise<RolePermissionsDto> {
  return id === null
    ? addRole(name, description, permissionKeys)
    : changeRole(id, name, description, permissionKeys);
}

/** 删除未分配给成员的角色。 */
export async function deleteRoleApi(id: number): Promise<void> {
  await removeRole(id);
}

/** 按名称关键字和用途查询工作分组列表。 */
export async function getWorkGroupListApi(
  params: WorkGroupListParams = {},
): Promise<WorkGroupDto[]> {
  return listGroups(params);
}

/** 创建工作分组。 */
export async function createWorkGroupApi(
  data: CreateWorkGroupInput,
): Promise<WorkGroupDto> {
  return addGroup(data);
}

/** 查询指定工作分组详情。 */
export async function getWorkGroupDetailApi(
  groupId: number,
): Promise<WorkGroupDto> {
  return readGroup(groupId);
}

/** 编辑工作分组基础信息及完整成员集合。 */
export async function updateWorkGroupApi(
  groupId: number,
  data: UpdateWorkGroupInput,
): Promise<WorkGroupDto> {
  return changeGroup(groupId, data);
}

/** 删除空工作分组，存在成员时提示先解除分配。 */
export async function deleteWorkGroupApi(groupId: number): Promise<void> {
  await removeGroup(groupId);
}
