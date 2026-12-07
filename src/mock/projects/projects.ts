import { removeProjectTasks } from "@/mock/annotation/tasks";
import {
  getProjectDesignRows,
  createProjectDesign,
  deleteProjectDesign,
} from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import type {
  CreateProjectParams,
  ProjectDetail,
  ProjectIteration,
  ProjectListQuery,
  ProjectListResult,
  ProjectStatistics,
} from "@/api/project";
import { listDatasets } from "@/mock/datasets/datasets";
import { getDatasetCatalog } from "@/api/dataset-catalog";
import utils from "@/utils";

/** 项目管理页和项目 API 从同一快照读取，筛选后再分页。 */
export async function queryProjects(
  query: ProjectListQuery,
): Promise<ProjectListResult> {
  const { pageNo, pageSize, status, iterationEnabled } = query;
  const keyword = query.keyword?.trim().toLowerCase();
  const rows = (await getProjectDesignRows()).filter(
    (row) =>
      (!keyword ||
        [row.projectCode, row.projectName].some((value) =>
          value.toLowerCase().includes(keyword),
        )) &&
      (!status || row.projectStatus === status) &&
      (iterationEnabled === undefined ||
        row.iterationEnabled === iterationEnabled),
  );
  return {
    pageNo,
    pageSize,
    total: rows.length,
    list: rows.slice((pageNo - 1) * pageSize, pageNo * pageSize),
  };
}

/** 使用未分页项目聚合状态卡片。 */
export async function projectStatistics(): Promise<ProjectStatistics> {
  const rows = await getProjectDesignRows();
  const totals: ProjectStatistics = {
    total: rows.length,
    PROCESSING: 0,
    RUNNING: 0,
    COMPLETED: 0,
    FAILED: 0,
  };
  rows.forEach((row) => {
    totals[row.projectStatus] += 1;
  });
  return totals;
}

/** 删除项目快照中的记录，使列表、详情和选项同步。 */
export async function removeProject(code: string): Promise<boolean> {
  if (!(await getProjectDesignRows()).some((row) => row.projectCode === code))
    return false;
  await deleteProjectDesign(code);
  removeProjectTasks(code);
  return true;
}

/** 读取有效项目的设计详情，拒绝已删除的初始样例。 */
export async function findProject(code: string): Promise<ProjectDetail> {
  const row = (await getProjectDesignRows()).find(
    (item) => item.projectCode === code,
  );
  if (!row) throw new Error("未找到项目");
  const detail = await getLocalProjectDetail(code);
  if (!detail) throw new Error("未找到项目详情");
  return { ...detail, projectStatus: row.projectStatus };
}

/** 将现有创建参数写入项目设计快照，样本量取自引用数据集。 */
export async function addProject(
  params: CreateProjectParams,
): Promise<boolean> {
  const name = params.projectName.trim();
  if (!name || params.batchSize < 1) throw new Error("项目名称和批次大小无效");
  const [rows, catalog] = await Promise.all([
    listDatasets(),
    getDatasetCatalog(),
  ]);
  const dataset = rows.find(
    (row) =>
      row.id === params.datasetId && !catalog.deletedLocalIds?.includes(row.id),
  );
  if (!dataset) throw new Error("未找到项目引用的数据集");
  await createProjectDesign({
    ...utils.cloneDeep(params),
    projectName: name,
    datasetName: dataset.name,
    dataCount: dataset.itemCount,
    iterationConfig: params.iterationEnabled ? params.iterationConfig : null,
  });
  return true;
}

/** 启用迭代的项目展示一轮固定演示数据。 */
export async function projectIterations(
  code: string,
): Promise<ProjectIteration[]> {
  const row = (await getProjectDesignRows()).find(
    (item) => item.projectCode === code,
  );
  if (!row?.iterationEnabled) return [];
  return [
    {
      iterationId: row.projectId,
      projectCode: code,
      runId: row.projectId,
      roundNo: 1,
      modelId: 1,
      modelVersionNo: "v1.0",
      nextModelVersionNo: "v1.1",
      status: row.projectStatus === "FAILED" ? "FAILED" : "COMPLETED",
      accuracy: 0.92,
      accuracyDelta: 0.04,
      stopReason: row.projectStatus === "FAILED" ? "样本校验失败" : null,
      manualCount: Math.min(row.batchSize, row.dataCount),
      preLabelCount: row.dataCount,
    },
  ];
}
