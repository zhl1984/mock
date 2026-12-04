import type {
  CreateProjectParams,
  ProjectDetail,
  ProjectListItem,
} from "@/api/project";
import type { LlmImageConfig } from "@/api/llm-image-project/types";
import type { ProjectTypeCategoryKey } from "./project-type-options";

export type ProjectModalMode = "create" | "view";

/** 详情允许修改的白名单，不包含名称、类型、方案或模型服务配置。 */
export interface ProjectDetailChanges {
  startDate: string;
  deadline: string;
  projectDesc: string;
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
  memberNames: Record<number, string>;
}

export interface ProjectBasicInfoForm {
  projectName: string;
  sceneType: string | undefined;
  projectDesc: string;
  dateRange: [] | [string | null, string | null];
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
  getSnapshot?: () => Partial<ProjectDetailDisplay>;
}
export type ProjectDetailForForm = ProjectDetail;
export type ProjectCreateFormParams = CreateProjectParams;

/** 项目创建配置的前端只读快照；可选项兼容现有详情接口缺失的设计字段。 */
export interface ProjectDetailDisplay extends ProjectDetail {
  /** 创建时完整冻结输入成员、提示词及模型解析契约。 */
  llmImage?: LlmImageConfig;
  /** 具身标注模式：sop 沿用闭合模板（如 0008）；open-vocabulary 为去模板开放词表多视角模式。 */
  embodiedMode?: "sop" | "open-vocabulary";
  projectType?: string;
  startDate?: string;
  datasetName?: string;
  /** ID用于稳定绑定；历史名称快照仅作显示及一次性迁移。 */
  labelTemplate?: { id?: string; name: string; modelMatch: "yes" | "no" };
  qualityPlan?: { name: string; levelCount: number };
  memberNames?: Record<number, string>;
  preAnnotationEnabled?: boolean;
}

/** 列表展示字段与接口原值并存，不影响查询及路由使用的项目编码。 */
export interface ProjectDisplayRow extends ProjectListItem {
  annotationTypeIdDisplay: string;
  projectDescDisplay: string;
}
