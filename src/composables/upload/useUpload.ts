import { getLocalUploadQueue } from "@/api/local-upload";

/** 有未完成模拟任务时保持既有离开提示，不持久化上传数据。 */
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (getLocalUploadQueue().unfinishedCount.value === 0) return;
  event.preventDefault();
  event.returnValue = "";
}
if (typeof window !== "undefined")
  window.addEventListener("beforeunload", handleBeforeUnload);

/** 兼容已有上传组件；UI 分支只调度本地模拟任务。 */
export const useUpload = getLocalUploadQueue;
