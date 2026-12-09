import { describe, expect, it } from "vitest";
import {
  buildDatasetImportInput,
  buildDatasetObjectImportInput,
  buildDatasetPreparationKey,
  type DatasetImportValues,
} from "./create-dataset";

describe("数据集多模态标注设置", () => {
  it.each([true, false])("两种导入方式提交开关值 %s", (enabled) => {
    const values: DatasetImportValues = {
      name: "数据集",
      description: "",
      dataType: "IMAGE_2D",
      dataFormat: "COCO",
      sceneIds: [],
      autoGenerateVectors: false,
      autoMultimodalLabeling: enabled,
      promptTemplateId: 12,
    };
    const file = new File(["test"], "dataset.zip");
    expect(buildDatasetImportInput(values, file, "id", "hash")).toHaveProperty(
      "autoMultimodalLabeling",
      enabled,
    );
    expect(
      buildDatasetObjectImportInput(values, "datasets/dataset.zip", "id"),
    ).toHaveProperty("autoMultimodalLabeling", enabled);
    const browserInput = buildDatasetImportInput(values, file, "id", "hash");
    const objectInput = buildDatasetObjectImportInput(
      values,
      "datasets/dataset.zip",
      "id",
    );
    if (enabled) {
      expect(browserInput.promptTemplateId).toBe(12);
      expect(objectInput.promptTemplateId).toBe(12);
      expect(buildDatasetPreparationKey(values, file)).not.toBe(
        buildDatasetPreparationKey(
          { ...values, promptTemplateId: undefined },
          file,
        ),
      );
    } else {
      expect(browserInput).not.toHaveProperty("promptTemplateId");
      expect(objectInput).not.toHaveProperty("promptTemplateId");
      expect(buildDatasetPreparationKey(values, file)).toBe(
        buildDatasetPreparationKey(
          { ...values, promptTemplateId: undefined },
          file,
        ),
      );
    }
    expect(buildDatasetPreparationKey(values, file)).not.toBe(
      buildDatasetPreparationKey(
        { ...values, autoMultimodalLabeling: !enabled },
        file,
      ),
    );
  });
});
