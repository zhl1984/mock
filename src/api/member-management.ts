import http from "./http";
import type { AxiosResponse } from "axios";

import type { MemberRoleCodeValue } from "@/constants/member";

/** OpenAPI 统一响应包装，业务数据位于 data 字段。 */
export interface MemberApiResponse<T> {
  code: string;
  data: T;
  message: string;
}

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
  /** 专家云来源允许同时参与标注和质检；空值沿用普通成员规则。 */
  userType?: string | null;
  createdAt?: string;
  email: string;
  id: number;
  jobDescription?: string;
  lastLoginAt?: string;
  loginName: string;
  merchantEntryAdmin: boolean;
  phone: string;
  roleCode: MemberRoleCodeValue;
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
  email: string;
  jobDescription?: string;
  loginName: string;
  phone?: string;
  roleId: number;
  userName: string;
  workGroupId?: number;
}

export interface UpdateMemberInput {
  email?: string;
  jobDescription?: string;
  phone: string;
  roleId: number;
  userName: string;
  workGroupId: number | null;
}

export interface RoleDto {
  createdAt?: string;
  description?: string;
  id: number;
  roleCode: MemberRoleCodeValue;
  roleName: string;
  userCount?: number;
}

export interface PermissionMenuDto {
  checked?: boolean;
  children: PermissionMenuDto[];
  id: number;
  menuName: string;
  menuType: number;
  parentId: number;
  permissionKey: string;
}

export interface RolePermissionsDto {
  id: number;
  menuTree: PermissionMenuDto[];
  roleCode: MemberRoleCodeValue | null;
  roleName: string;
}

export interface SaveRoleInput {
  description?: string;
  menuIds: number[];
  roleName: string;
}

export interface WorkGroupMemberDto {
  id: number;
  roleName: string | null;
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

export interface WorkGroupDetailDto {
  createdAt?: string;
  description?: string;
  groupName: string;
  id: number;
  memberCount: number;
  members: WorkGroupMemberDto[];
  updatedAt?: string;
}

export interface WorkGroupListParams {
  groupType?: WorkGroupType;
  keyword?: string;
}

export interface CreateWorkGroupInput {
  description?: string;
  groupName: string;
  groupType: WorkGroupType;
}

export interface UpdateWorkGroupInput extends CreateWorkGroupInput {
  memberIds?: number[];
}

const MEMBER_API = {
  list: "/members",
  permissions: "/permissions",
  roles: "/roles",
  workGroups: "/work-groups",
} as const;

/** 从统一响应中提取业务数据，避免页面依赖后端包装结构。 */
function unwrap<T>(response: MemberApiResponse<T>): T {
  return response.data;
}

/** 校验成员管理写接口的业务状态，失败时透传业务 message。 */
function unwrapMutation<T>(response: AxiosResponse<MemberApiResponse<T>>): T {
  const payload = response.data;
  if (String(payload.code) !== "0") {
    throw new Error(payload.message || "请求处理失败");
  }
  return unwrap(payload);
}

/** 分页查询成员，支持关键字、角色和分页条件。 */
export async function getMemberListApi(
  params: MemberListParams = {},
): Promise<MemberListData> {
  const response = await http.get<MemberApiResponse<MemberListData>>(
    MEMBER_API.list,
    { params },
  );
  return unwrap(response.data);
}

/** 创建成员；默认密码由后端应用，可选工作分组通过 workGroupId 传递。 */
export async function createMemberApi(
  data: CreateMemberInput,
): Promise<MemberRecordDto> {
  const response = await http.post<MemberApiResponse<MemberRecordDto>>(
    MEMBER_API.list,
    data,
  );
  return unwrapMutation(response);
}

/** 编辑指定成员的基础信息、角色与工作分组。 */
export async function updateMemberApi(
  memberId: number,
  data: UpdateMemberInput,
): Promise<MemberRecordDto> {
  const response = await http.put<MemberApiResponse<MemberRecordDto>>(
    `${MEMBER_API.list}/${memberId}`,
    data,
  );
  return unwrapMutation(response);
}

/** 将指定成员的密码恢复为平台默认密码。 */
export async function resetMemberPasswordApi(memberId: number): Promise<void> {
  const response = await http.patch<MemberApiResponse<null>>(
    `${MEMBER_API.list}/${memberId}/password/reset`,
  );
  unwrapMutation(response);
}

/** 删除指定成员；关联业务限制由后端校验并返回原因。 */
export async function deleteMemberApi(memberId: number): Promise<void> {
  const response = await http.delete<MemberApiResponse<null>>(
    `${MEMBER_API.list}/${memberId}`,
  );
  unwrapMutation(response);
}

/** 查询全部角色，为角色卡片和成员表单提供后端角色 ID。 */
export async function getRoleListApi(): Promise<RoleDto[]> {
  const response = await http.get<MemberApiResponse<RoleDto[]>>(
    MEMBER_API.roles,
  );
  const payload = unwrapMutation(response);
  return Array.isArray(payload) ? payload : [];
}

/** 查询生产平台全部可分配菜单树，供角色权限配置与 Store 缓存使用。 */
export async function getAssignablePermissionsApi(): Promise<
  PermissionMenuDto[]
> {
  const response = await http.get<MemberApiResponse<PermissionMenuDto[]>>(
    MEMBER_API.permissions,
  );
  const payload = unwrapMutation(response);
  return Array.isArray(payload) ? payload : [];
}

/** 查询指定角色的菜单权限树。 */
export async function getRolePermissionsApi(
  roleId: number,
): Promise<RolePermissionsDto> {
  const response = await http.get<MemberApiResponse<RolePermissionsDto>>(
    `${MEMBER_API.roles}/${roleId}/permissions`,
  );
  const payload = unwrapMutation(response);
  // 成功业务码也可能缺少 data，阻止空详情进入角色表单。
  if (!payload || typeof payload !== "object") {
    throw new Error("角色信息不存在");
  }
  return {
    ...payload,
    menuTree: Array.isArray(payload.menuTree) ? payload.menuTree : [],
  };
}

/** 创建角色并保存完整菜单权限 ID 集合。 */
export async function createRoleApi(data: SaveRoleInput): Promise<RoleDto> {
  const response = await http.post<MemberApiResponse<RoleDto>>(
    MEMBER_API.roles,
    data,
  );
  return unwrapMutation(response);
}

/** 编辑指定角色的基础信息与完整菜单权限 ID 集合。 */
export async function updateRoleApi(
  roleId: number,
  data: SaveRoleInput,
): Promise<RoleDto> {
  const response = await http.put<MemberApiResponse<RoleDto>>(
    `${MEMBER_API.roles}/${roleId}`,
    data,
  );
  return unwrapMutation(response);
}

/** 删除未关联账号的非系统默认角色，限制原因由后端最终校验。 */
export async function deleteRoleApi(roleId: number): Promise<void> {
  const response = await http.delete<MemberApiResponse<null>>(
    `${MEMBER_API.roles}/${roleId}`,
  );
  unwrapMutation(response);
}

/** 按名称关键字和用途查询工作分组列表。 */
export async function getWorkGroupListApi(
  params: WorkGroupListParams = {},
): Promise<WorkGroupDto[]> {
  const response = await http.get<MemberApiResponse<WorkGroupDto[]>>(
    MEMBER_API.workGroups,
    { params },
  );
  const payload = unwrap(response.data);
  // 后端部分环境将列表包装为 { list }，统一转换为数组供页面使用。
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && "list" in payload) {
    const list = (payload as { list?: unknown }).list;
    return Array.isArray(list) ? (list as WorkGroupDto[]) : [];
  }
  return [];
}

/** 创建工作分组。 */
export async function createWorkGroupApi(
  data: CreateWorkGroupInput,
): Promise<WorkGroupDto> {
  const response = await http.post<MemberApiResponse<WorkGroupDto>>(
    MEMBER_API.workGroups,
    data,
  );
  return unwrapMutation(response);
}

/** 查询指定工作分组详情。 */
export async function getWorkGroupDetailApi(
  groupId: number,
): Promise<WorkGroupDetailDto> {
  const response = await http.get<MemberApiResponse<WorkGroupDetailDto>>(
    `${MEMBER_API.workGroups}/${groupId}`,
  );
  const payload = unwrapMutation(response);
  // 业务成功但详情为空时不能继续构造编辑表单。
  if (!payload || typeof payload !== "object") {
    throw new Error("工作分组不存在");
  }
  return {
    ...payload,
    description: payload.description ?? undefined,
    members: Array.isArray(payload.members) ? payload.members : [],
  };
}

/** 编辑工作分组基础信息及完整成员集合。 */
export async function updateWorkGroupApi(
  groupId: number,
  data: UpdateWorkGroupInput,
): Promise<WorkGroupDto> {
  const response = await http.put<MemberApiResponse<WorkGroupDto>>(
    `${MEMBER_API.workGroups}/${groupId}`,
    data,
  );
  return unwrapMutation(response);
}

/** 删除工作分组；关联成员由后端解除分组归属，既有项目任务不受影响。 */
export async function deleteWorkGroupApi(groupId: number): Promise<void> {
  const response = await http.delete<MemberApiResponse<null>>(
    `${MEMBER_API.workGroups}/${groupId}`,
  );
  unwrapMutation(response);
}
