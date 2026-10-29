import type {
  VlaSample,
  VlaIssue,
} from "../../src/api/vla-annotation-workbench/types";
/** 同一业务检查同时用于独立HTML与宿主API，避免提交规则分叉。 */
export function allIssues(model: VlaSample): VlaIssue[];
