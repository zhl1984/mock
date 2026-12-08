import type {
  ImageDetail,
  PageParams,
  ResultImage,
  ResultPage,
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

/** 对列表分页，保留过滤后的总数。 */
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
    const framePath = `${import.meta.env.BASE_URL}images/scenario-search/road-${index % 10}.jpg`;
    const datasetIndex = index % datasets.length;
    const prefix =
      index < prefixNumbers.length
        ? prefixNumbers[index]
        : String(1000 + index).padStart(4, "0");
    const hash = hashSeeds[index % hashSeeds.length];
    const month = String((index % 12) + 1).padStart(2, "0");
    const day = String((index % 28) + 1).padStart(2, "0");
    const frameName = `${prefix}_${hash}_2018-${month}-${day}.jpg`;
    return {
      image: {
        frameId: 50001 + index,
        datasetId: datasetIndex,
        score: Math.max(55, 92 - (index % 35)) / 100,
        frameName,
        framePath,
        thumbnailPath: null,
        inCandidate: true,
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
        record.image.frameName.toLowerCase().includes(trimmed) ||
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
        allIds: matched.map((record) => record.image.frameId),
      };
    },
    /** 读取候选库单张样本的图片详情，复用与检索页一致的详情模型。 */
    detail(frameId: number): ImageDetail {
      const target = records.find((record) => record.image.frameId === frameId);
      if (!target) throw new Error(i18n.global.t("scenarioSearch.error"));
      const { inCandidate: _inCandidate, ...frame } = target.image;
      return {
        ...frame,
        resolution: target.resolution,
        datasetName: target.datasetName,
        queryText: target.queryText,
        vectorSimilarity: target.vectorSimilarity,
      };
    },
    /** 从候选库移除单条样本。 */
    remove(frameId: number) {
      records = records.filter((record) => record.image.frameId !== frameId);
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
    pickByIds(frameIds: number[]) {
      const idSet = new Set(frameIds);
      return records.filter((record) => idSet.has(record.image.frameId));
    },
    /** 标记已选样本为“已生成”状态（用于导入已有数据集与生成数据集 Mock）。 */
    markGenerated(frameIds: number[]) {
      const idSet = new Set(frameIds);
      let updated = 0;
      records = records.map((record) => {
        if (!idSet.has(record.image.frameId)) return record;
        updated += 1;
        return { ...record, generated: true };
      });
      return updated;
    },
  };
}
