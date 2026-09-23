import type {
  DatasetUploadRecord,
  DatasetUploadSessionSummary,
} from "@/api/dataset";

export type UploadTaskStatus =
  | "queued"
  | "uploading"
  | "waitingNetwork"
  | "recovering"
  | "paused"
  | "completing"
  | "starting"
  | "ready"
  | "cancelled"
  | "failed";

export type UploadTask = {
  bytesTotal: number;
  bytesUploaded: number;
  canCancel: boolean;
  canDelete: boolean;
  datasetId: number;
  datasetName: string;
  error?: string;
  fileName: string;
  finishedAt?: string;
  id: string;
  importId: number;
  percent: number | null;
  progressAvailable: boolean;
  status: UploadTaskStatus;
  submittedAt: string;
};

export type DatasetUploadRegistration = {
  datasetId: number;
  datasetName: string;
  file: File;
  importId: number;
  session: DatasetUploadSessionSummary;
};

export type LocalUploadRuntime = DatasetUploadRegistration & {
  error?: string;
  failureStage?: "start" | "upload";
  fileId: string;
  statusOverride?: UploadTaskStatus;
  submittedAt: string;
};

export type UploadTaskSource =
  | { kind: "local"; runtime: LocalUploadRuntime }
  | { kind: "server"; record: DatasetUploadRecord };
