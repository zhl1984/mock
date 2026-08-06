import { describe, expect, it } from "vitest";

import { buildDatasetInput } from "./create-dataset";

describe("buildDatasetInput", () => {
  it("maps trimmed form values to the existing create API contract", () => {
    expect(
      buildDatasetInput(
        {
          name: "  城市点云  ",
          description: "  道路采集数据  ",
          type: "3d-point-cloud",
        },
        1_723_000_000_000,
      ),
    ).toEqual({
      name: "城市点云",
      code: "dataset-1723000000000",
      description: "道路采集数据",
      type: "3d-point-cloud",
      status: "enabled",
    });
  });

  it("preserves an empty optional description for DICOM datasets", () => {
    expect(
      buildDatasetInput(
        {
          name: "DICOM 数据集",
          description: "",
          type: "dicom",
        },
        100,
      ),
    ).toEqual({
      name: "DICOM 数据集",
      code: "dataset-100",
      description: "",
      type: "dicom",
      status: "enabled",
    });
  });
});
