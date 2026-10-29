import { onBeforeUnmount, onMounted, type Ref } from "vue";
import {
  loadVlaTask,
  saveVlaSample,
  isVlaSample,
} from "@/api/vla-annotation-workbench";

/** 同源iframe仅负责编辑，所有业务读写由宿主API托管，保留统一mock机制。 */
export function useVlaBridge(
  iframe: Ref<HTMLIFrameElement | null>,
  context: () => { projectId: string; taskId: string },
): void {
  let writing = false;
  /** 验证实际发送窗口和来源；拒绝任意页面或无效样本借用保存桥。 */
  async function handleMessage(event: MessageEvent<unknown>): Promise<void> {
    if (
      event.origin !== window.location.origin ||
      event.source !== iframe.value?.contentWindow ||
      !event.data ||
      typeof event.data !== "object" ||
      !("type" in event.data) ||
      event.data.type !== "vla-request" ||
      !("id" in event.data) ||
      typeof event.data.id !== "string" ||
      !("operation" in event.data)
    )
      return;
    const request = event.data;
    const source = iframe.value.contentWindow;
    const { projectId, taskId } = context();
    try {
      let data: unknown;
      if (request.operation === "load")
        data = await loadVlaTask(projectId, taskId);
      else if (
        request.operation === "save" &&
        "sample" in request &&
        isVlaSample(request.sample)
      ) {
        // 同一会话并发写入不能覆盖其他样本的新结果。
        if (writing) throw new Error("保存进行中，请稍后重试");
        writing = true;
        try {
          data = await saveVlaSample(projectId, taskId, request.sample);
        } finally {
          writing = false;
        }
      } else throw new Error("不支持的工作台请求或数据无效");
      source?.postMessage(
        { type: "vla-response", id: request.id, data },
        event.origin,
      );
    } catch (error) {
      source?.postMessage(
        {
          type: "vla-response",
          id: request.id,
          error: error instanceof Error ? error.message : "VLA 数据操作失败",
        },
        event.origin,
      );
    }
  }
  onMounted(() => window.addEventListener("message", handleMessage));
  onBeforeUnmount(() => window.removeEventListener("message", handleMessage));
}
