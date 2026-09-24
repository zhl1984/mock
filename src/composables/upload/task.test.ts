import { describe, expect, it } from "vitest";

import type { DatasetUploadRecord } from "@/api/dataset";
import type { UploadTask } from "@/composables/upload/types";
import {
  countReadyTasks,
  countUnfinishedTasks,
  getServerUploadTaskStatus,
  mergeUploadTasks,
  projectServerUploadTask,
} from "./task";

const record: DatasetUploadRecord = {
  datasetId: 1,
  importId: 11,
  datasetName: "道路数据",
  dataType: "LIDAR",
  dataFormat: "XTREME1",
  fileName: "road.zip",
  sizeBytes: 1000,
  uploadedBytes: 420,
  uploadedPartCount: 1,
  progressPercent: 42,
  progressAvailable: true,
  submittedAt: "2026-09-15T09:18:00Z",
  updatedAt: "2026-09-15T09:20:00Z",
  uploadStatus: "UPLOADING",
  importStatus: "WAITING_UPLOAD",
  expiresAt: "2026-09-22T09:18:00Z",
  canResume: true,
  canStart: false,
  canCancel: true,
  canDelete: false,
  errorMessage: null,
};

describe("upload task projection", () => {
  it("maps service status and trusted progress", () => {
    expect(projectServerUploadTask(record)).toMatchObject({
      id: "11",
      percent: 42,
      status: "uploading",
    });
  });

  it("keeps unavailable progress distinct from zero", () => {
    expect(
      projectServerUploadTask({
        ...record,
        progressAvailable: false,
        progressPercent: null,
      }).percent,
    ).toBeNull();
  });

  it("prioritizes cancelled, failed and ready terminal states", () => {
    expect(
      getServerUploadTaskStatus({ ...record, importStatus: "CANCELLED" }),
    ).toBe("cancelled");
    expect(
      getServerUploadTaskStatus({ ...record, uploadStatus: "EXPIRED" }),
    ).toBe("failed");
    expect(
      getServerUploadTaskStatus({ ...record, uploadStatus: "COMPLETED" }),
    ).toBe("ready");
  });

  it("uses local progress for the same import and counts ready badges", () => {
    const serverTask = projectServerUploadTask(record);
    const localTask: UploadTask = {
      ...serverTask,
      percent: 100,
      status: "ready",
    };
    const tasks = mergeUploadTasks([serverTask], [localTask]);
    expect(tasks).toEqual([localTask]);
    expect(countReadyTasks(tasks)).toBe(1);
    expect(countUnfinishedTasks(tasks)).toBe(0);
  });
});
