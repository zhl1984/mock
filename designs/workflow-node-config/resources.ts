import { createPinia, getActivePinia } from "pinia";
import { getMemberInfoApi } from "@/api/auth";
import { getDatasetSamplesApi } from "@/api/dataset";
import { applyDatasetCatalog, getDatasetCatalog } from "@/api/dataset-catalog";
import { getAnnotationDesignerListApi } from "@/api/development-config";
import { getModelConfigPageApi } from "@/api/model-config";
import { loadModelCardOverrides } from "@/api/model-card-overrides";
import { listPromptTemplates } from "@/api/prompt-templates";
import { getQualityPlanListApi } from "@/api/quality-plan";
import { getRerankValidationModel } from "@/api/rerank-workflow";
import { getScenarioDesignListApi } from "@/api/scenario-design";
import { loadSearchState } from "@/api/semantic-search";
import {
  getWorkflowDatasets,
  getWorkflowDatasetTypes,
} from "@/api/workflow-resources";
import { i18n } from "@/locales";
import { LOCAL_DESIGN_ADMIN_SESSION } from "@/constants/storage";
import { useUserStore } from "@/stores/user";
import { getLabelTemplateEditorData } from "@/views/label-management/editor-model";
import { getLabelTemplateMocks } from "@/views/label-management/mock-data";
import { loadSupplementalModels } from "@/views/model-config/supplemental-models";
import {
  findWorkflowApis,
  workflowApiCategory,
  workflowApiId,
} from "@/views/ops-workflows/editor/components/workflow-api-catalog";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";

const t = i18n.global.t;
/** Keep the preview in place when a standalone tab has no authenticated account. */
async function restoreSession(user: ReturnType<typeof useUserStore>) {
  if (window.sessionStorage.getItem(LOCAL_DESIGN_ADMIN_SESSION) === "1") {
    await user.initialize();
    return;
  }
  user.clearSession();
  try {
    user.setUser(await getMemberInfoApi(true));
  } catch {
    // Public design resources can still load; account-bound lists remain unavailable.
    return;
  }
}

/** Include the same reference copies and search datasets as the dataset management page. */
async function datasets() {
  const [workflow, search, catalog] = await Promise.allSettled([
    getWorkflowDatasets(),
    loadSearchState(),
    getDatasetCatalog(),
  ]);
  const entries = new Map(
    (workflow.status === "fulfilled" ? workflow.value.entries : []).map(
      (row) => [row.id, row],
    ),
  );
  if (search.status === "fulfilled") {
    for (const row of search.value.datasets.filter(({ id }) => id >= 910001)) {
      if (!entries.has(row.id))
        entries.set(row.id, {
          id: row.id,
          name: row.name,
          type: "IMAGE",
          sceneIds: row.sceneIds,
          count: row.sampleIds.length,
          format: undefined,
        });
    }
  }
  if (catalog.status === "fulfilled") {
    for (const row of applyDatasetCatalog([], catalog.value)) {
      if (!row.isDeleted)
        entries.set(row.id, {
          id: row.id,
          name: row.name,
          type: row.dataType,
          format: row.dataFormat,
          sceneIds: row.sceneIds,
          count: row.itemCount,
        });
    }
  }
  return {
    entries: [...entries.values()],
    partial:
      workflow.status === "rejected" ||
      workflow.value.partial ||
      search.status === "rejected" ||
      catalog.status === "rejected",
  };
}

/** 页面只接收选择所需字段，模型凭证和服务地址留在业务 API 层。 */
async function models() {
  const admin = useSearchSettingsAccess().admin.value;
  const overrides = await loadModelCardOverrides();
  const [configured, supplemental, replay] = await Promise.allSettled([
    (async () => {
      const first = await getModelConfigPageApi({ pageSize: 100 });
      const rows = [...first.list];
      for (
        let pageNo = 2;
        pageNo <= Math.ceil(first.total / first.pageSize);
        pageNo += 1
      ) {
        rows.push(
          ...(await getModelConfigPageApi({ pageNo, pageSize: first.pageSize }))
            .list,
        );
      }
      return rows;
    })(),
    admin ? loadSupplementalModels(overrides) : { rows: [] },
    admin ? getRerankValidationModel() : null,
  ]);
  if (supplemental.status === "rejected") throw supplemental.reason;
  const rows = configured.status === "fulfilled" ? configured.value : [];
  const regular = rows.map((row) => ({
    id: String(row.modelId),
    name: row.modelName,
    version: row.versionNo,
    enabled: overrides[String(row.modelId)] ?? row.status === "ENABLED",
    profile: "",
  }));
  // 已知服务适配只描述可连接端口，不推断用户的业务去向。
  const profiles: Record<string, string> = {
    "search-vector": "vector",
    "search-reranker": "imageRerank",
    "search-multimodal": "vision",
    "search-generation": "text",
  };
  const fixed = supplemental.value.rows.map((row) => ({
    id: String(row.key),
    name: row.name,
    version: row.version,
    enabled: row.enabled ?? false,
    profile: profiles[row.key] ?? "",
  }));
  // 文本重排回放是工作流验证资源，独立于模型管理列表。
  const local = replay.status === "fulfilled" ? replay.value : null;
  return {
    rows: [
      ...(local
        ? [
            {
              id: String(local.modelId),
              name: local.modelName,
              version: local.versionNo,
              enabled: local.status === "ENABLED",
              profile: "textRerank",
            },
          ]
        : []),
      ...fixed,
      ...regular,
    ],
    partial:
      configured.status === "rejected" ||
      replay.status === "rejected" ||
      ("searchError" in supplemental.value &&
        Boolean(supplemental.value.searchError)),
  };
}

/** 并行读取已有业务目录；每个目录独立报告失败。 */
async function load(
  user: ReturnType<typeof useUserStore>,
  standalone: boolean,
) {
  if (standalone) await restoreSession(user);
  const requireSession = <T>(request: () => Promise<T>): Promise<T> =>
    user.user ? request() : Promise.reject(new Error("请先登录本地项目"));
  const requests = {
    scenes: getScenarioDesignListApi(),
    labels: getLabelTemplateMocks(),
    prompts: requireSession(listPromptTemplates),
    designers: requireSession(() =>
      getAnnotationDesignerListApi({ status: "ENABLED" }),
    ),
    types: requireSession(getWorkflowDatasetTypes),
    datasets: requireSession(datasets),
    models: requireSession(models),
    quality: requireSession(async () => {
      const first = await getQualityPlanListApi({ pageSize: 100 });
      const rows = [...first.list];
      for (
        let page = 2;
        page <= Math.ceil(first.total / first.pageSize);
        page += 1
      )
        rows.push(
          ...(await getQualityPlanListApi({ page, pageSize: first.pageSize }))
            .list,
        );
      return rows;
    }),
  };
  const entries = await Promise.all(
    Object.entries(requests).map(async ([key, request]) => {
      try {
        const value = await request;
        if (value == null) throw new Error("目录响应为空");
        return [key, { value }] as const;
      } catch (error) {
        return [
          key,
          { error: error instanceof Error ? error.message : "读取失败" },
        ] as const;
      }
    }),
  );
  return {
    ...Object.fromEntries(entries),
    session: Boolean(user.user),
    projectTypes: [
      { value: "llm-image-annotation", label: t("llmImageProject.type") },
      ...PROJECT_TYPE_CATEGORIES.flatMap(({ options }) => options),
    ],
    interfaces: findWorkflowApis("").map((api) => ({
      id: workflowApiId(api),
      name: api.name,
      module: api.module,
      category: i18n.global.t(
        `opsCanvas.custom.categories.${workflowApiCategory(api)}`,
      ),
    })),
  };
}

/** 单独读取选中模板的标签，以及最多十条画布模拟样本元数据。 */
export function createWorkflowPreviewSource(standalone = false) {
  const pinia = standalone ? createPinia() : getActivePinia();
  const user = useUserStore(pinia);
  return {
    load: () => load(user, standalone),
    samples: (datasetId: number) =>
      getDatasetSamplesApi({ datasetId, pageSize: 10 }),
    labels: async (templateId: string) => {
      const { labels, globalLabels } =
        await getLabelTemplateEditorData(templateId);
      return [...labels, ...globalLabels].map((label) => ({
        id: label.id,
        name: label.displayName || label.exportName,
      }));
    },
    typeLabel: (value: string) => t(`datasetImport.types.${value}`, value),
    formatLabel: (value: string) => t(`datasetImport.formats.${value}`, value),
  };
}
