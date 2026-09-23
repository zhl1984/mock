/**
 * 平台成员角色编码。
 * 新增后端预置角色时在此扩展语义成员，业务逻辑不得直接比较编码字符串。
 */
export enum MemberRoleCode {
  MerchantAdministrator = "R0",
  SystemAdministrator = "R1",
  ProjectManager = "R2",
  Annotator = "R3",
  QualityInspector = "R4",
}

/** 接口兼容后端后续扩展的角色编码，已知角色判断统一使用 MemberRoleCode。 */
export type MemberRoleCodeValue = MemberRoleCode | (string & {});
