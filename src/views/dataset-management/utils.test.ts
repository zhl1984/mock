import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { describe, expect, it } from "vitest";
import type { Dataset } from "@/api/dataset";
import {
  buildDatasetDisplayRows,
  canDeleteDataset,
  filterDatasetRows,
  getDatasetDisplayStatus,
  paginateDatasetRows,
} from "@/views/dataset-management/utils";

const statusLabels = {
  pendingUpload: "待上传",
  cancelled: "已取消",
  uploading: "上传中",
  validating: "校验中",
  processing: "处理中",
  ready: "已就绪",
  failed: "上传失败",
};

const datasets: Dataset[] = [
  {
    id: 1,
    name: "城市点云",
    dataType: "LIDAR",
    status: "SUCCESS",
    itemCount: 81,
    projectReferenceCount: 2,
    description: "道路采集",
    isDeleted: false,
    createdAt: null,
    updatedAt: null,
    importRecord: null,
  },
  {
    id: 2,
    name: "无说明",
    dataType: "DICOM",
    status: null,
    itemCount: 0,
    projectReferenceCount: 0,
    description: null,
    isDeleted: false,
    createdAt: null,
    updatedAt: null,
    importRecord: null,
  },
];

describe("dataset display utilities", () => {
  const rows = buildDatasetDisplayRows(datasets, statusLabels);
  it("copies backend summaries without synthetic fields", () => {
    expect(rows[0]).toMatchObject(datasets[0]);
    expect(rows[0].descriptionDisplay).toBe("道路采集");
    expect(rows[0]).not.toBe(datasets[0]);
  });
  it("uses a dash when the description is not filled", () => {
    expect(rows[1].descriptionDisplay).toBe(DEFAULT_EMPTY_TEXT);
  });
  it.each([
    ["城市", 1],
    ["道路", 1],
    [" dicom ", 2],
  ])("filters nullable rows with %s", (keyword, id) => {
    expect(filterDatasetRows(rows, keyword).map((row) => row.id)).toEqual([id]);
  });
  it("paginates and normalizes an invalid page", () => {
    expect(paginateDatasetRows(rows, 2, 1)).toEqual([rows[1]]);
    expect(paginateDatasetRows(rows, 0, 1)).toEqual([rows[0]]);
  });
  it("combines upload and import states in business priority order", () => {
    expect(getDatasetDisplayStatus(datasets[0])).toBe("ready");
    expect(
      getDatasetDisplayStatus({
        ...datasets[1],
        importRecord: {
          id: 2,
          datasetId: 2,
          dataFormat: "DICOM",
          sourceFileName: "dicom.zip",
          status: "WAITING_UPLOAD",
          phase: null,
          processedItemCount: 0,
          committedItemCount: 0,
          failedItemCount: 0,
          warningCount: 0,
          errorMessage: null,
          startedAt: null,
          finishedAt: null,
          createdAt: null,
          updatedAt: null,
          uploadMode: "MULTIPART",
          uploadStatus: "UPLOADING",
          uploadExpiresAt: null,
          canResume: true,
          canStart: false,
        },
      }),
    ).toBe("uploading");
  });
  it("enables deletion only for pending, cancelled and ready datasets", () => {
    expect(canDeleteDataset("pendingUpload")).toBe(true);
    expect(canDeleteDataset("cancelled")).toBe(true);
    expect(canDeleteDataset("ready")).toBe(true);
    expect(canDeleteDataset("failed")).toBe(false);
    expect(canDeleteDataset("processing")).toBe(false);
  });
});
