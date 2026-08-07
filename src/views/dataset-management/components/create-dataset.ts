import type { DatasetInput } from "@/api/dataset";

export type DatasetType = "3d-point-cloud" | "dicom";

export type CreateDatasetFormValues = {
  description: string;
  name: string;
  type?: DatasetType;
};

/** 将创建表单转换为现有数据集 API 所需的完整入参。 */
export function buildDatasetInput(
  values: CreateDatasetFormValues & { type: DatasetType },
  timestamp: number,
): DatasetInput {
  return {
    code: `dataset-${timestamp}`,
    description: values.description.trim(),
    name: values.name.trim(),
    status: "enabled",
    type: values.type,
  };
}
