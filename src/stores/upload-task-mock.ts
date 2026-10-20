import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { readUploadTaskMock, saveUploadTaskMock } from "@/api/upload-task-mock";

/** 上传任务状态，与设计稿上传任务栏的状态集合一致。 */
export type UploadTaskStatus =
  | "pending"
  | "uploading"
  | "completed"
  | "upload_failed"
  | "cancelled";

/** 上传任务所处阶段，用于任务卡片上的阶段文案。 */
export type UploadTaskStage = "waiting" | "uploading" | "done" | "cancelled";

export interface UploadTaskItem {
  key: string;
  datasetName: string;
  fileName: string;
  status: UploadTaskStatus;
  stage: UploadTaskStage;
  progress: number;
  createdAt: string;
  updatedAt: string;
  errorMessage?: string;
}

/**
 * 设计稿演示用 Mock 种子数据，覆盖上传任务栏的全部状态与可操作项。
 * TODO: 数据集导入任务的后端接口就绪后，用真实任务数据替换本 Store。
 */
const SEED_TASKS: UploadTaskItem[] = [
  {
    key: "mock-task-uploading",
    datasetName: "nuScenes 连续帧批次 0421",
    fileName: "nuscenes_batch_0421.zip",
    status: "uploading",
    stage: "uploading",
    progress: 45,
    createdAt: "2026-09-19 09:12",
    updatedAt: "2026-09-19 09:12",
  },
  {
    key: "mock-task-pending",
    datasetName: "甲状腺超声批次 A",
    fileName: "thyroid_ultrasound_a.tar",
    status: "pending",
    stage: "waiting",
    progress: 0,
    createdAt: "2026-09-19 09:08",
    updatedAt: "2026-09-19 09:08",
  },
  {
    key: "mock-task-completed",
    datasetName: "点云清洗数据批次 03",
    fileName: "pointcloud_clean_03.zip",
    status: "completed",
    stage: "done",
    progress: 100,
    createdAt: "2026-09-19 08:56",
    updatedAt: "2026-09-19 09:03",
  },
  {
    key: "mock-task-failed",
    datasetName: "膝关节 DICOM 批次 07",
    fileName: "knee_dicom_07.zip",
    status: "upload_failed",
    stage: "uploading",
    progress: 62,
    createdAt: "2026-09-19 08:41",
    updatedAt: "2026-09-19 08:47",
    errorMessage: "网络连接中断，上传失败",
  },
  {
    key: "mock-task-cancelled",
    datasetName: "车道线图像批次 11",
    fileName: "lane_images_11.csv",
    status: "cancelled",
    stage: "cancelled",
    progress: 30,
    createdAt: "2026-09-19 08:20",
    updatedAt: "2026-09-19 08:26",
  },
];

/**
 * 数据集上传任务栏的演示状态。
 * TODO: 当前为设计稿还原的 Mock 数据，仅覆盖展示与取消/删除交互，不触达后端。
 */
export const useUploadTaskMockStore = defineStore("uploadTaskMock", () => {
  const tasks = ref<UploadTaskItem[]>([]);
  const loadError = ref(false);
  const loading = ref(false);
  const saving = ref(false);

  /** 从项目文件加载任务；读取失败保留错误状态，不能以种子覆盖原文件。 */
  async function loadTasks(): Promise<void> {
    loading.value = true;
    try {
      tasks.value =
        (await readUploadTaskMock()) ?? SEED_TASKS.map((task) => ({ ...task }));
      loadError.value = false;
    } catch {
      tasks.value = [];
      loadError.value = true;
    } finally {
      loading.value = false;
    }
  }

  /** 进行中的任务数量（待上传 + 上传中），用于顶栏徽标。 */
  const activeCount = computed(
    () =>
      tasks.value.filter(
        (task) => task.status === "pending" || task.status === "uploading",
      ).length,
  );

  /** 任务排序：进行中 → 失败/已取消 → 已完成，组内按提交时间倒序。 */
  const sortedTasks = computed(() => {
    const rank = (task: UploadTaskItem): number => {
      if (task.status === "pending" || task.status === "uploading") return 0;
      if (task.status === "completed") return 2;
      return 1;
    };
    return [...tasks.value].sort(
      (a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt),
    );
  });

  /** 取消进行中的上传任务；终态任务不支持取消。 */
  async function cancelTask(key: string): Promise<void> {
    if (loading.value || saving.value || loadError.value)
      throw new Error("Mock tasks not ready");
    const task = tasks.value.find((item) => item.key === key);
    if (!task || (task.status !== "pending" && task.status !== "uploading")) {
      return;
    }
    const nextTasks = tasks.value.map(
      (item): UploadTaskItem =>
        item.key === key
          ? {
              ...item,
              status: "cancelled",
              stage: "cancelled",
              updatedAt: item.createdAt,
            }
          : item,
    );
    saving.value = true;
    try {
      await saveUploadTaskMock(nextTasks);
      tasks.value = nextTasks;
    } finally {
      saving.value = false;
    }
  }

  /** 删除终态任务的记录，不影响数据集本身。 */
  async function deleteTask(key: string): Promise<void> {
    if (loading.value || saving.value) throw new Error("Mock tasks not ready");
    if (loadError.value) throw new Error("Mock tasks failed to load");
    const nextTasks = tasks.value.filter((item) => item.key !== key);
    saving.value = true;
    try {
      await saveUploadTaskMock(nextTasks);
      tasks.value = nextTasks;
    } finally {
      saving.value = false;
    }
  }

  return {
    tasks,
    loadError,
    loading,
    saving,
    activeCount,
    sortedTasks,
    loadTasks,
    cancelTask,
    deleteTask,
  };
});
