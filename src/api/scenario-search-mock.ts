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

export interface CandidateRecord {
  image: ResultImage;
  generated: boolean;
  datasetName: string;
  queryText: string;
  vectorSimilarity: number;
  resolution: string;
}

/** 生成与设计稿一致的候选库初始 Mock 数据（共 95 条，复用检索图资源）。 */
function buildCandidateRecords(): CandidateRecord[] {
  const hashSeeds = [
    "9058745e0dc8fa5f",
    "b5e785c1fc446ed0",
    "b67de2c85620cf60",
    "6c7ffc65dfef4e01",
    "052a0713d2d1efa6",
    "a3eaac81ac3ff81d",
    "a4d990355c36474a",
    "c0b1a80d2392173a",
    "e1215f586d353b92",
    "4f8a92c17d0e3b56",
  ];
  const prefixNumbers = [
    "0495",
    "0145",
    "0225",
    "0136",
    "0475",
    "0087",
    "0404",
    "0403",
    "0017",
    "0174",
  ];
  return Array.from({ length: 95 }, (_, index) => {
    const itemPath = `${import.meta.env.BASE_URL}images/scenario-search/road-${index % 10}.jpg`;
    const datasetIndex = index % datasets.length;
    const prefix =
      index < prefixNumbers.length
        ? prefixNumbers[index]
        : String(1000 + index).padStart(4, "0");
    const hash = hashSeeds[index % hashSeeds.length];
    const month = String((index % 12) + 1).padStart(2, "0");
    const day = String((index % 28) + 1).padStart(2, "0");
    const itemName = `${prefix}_${hash}_2018-${month}-${day}.jpg`;
    return {
      image: {
        itemId: 50001 + index,
        datasetId: datasetIndex,
        score: Math.max(55, 92 - (index % 35)) / 100,
        itemName,
        itemPath,
        thumbnailPath: null,
      },
      generated: false,
      datasetName: datasets[datasetIndex].label,
      queryText: terms[index % terms.length],
      vectorSimilarity: 0.55,
      resolution: "1280 × 720",
    };
  });
}

/** 创建候选库局部 Mock 状态，支持筛选、分页、详情、删除、清空与批量生成标记。 */
export function createCandidateLibraryMock() {
  let records = buildCandidateRecords();

  /** 按关键词匹配文件名、来源数据集或检索词（忽略大小写）。 */
  function filterRecords(keyword: string) {
    const trimmed = keyword.trim().toLowerCase();
    // 空关键词直接返回全量候选样本。
    if (!trimmed) return records;
    return records.filter(
      (record) =>
        record.image.itemName.toLowerCase().includes(trimmed) ||
        record.datasetName.toLowerCase().includes(trimmed) ||
        record.queryText.toLowerCase().includes(trimmed),
    );
  }

  return {
    /** 分页查询候选库，同时返回全量匹配 ID 便于跨页全选。 */
    list(keyword: string, page: PageParams) {
      const matched = filterRecords(keyword);
      const paged = paginate(matched, page);
      return {
        ...paged,
        allIds: matched.map((record) => record.image.itemId),
      };
    },
    /** 读取候选库单张样本的图片详情，复用与检索页一致的详情模型。 */
    detail(itemId: number): ImageDetail {
      const target = records.find((record) => record.image.itemId === itemId);
      if (!target) throw new Error(i18n.global.t("scenarioSearch.error"));
      return {
        ...target.image,
        storagePath: target.image.itemPath.slice(
          import.meta.env.BASE_URL.length,
        ),
        resolution: target.resolution,
        datasetName: target.datasetName,
        queryText: target.queryText,
        vectorSimilarity: target.vectorSimilarity,
      };
    },
    /** 从候选库移除单条样本。 */
    remove(itemId: number) {
      records = records.filter((record) => record.image.itemId !== itemId);
      return null;
    },
    /** 清空全部候选库样本。 */
    clear() {
      records = [];
      return null;
    },
    /** 读取候选库全部样本（忽略筛选），供导出整个候选库使用。 */
    allRecords() {
      return [...records];
    },
    /** 按指定 ID 读取样本清单，供导出清单使用。 */
    pickByIds(itemIds: number[]) {
      const idSet = new Set(itemIds);
      return records.filter((record) => idSet.has(record.image.itemId));
    },
    /** 标记已选样本为“已生成”状态（用于导入已有数据集与生成数据集 Mock）。 */
    markGenerated(itemIds: number[]) {
      const idSet = new Set(itemIds);
      let updated = 0;
      records = records.map((record) => {
        if (!idSet.has(record.image.itemId)) return record;
        updated += 1;
        return { ...record, generated: true };
      });
      return updated;
    },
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
