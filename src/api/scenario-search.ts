import {
  createCandidateLibraryMock,
  createSearchMock,
  datasets,
  terms,
} from "@/api/scenario-search-mock";
import http, { getHttpResponseMessage } from "@/api/http";
import { i18n } from "@/locales";

/** 检索请求与历史回放共用的后端条件。 */
export interface SearchCondition {
  queryText: string;
  sceneId: number;
  datasetIds: number[];
  candidateStatus: "all" | "not_selected" | "selected";
}
export interface PageParams {
  pageNo: number;
  pageSize: number;
}
export interface SearchRequest extends SearchCondition, PageParams {
  recordId?: number;
}
export interface ResultImage {
  itemId: number;
  datasetId: number;
  score: number;
  itemName: string;
  itemPath: string;
  thumbnailPath: string | null;
}
export interface ImageDetail extends ResultImage {
  storagePath: string;
  resolution: string;
  datasetName: string;
  queryText: string;
  vectorSimilarity: number;
}
/** 配置按检索发生时保存，历史模板可为空。 */
export interface ConfigSnapshot {
  historyDays: number;
  vectorSimilarity: number;
  enableSimilarityDeduplication: 0 | 1;
  rearrangeSimilarity: number;
  rearrangeRecallNum: number;
  enableMultimodal: 0 | 1;
  promptTemplateId: number | null;
}
export interface RecordRow extends Omit<SearchCondition, "datasetIds"> {
  recordId: number;
  operationType: "VECTOR_SEARCH" | "RERANK";
  datasets: { datasetId: number; datasetName: string }[];
  selectedCount: number;
  searchCount: number;
  createdAt: string;
  config: ConfigSnapshot;
}
export interface ResultPage<T> extends PageParams {
  total: number;
  list: T[];
}
export interface SearchPage extends ResultPage<ResultImage> {
  recordId: number;
}
export interface HistoryPage extends SearchPage {
  condition: SearchCondition;
  config: ConfigSnapshot;
}

// 仅影响本模块的场景检索接口，设计验收默认使用 Mock。
const useMock = import.meta.env.VITE_SCENE_SEARCH_MOCK !== "false";
const requestOptions = { redirectOnNotFound: false };

interface SearchResponse<T> {
  code: string | number;
  message: string;
  data: T;
}

/** 统一检查业务码，调用方可展示后端返回的业务错误。 */
function readData<T>(response: { data: SearchResponse<T> }): T {
  if (String(response?.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) || i18n.global.t("scenarioSearch.error"),
    );
  }
  return response.data.data;
}

interface ConfigRecord {
  id: number;
  config: {
    historyDays: number;
    vectorSimilarity: number;
    enableSimilarityDeduplication: 0 | 1;
    rearrangeSimilarity: number;
    rearrangeRecallNum: number;
    enableMultimodal: 0 | 1;
    promptTemplateId: number;
  };
}

export interface SceneSearchConfig {
  retention: number;
  similarity: number;
  deduplicate: boolean;
  relevance: number;
  recall: number;
  multimodal: boolean;
  prompt?: number;
}

/** 返回新的默认值，避免表单编辑修改 Mock 存储。 */
export function defaultSearchConfig(): SceneSearchConfig {
  return {
    retention: 7,
    similarity: 0.55,
    deduplicate: false,
    relevance: 0.5,
    recall: 20,
    multimodal: false,
  };
}
let saved: ConfigRecord = {
  id: 1001,
  config: {
    historyDays: 7,
    vectorSimilarity: 0.8,
    enableSimilarityDeduplication: 1,
    rearrangeSimilarity: 0.5,
    rearrangeRecallNum: 50,
    enableMultimodal: 1,
    promptTemplateId: 2001,
  },
};

// 配置接口仅返回模板 ID；设计页的备选项独立维护。
export const recallOptions = [20, 50, 100].map((value) => ({
  value,
  label: String(value),
}));
export const promptOptions = [
  "目标属性分类提示词",
  "2D图文描述提示词",
  "目标检测提示词",
  "图片中文描述",
  "测测试",
  "治安防控提示词",
  "自动驾驶提示词",
].map((label, index) => ({ label, value: 2001 + index }));

/** 无参读取配置并映射到表单，保留配置 ID 用于保存。 */
export async function getSearchConfig(): Promise<{
  id: number;
  config: SceneSearchConfig;
}> {
  const response = useMock
    ? { data: { code: "0", message: "success", data: saved } }
    : await http.get<SearchResponse<ConfigRecord>>(
        "/scene-search-configs/get",
        requestOptions,
      );
  const record = readData(response);
  const config = record?.config;
  // 缺失或无效的字段不应被表单默认值覆盖后写回后端。
  if (
    !Number.isSafeInteger(record?.id) ||
    !config ||
    !Number.isInteger(config.historyDays) ||
    !Number.isFinite(config.vectorSimilarity) ||
    ![0, 1].includes(config.enableSimilarityDeduplication) ||
    !Number.isFinite(config.rearrangeSimilarity) ||
    !Number.isInteger(config.rearrangeRecallNum) ||
    ![0, 1].includes(config.enableMultimodal) ||
    !Number.isSafeInteger(config.promptTemplateId)
  ) {
    throw new Error(i18n.global.t("scenarioSearch.error"));
  }
  return {
    id: record.id,
    config: {
      retention: config.historyDays,
      similarity: config.vectorSimilarity,
      deduplicate: config.enableSimilarityDeduplication === 1,
      relevance: config.rearrangeSimilarity,
      recall: config.rearrangeRecallNum,
      multimodal: config.enableMultimodal === 1,
      prompt: config.promptTemplateId,
    },
  };
}

/** 按读取的 ID 保存完整配置，两个表单开关转为 0/1，成功无返回值。 */
export async function saveSearchConfig(
  id: number,
  config: SceneSearchConfig,
): Promise<void> {
  if (config.prompt === undefined)
    throw new Error(i18n.global.t("scenarioSearch.settings.choose"));
  const body: ConfigRecord = {
    id,
    config: {
      historyDays: config.retention,
      vectorSimilarity: config.similarity,
      enableSimilarityDeduplication: config.deduplicate ? 1 : 0,
      rearrangeSimilarity: config.relevance,
      rearrangeRecallNum: config.recall,
      enableMultimodal: config.multimodal ? 1 : 0,
      promptTemplateId: config.prompt,
    },
  };
  if (useMock) {
    saved = body;
    return;
  }
  readData(
    await http.post<SearchResponse<unknown>>(
      "/scene-search-configs/save",
      body,
      requestOptions,
    ),
  );
}

/** 页面提交的条件；翻页沿用上一次提交的快照。 */
export interface SceneQuery {
  sceneId?: number;
  datasetIds: number[];
  status: "all" | "outside" | "inside";
  keyword: string;
}
export interface SceneImage extends ResultImage {
  id: number;
  name: string;
  url: string;
  similarity: number;
}
/** 返回本页可选的 Mock 数据集与初始示例查询。 */
export async function getSceneDefaults() {
  return {
    datasets,
    query: {
      datasetIds: datasets.map((item) => item.value),
      status: "all",
      keyword: terms[0],
    } satisfies SceneQuery,
  };
}

const statuses = {
  all: "all",
  outside: "not_selected",
  inside: "selected",
} as const;

interface RecommendWordsRequest {
  sceneId: number;
  datasetIds: number[];
  candidateStatus: "all" | "not_selected" | "selected";
  excludeWords: string[];
}

/** 按当前场景、数据集和候选状态查询推荐词，换批时排除上一批。 */
export async function getSceneSuggestions(
  sceneId: number,
  query: Pick<SceneQuery, "datasetIds" | "status">,
  excludeWords: string[],
): Promise<string[]> {
  const body: RecommendWordsRequest = {
    sceneId,
    datasetIds: [...query.datasetIds],
    candidateStatus: statuses[query.status],
    excludeWords: [...excludeWords],
  };
  type Response = SearchResponse<{ words: string[] }>;
  let response: { data: Response };
  if (useMock) {
    // 保留生成动画，并按同一请求协议排除当前展示的词条。
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    const words = terms
      .filter((word) => !body.excludeWords.includes(word))
      .slice(0, 3);
    response = { data: { code: "0", message: "success", data: { words } } };
  } else {
    response = await http.post<Response>(
      "/semantic-search/recommend-words",
      body,
      requestOptions,
    );
  }
  const words = readData(response)?.words;
  if (!Array.isArray(words) || !words.every((word) => typeof word === "string"))
    throw new Error(i18n.global.t("scenarioSearch.error"));
  return words;
}

const searchStages = [
  "understand",
  "recall",
  "rankImages",
  "organize",
] as const;
export type SearchStage = (typeof searchStages)[number];
export interface SearchHistoryEntry {
  id: number;
  query: SceneQuery;
  searchedAt: number;
  recallCount: number;
  sampleCount: number;
  datasetNames: string[];
}

/** 为 Mock 提供与 Axios 相同的成功响应包装。 */
function success<T>(data: T) {
  return { data: { code: "0", message: "success", data } };
}

/** 读取列表前检查分页结构，避免空响应被误判为有效记录。 */
function validatePage<T>(data: ResultPage<T>) {
  if (
    !data ||
    !Number.isInteger(data.pageNo) ||
    !Number.isInteger(data.pageSize) ||
    !Number.isInteger(data.total) ||
    !Array.isArray(data.list)
  )
    throw new Error(i18n.global.t("scenarioSearch.error"));
}
/** 列表和详情共用相同的图片标识、分数和路径协议。 */
function validImage(item: ResultImage) {
  return (
    item &&
    Number.isSafeInteger(item.itemId) &&
    Number.isSafeInteger(item.datasetId) &&
    Number.isFinite(item.score) &&
    typeof item.itemName === "string" &&
    typeof item.itemPath === "string" &&
    (item.thumbnailPath === null || typeof item.thumbnailPath === "string")
  );
}
/** 校验记录 ID，并将后端图片映射为网格所需的业务模型。 */
function imagePage(data: SearchPage) {
  validatePage(data);
  if (!Number.isSafeInteger(data.recordId) || !data.list.every(validImage))
    throw new Error(i18n.global.t("scenarioSearch.error"));
  return {
    recordId: data.recordId,
    pageNo: data.pageNo,
    pageSize: data.pageSize,
    total: data.total,
    items: data.list.map(
      (item): SceneImage => ({
        ...item,
        id: item.itemId,
        name: item.itemName,
        url: item.thumbnailPath || item.itemPath,
        similarity: Math.round(item.score * 100),
      }),
    ),
  };
}
/** 历史响应的后端状态还原为筛选框的业务选项。 */
function restoreQuery(condition: SearchCondition): SceneQuery {
  const status = (Object.keys(statuses) as SceneQuery["status"][]).find(
    (key) => statuses[key] === condition?.candidateStatus,
  );
  if (
    !status ||
    typeof condition.queryText !== "string" ||
    !Number.isSafeInteger(condition.sceneId) ||
    !Array.isArray(condition.datasetIds) ||
    !condition.datasetIds.every(Number.isSafeInteger)
  )
    throw new Error(i18n.global.t("scenarioSearch.error"));
  return {
    sceneId: condition.sceneId,
    keyword: condition.queryText,
    datasetIds: [...condition.datasetIds],
    status,
  };
}

/** 每个检索页面共享一组记录，Mock 与真实请求使用相同的请求体和响应适配。 */
export function createSceneSearchApi() {
  const mock = createSearchMock();
  return {
    /** 提交新检索或按 recordId 翻页，返回当前记录 ID 和图片。 */
    async search(
      query: SceneQuery,
      page: PageParams,
      recordId?: number,
      onStage?: (stage: SearchStage) => void,
    ) {
      if (
        query.sceneId === undefined ||
        !query.datasetIds.length ||
        !query.keyword.trim()
      )
        throw new Error(i18n.global.t("scenarioSearch.error"));
      const body: SearchRequest = {
        queryText: query.keyword.trim(),
        sceneId: query.sceneId,
        datasetIds: [...query.datasetIds],
        candidateStatus: statuses[query.status],
        ...page,
        ...(recordId === undefined ? {} : { recordId }),
      };
      const response = useMock
        ? success(mock.search(body, saved.config))
        : await http.post<SearchResponse<SearchPage>>(
            "/semantic-search/search",
            body,
            requestOptions,
          );
      if (useMock && onStage && recordId === undefined) {
        // 模拟检索进度仅用于首次生成结果，分页直接读取快照。
        for (const stage of searchStages) {
          onStage(stage);
          await new Promise<void>((resolve) =>
            setTimeout(resolve, 500 + Math.random() * 400),
          );
        }
      }
      return imagePage(readData(response));
    },
    /** 按样本和记录 ID 读取当次详情，包括原图、数据源与检索阈值。 */
    async detail(itemId: number, recordId: number): Promise<ImageDetail> {
      const response = useMock
        ? success(mock.detail(itemId, recordId))
        : await http.get<SearchResponse<ImageDetail>>(
            `/semantic-search/items/${itemId}`,
            { ...requestOptions, params: { recordId } },
          );
      const detail = readData(response);
      if (
        !validImage(detail) ||
        detail.itemId !== itemId ||
        ![
          detail.storagePath,
          detail.resolution,
          detail.datasetName,
          detail.queryText,
        ].every((value) => typeof value === "string") ||
        !Number.isFinite(detail.vectorSimilarity)
      )
        throw new Error(i18n.global.t("scenarioSearch.error"));
      return detail;
    },
    /** 分页读取历史条目，保留服务端的操作类型、配置和数据集快照。 */
    async list(page: PageParams = { pageNo: 1, pageSize: 1000 }) {
      const response = useMock
        ? success(mock.list(page))
        : await http.get<SearchResponse<ResultPage<RecordRow>>>(
            "/semantic-search/record",
            { ...requestOptions, params: page },
          );
      const data = readData(response);
      validatePage(data);
      const entries = data.list.map((row) => {
        if (
          !row ||
          !Number.isSafeInteger(row.recordId) ||
          !Array.isArray(row.datasets) ||
          !row.datasets.every(
            (ds) => ds && typeof ds.datasetName === "string",
          ) ||
          !Number.isFinite(Date.parse(row.createdAt)) ||
          !Number.isInteger(row.searchCount) ||
          !Number.isInteger(row.selectedCount) ||
          !row.config
        )
          throw new Error(i18n.global.t("scenarioSearch.error"));
        return {
          id: row.recordId,
          operationType: row.operationType,
          config: { ...row.config },
          query: restoreQuery({
            ...row,
            datasetIds: row.datasets.map((ds) => ds.datasetId),
          }),
          searchedAt: Date.parse(row.createdAt),
          recallCount: row.searchCount,
          sampleCount: row.selectedCount,
          datasetNames: row.datasets.map((ds) => ds.datasetName),
        };
      });
      return {
        pageNo: data.pageNo,
        pageSize: data.pageSize,
        total: data.total,
        entries,
      };
    },
    /** 按记录 ID 和分页读取历史结果与当时的查询条件。 */
    async results(id: number, page: PageParams) {
      const response = useMock
        ? success(mock.results(id, page))
        : await http.get<SearchResponse<HistoryPage>>(
            `/semantic-search/record/${id}/results`,
            { ...requestOptions, params: page },
          );
      const data = readData(response);
      const result = imagePage(data);
      if (data.recordId !== id || !data.config)
        throw new Error(i18n.global.t("scenarioSearch.error"));
      return {
        ...result,
        query: restoreQuery(data.condition),
        config: { ...data.config },
      };
    },
    /** 删除指定记录，业务成功且 data 为 null 时正常完成。 */
    async remove(id: number): Promise<void> {
      readData(
        useMock
          ? success(mock.remove(id))
          : await http.delete<SearchResponse<null>>(
              `/semantic-search/record/${id}`,
              requestOptions,
            ),
      );
    },
  };
}

/** 候选库卡片展示项，兼容检索页图片详情模型。 */
export interface CandidateLibraryItem extends SceneImage {
  generated: boolean;
  datasetName: string;
}

/** 候选库分页查询响应模型，附带当前筛选条件下的全量 ID 便于跨页全选。 */
export interface CandidateLibraryPage {
  pageNo: number;
  pageSize: number;
  total: number;
  items: CandidateLibraryItem[];
  allIds: number[];
}

/** 创建候选库业务 API（当前阶段采用局部前端 Mock，保持对外函数与类型稳定）。 */
export function createCandidateLibraryApi() {
  const mock = createCandidateLibraryMock();

  return {
    /**
     * 分页查询候选库样本列表。
     * @param keyword 来源或文件名搜索关键词
     * @param page 分页参数（pageNo、pageSize）
     */
    async list(
      keyword: string,
      page: PageParams,
    ): Promise<CandidateLibraryPage> {
      const response = success(mock.list(keyword, page));
      const data = readData(response);
      validatePage(data);
      return {
        pageNo: data.pageNo,
        pageSize: data.pageSize,
        total: data.total,
        allIds: data.allIds,
        items: data.list.map(
          (entry): CandidateLibraryItem => ({
            ...entry.image,
            id: entry.image.itemId,
            name: entry.image.itemName,
            url: entry.image.thumbnailPath || entry.image.itemPath,
            similarity: Math.round(entry.image.score * 100),
            generated: entry.generated,
            datasetName: entry.datasetName,
          }),
        ),
      };
    },
    /**
     * 按样本 ID 查询图片详情，供图片详情预览弹窗展示。
     * @param itemId 样本 ID
     */
    async detail(itemId: number): Promise<ImageDetail> {
      const response = success(mock.detail(itemId));
      const detail = readData(response);
      if (!validImage(detail) || detail.itemId !== itemId) {
        throw new Error(i18n.global.t("scenarioSearch.error"));
      }
      return detail;
    },
    /**
     * 移除单条候选库样本。
     * @param itemId 样本 ID
     */
    async remove(itemId: number): Promise<void> {
      readData(success(mock.remove(itemId)));
    },
    /** 清空候选库中的全部样本。 */
    async clear(): Promise<void> {
      readData(success(mock.clear()));
    },
    /**
     * 读取待导出样本明细（支持已勾选样本或整个候选库），供前端导出 CSV/JSON 清单。
     * @param itemIds 指定样本 ID 列表；传 undefined 时导出整个候选库
     */
    async exportItems(itemIds?: number[]): Promise<CandidateLibraryItem[]> {
      const picked =
        itemIds === undefined ? mock.allRecords() : mock.pickByIds(itemIds);
      return picked.map(
        (entry): CandidateLibraryItem => ({
          ...entry.image,
          id: entry.image.itemId,
          name: entry.image.itemName,
          url: entry.image.thumbnailPath || entry.image.itemPath,
          similarity: Math.round(entry.image.score * 100),
          generated: entry.generated,
          datasetName: entry.datasetName,
        }),
      );
    },
    /**
     * Mock 将已选样本导入已有数据集，并返回处理数量。
     * @param itemIds 已选样本 ID 列表
     */
    async importToDataset(itemIds: number[]): Promise<number> {
      return readData(success(mock.markGenerated(itemIds)));
    },
    /**
     * Mock 使用已选样本生成新数据集，并返回处理数量。
     * @param itemIds 已选样本 ID 列表
     */
    async generateDataset(itemIds: number[]): Promise<number> {
      return readData(success(mock.markGenerated(itemIds)));
    },
  };
}
