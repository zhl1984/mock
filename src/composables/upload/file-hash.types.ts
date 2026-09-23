export type FileHashRequest =
  | {
      type: "start";
      taskId: string;
      requestId: string;
      file: File;
    }
  | {
      type: "cancel";
      taskId: string;
      requestId: string;
    };

export type FileHashResponse =
  | {
      type: "progress";
      taskId: string;
      requestId: string;
      loaded: number;
      total: number;
      percent: number;
    }
  | {
      type: "completed";
      taskId: string;
      requestId: string;
      sha256: string;
    }
  | {
      type: "cancelled";
      taskId: string;
      requestId: string;
    }
  | {
      type: "error";
      taskId: string;
      requestId: string;
      message: string;
    };

export type FileHashProgress = {
  loaded: number;
  total: number;
  percent: number;
};
