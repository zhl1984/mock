import {
  addProject,
  findProject,
  projectIterations,
  projectStatistics,
  queryProjects,
  removeProject,
} from "@/mock/projects/projects";

export type ProjectStatus = "PROCESSING" | "RUNNING" | "COMPLETED" | "FAILED";
export interface ProjectListItem {
  projectId: number;
  projectCode: string;
  projectName: string;
  projectDesc: string | null;
  annotationTypeId: number;
  deadline: string;
  dataCount: number;
  batchSize: number;
  projectStatus: ProjectStatus;
  iterationEnabled: boolean;
}
export interface ProjectListQuery {
  keyword?: string;
  status?: ProjectStatus;
  iterationEnabled?: boolean;
  pageNo: number;
  pageSize: number;
}
export interface ProjectListResult {
  pageNo: number;
  pageSize: number;
  total: number;
  list: ProjectListItem[];
}
export interface ProjectStatistics {
  total: number;
  PROCESSING: number;
  RUNNING: number;
  COMPLETED: number;
  FAILED: number;
}
export type ProjectSampleStatistics = {
  total: number;
  byStatus: Record<ProjectStatus, number>;
};
export interface ProjectIterationConfig {
  targetAccuracy: number;
  maxRounds: number;
}
export type IterationStatus =
  | "NOT_STARTED"
  | "SELECTING"
  | "PRE_LABELING"
  | "MANUAL_REVIEWING"
  | "TRAINING"
  | "VERSION_CONFIRMING"
  | "FULL_PRE_LABELING"
  | "COMPLETED"
  | "FAILED";
export interface ProjectIteration {
  iterationId: number;
  projectCode: string;
  runId: number;
  roundNo: number;
  modelId: number;
  modelVersionNo: string;
  nextModelVersionNo: string;
  status: IterationStatus;
  accuracy: number | null;
  accuracyDelta: number | null;
  stopReason: string | null;
  manualCount: number;
  preLabelCount: number;
}
export interface CreateProjectParams {
  projectName: string;
  projectDesc: string;
  ownerUserId: number;
  deadline: string;
  annotationTypeId: number;
  sceneId: number;
  datasetId: number;
  dataType: string;
  batchSize: number;
  annotatorUserIds: number[];
  qualityUserIds: Record<string, number[]>;
  iterationEnabled: boolean;
  iterationConfig: ProjectIterationConfig;
}
export interface ProjectDetail extends ProjectListItem {
  projectDesc: string;
  ownerUserId: number;
  ownerUserName?: string;
  annotationTypeId: number;
  sceneId: number;
  sceneName?: string;
  datasetId: number;
  dataType: string;
  errorMessage?: string | null;
  iterationConfig?: ProjectIterationConfig | null;
  annotatorUserIds?: number[];
  qualityUserIds?: Record<string, number[]>;
}
/** 按筛选条件返回本地项目分页，原业务字段保持不变。 */
export async function getProjectListApi(
  query: ProjectListQuery,
): Promise<ProjectListResult> {
  return queryProjects(query);
}

/** 统计当前会话内的项目状态与数量。 */
export async function getProjectStatisticsApi(): Promise<ProjectStatistics> {
  return projectStatistics();
}

/** 删除本地项目，后续列表和详情同步读取删除结果。 */
export async function deleteProjectApi(projectCode: string): Promise<boolean> {
  return removeProject(projectCode);
}

/** 按项目编号读取本地详情，未找到时明确失败。 */
export async function getProjectDetailApi(
  projectCode: string,
): Promise<ProjectDetail> {
  return findProject(projectCode);
}

/** 创建当前会话的项目并保留原创建参数契约。 */
export async function createProjectApi(
  params: CreateProjectParams,
): Promise<boolean> {
  return addProject(params);
}

/** 返回所选项目的本地迭代记录。 */
export async function getProjectIterationsApi(
  projectCode: string,
): Promise<ProjectIteration[]> {
  return projectIterations(projectCode);
}

/** 分页读取所有项目并按项目状态聚合样本数量，供项目管理页的全局样本统计使用。 */
export async function getProjectSampleStatisticsApi(): Promise<ProjectSampleStatistics> {
  const byStatus: Record<ProjectStatus, number> = {
    PROCESSING: 0,
    RUNNING: 0,
    COMPLETED: 0,
    FAILED: 0,
  };
  const pageSize = 100;
  let pageNo = 1;
  let loadedCount = 0;
  let total = 0;

  do {
    const result = await getProjectListApi({ pageNo, pageSize });
    total = result.total;
    result.list.forEach((project) => {
      // 后端字段异常时按零值处理，避免一个非法项目阻断全局统计。
      const dataCount = Number.isFinite(project.dataCount)
        ? Math.max(project.dataCount, 0)
        : 0;
      if (project.projectStatus in byStatus) {
        byStatus[project.projectStatus] += dataCount;
      }
    });
    loadedCount += result.list.length;
    pageNo += 1;
    // 空页表示服务端没有更多可读取数据，防止异常分页响应造成无限请求。
    if (!result.list.length) break;
  } while (loadedCount < total);

  return {
    total: Object.values(byStatus).reduce((sum, value) => sum + value, 0),
    byStatus,
  };
}
