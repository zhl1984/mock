/** 数据集目录设计稿使用的 mock 类型，不代表真实接口协议。 */
export type DatasetCatalogType =
  | "text"
  | "image"
  | "audio"
  | "video"
  | "multimodal"
  | "other";

/** 数据集目录卡片的设计展示数据。 */
export interface DatasetCatalogRecord {
  id: string;
  name: string;
  type: DatasetCatalogType;
  owner: string;
  sampleCount: number;
  updatedAt: string;
}

const catalogMock: DatasetCatalogRecord[] = [
  {
    id: "IMG-0001",
    name: "城市道路目标检测样例",
    type: "image",
    owner: "示例商户 A",
    sampleCount: 2,
    updatedAt: "2026-11-21 10:00:00",
  },
  {
    id: "TEXT-0001",
    name: "图文检索指令样例",
    type: "text",
    owner: "平台自有",
    sampleCount: 2,
    updatedAt: "2026-11-20 10:00:00",
  },
  {
    id: "AUD-0001",
    name: "语音提示音测试集",
    type: "audio",
    owner: "示例商户 B",
    sampleCount: 1,
    updatedAt: "2026-11-19 10:00:00",
  },
  {
    id: "VID-0001",
    name: "具身智能操作片段",
    type: "video",
    owner: "示例商户 A",
    sampleCount: 1,
    updatedAt: "2026-11-18 10:00:00",
  },
  {
    id: "MULT-0001",
    name: "自动驾驶多传感器样例",
    type: "multimodal",
    owner: "示例商户 B",
    sampleCount: 1,
    updatedAt: "2026-11-17 10:00:00",
  },
  {
    id: "PC-0001",
    name: "道路点云样本",
    type: "other",
    owner: "平台自有",
    sampleCount: 1,
    updatedAt: "2026-11-16 10:00:00",
  },
  {
    id: "MED-0001",
    name: "医学影像导入样例",
    type: "image",
    owner: "示例商户 B",
    sampleCount: 1,
    updatedAt: "2026-11-15 10:00:00",
  },
  {
    id: "MISC-0001",
    name: "传感器历史归档",
    type: "other",
    owner: "示例商户 A",
    sampleCount: 1,
    updatedAt: "2026-11-14 10:00:00",
  },
];

/** 返回独立的目录示例快照，供当前设计页使用，不发起网络请求。 */
export function getDatasetCatalogMock(): DatasetCatalogRecord[] {
  return catalogMock.map((record) => ({ ...record }));
}
