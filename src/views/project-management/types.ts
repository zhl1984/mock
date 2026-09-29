import type {
  CreateProjectParams,
  ProjectDetail,
  ProjectListItem,
} from "@/api/project";
import type { ProjectTypeCategoryKey } from "./project-type-options";

export type ProjectModalMode = "create" | "view";

export interface ProjectBasicInfoForm {
  projectName: string;
  sceneType: string | undefined;
  projectDesc: string;
  dateRange: [] | [string, string];
  projectTypeCategory: ProjectTypeCategoryKey;
  projectType: string | undefined;
}
export interface ProjectMemberForm {
  memberUserIds: number[];
  annotatorUserId: number | undefined;
  reviewerUserIds: Array<number | undefined>;
}
export interface ProjectQualityPlanForm {
  qualityPlanId: number | undefined;
}
export interface ProjectIterationConfigForm {
  targetAccuracy: number | undefined;
  maxRounds: number | undefined;
}
export interface ProjectDataSourceForm {
  datasetId: number | undefined;
  dataType: string;
  batchSize: number | undefined;
}
export interface ProjectLabelTemplateForm {
  labelTemplateId: string | undefined;
}
export interface ProjectIterationForm {
  preAnnotationEnabled: boolean;
  iterationEnabled: boolean;
  iterationConfig: ProjectIterationConfigForm;
}
export interface ProjectFormDraft {
  basic: ProjectBasicInfoForm;
  dataSource: ProjectDataSourceForm;
  labelTemplate: ProjectLabelTemplateForm;
  members: ProjectMemberForm;
  qualityPlan: ProjectQualityPlanForm;
  iteration: ProjectIterationForm;
}
export interface ProjectStepExpose<TForm> {
  validate: () => Promise<void>;
  getForm: () => TForm;
}
export type ProjectDetailForForm = ProjectDetail;
export type ProjectCreateFormParams = CreateProjectParams;

/** 列表展示字段与接口原值并存，不影响查询及路由使用的项目编码。 */
export interface ProjectDisplayRow extends ProjectListItem {
  annotationTypeIdDisplay: string;
  projectDescDisplay: string;
}
