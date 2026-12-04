import type {
  ConfigSnapshot,
  HistoryPage,
  ImageDetail,
  PageParams,
  RecordRow,
  ResultImage,
  ResultPage,
  SearchCondition,
  SearchRequest,
} from "@/api/scenario-search";
import { i18n } from "@/locales";

export const terms = [
  "白天的高速公路行车",
  "桥下的车辆",
  "晴天多车道",
  "公路上的车辆",
  "高速公路护栏",
  "林荫路段",
];
export const datasets = ["测试数据", "高速公路", "道路采集"].map(
  (label, value) => ({ label, value }),
);
const frames = Array.from({ length: 465 }, (_, i) => {
  const itemPath = `${import.meta.env.BASE_URL}images/scenario-search/road-${i % 10}.jpg`;
  const image: ResultImage = {
    itemId: i + 1,
    datasetId: i % datasets.length,
    score: Math.max(42, 67 - Math.floor(i / 5)) / 100,
    itemName: `drive_${String(i + 1).padStart(5, "0")}_front_camera.jpg`,
    itemPath,
    thumbnailPath: null,
  };
  return {
    image,
    candidate: i % 4 === 0,
    description: [terms[0], terms[1 + (i % (terms.length - 1))]].join(" "),
  };
});

/** 已保存的检索快照同时供翻页、历史回看、详情使用。 */
interface Snapshot {
  row: RecordRow;
  condition: SearchCondition;
  images: ResultImage[];
}

/** 对同一份快照分页，保留过滤后的总数。 */
function paginate<T>(
  items: T[],
  { pageNo, pageSize }: PageParams,
): ResultPage<T> {
  const offset = (pageNo - 1) * pageSize;
  return {
    pageNo,
    pageSize,
    total: items.length,
    list: items.slice(offset, offset + pageSize),
  };
}

/** 每个页面实例独立保存记录，与页面会话生命周期一致。 */
export function createSearchMock() {
  const records = new Map<number, Snapshot>();
  let sequence = 30000;
  /** 已删除或不存在的记录无法继续翻页或查看详情。 */
  function record(id: number) {
    const snapshot = records.get(id);
    if (!snapshot) throw new Error(i18n.global.t("scenarioSearch.error"));
    return snapshot;
  }
  /** 回放保存时的条件和结果，不受后续配置编辑影响。 */
  function results(id: number, page: PageParams): HistoryPage {
    const snapshot = record(id);
    return {
      recordId: id,
      condition: {
        ...snapshot.condition,
        datasetIds: [...snapshot.condition.datasetIds],
      },
      config: { ...snapshot.row.config },
      ...paginate(snapshot.images, page),
    };
  }
  return {
    /** 新检索为每次提交创建记录；翻页只读取原结果集。 */
    search(request: SearchRequest, config: ConfigSnapshot) {
      let id = request.recordId;
      if (id === undefined) {
        id = ++sequence;
        const { sceneId, queryText, candidateStatus } = request;
        const sources = datasets.filter((item) =>
          request.datasetIds.includes(item.value),
        );
        const samples = frames.filter((frame) =>
          request.datasetIds.includes(frame.image.datasetId),
        );
        const images = samples
          .filter(
            (frame) =>
              (candidateStatus === "all" ||
                frame.candidate === (candidateStatus === "selected")) &&
              (frame.description.includes(queryText) ||
                frame.image.itemName.includes(queryText)),
          )
          .map((frame) => frame.image);
        const condition = {
          sceneId,
          queryText,
          candidateStatus,
          datasetIds: [...request.datasetIds],
        };
        records.set(id, {
          condition,
          images,
          row: {
            recordId: id,
            sceneId,
            queryText,
            candidateStatus,
            operationType: "VECTOR_SEARCH",
            datasets: sources.map((source) => ({
              datasetId: source.value,
              datasetName: source.label,
            })),
            selectedCount: samples.length,
            searchCount: images.length,
            createdAt: new Date().toISOString(),
            config: { ...config },
          },
        });
      }
      return { recordId: id, ...paginate(record(id).images, request) };
    },
    results,
    /** 历史按提交顺序倒排，同一检索词可出现多次。 */
    list(page: PageParams) {
      return paginate(
        Array.from(records.values(), (entry) => entry.row).reverse(),
        page,
      );
    },
    /** 仅返回指定记录包含的样本和当时的阈值。 */
    detail(itemId: number, recordId: number): ImageDetail {
      const { images, row } = record(recordId);
      const image = images.find((item) => item.itemId === itemId);
      if (!image) throw new Error(i18n.global.t("scenarioSearch.error"));
      return {
        ...image,
        storagePath: image.itemPath.slice(import.meta.env.BASE_URL.length),
        resolution: "228 × 125",
        datasetName: datasets[image.datasetId].label,
        queryText: row.queryText,
        vectorSimilarity: row.config.vectorSimilarity,
      };
    },
    /** 删除快照后列表、详情和历史结果同步失效。 */
    remove(id: number) {
      records.delete(id);
      return null;
    },
  };
}
