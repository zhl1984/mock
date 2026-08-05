export type Dataset = {
  id: string;
  name: string;
  code: string;
  description: string;
  type: string;
  status: string;
};

export type DatasetInput = Omit<Dataset, "id">;

export type DatasetUpdate = Partial<DatasetInput>;

// 后端接口未确定前，使用模块内存数据模拟服务端数据源。
let mockDatasets: Dataset[] = [
  {
    id: "dataset-001",
    name: "通用文本数据集",
    code: "GENERAL_TEXT",
    description: "用于文本标注流程的基础数据集。",
    type: "text",
    status: "enabled",
  },
  {
    id: "dataset-002",
    name: "图像质量数据集",
    code: "IMAGE_QUALITY",
    description: "用于图像质量检查和问题归类。",
    type: "image",
    status: "enabled",
  },
];

/** 查询全部数据集，返回副本以避免调用方直接修改 API 层数据。 */
export async function getDatasetListApi(): Promise<Dataset[]> {
  return mockDatasets.map((dataset) => ({ ...dataset }));
}

/** 新增数据集并返回创建后的完整记录。 */
export async function createDatasetApi(input: DatasetInput): Promise<Dataset> {
  const dataset: Dataset = {
    id: `dataset-${Date.now()}`,
    ...input,
  };
  mockDatasets = [...mockDatasets, dataset];
  return { ...dataset };
}

/** 修改指定数据集，不存在的记录会抛出明确错误。 */
export async function updateDatasetApi(
  id: string,
  input: DatasetUpdate,
): Promise<Dataset> {
  const index = mockDatasets.findIndex((dataset) => dataset.id === id);

  if (index < 0) {
    throw new Error(`Dataset not found: ${id}`);
  }

  const updatedDataset = { ...mockDatasets[index], ...input };
  mockDatasets = mockDatasets.map((dataset, currentIndex) =>
    currentIndex === index ? updatedDataset : dataset,
  );
  return { ...updatedDataset };
}

/** 删除指定数据集，不存在的记录会抛出明确错误。 */
export async function deleteDatasetApi(id: string): Promise<void> {
  const exists = mockDatasets.some((dataset) => dataset.id === id);

  if (!exists) {
    throw new Error(`Dataset not found: ${id}`);
  }

  mockDatasets = mockDatasets.filter((dataset) => dataset.id !== id);
}
