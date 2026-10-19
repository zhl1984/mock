import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import type { MediaSession } from "./useMediaLibrary";
import { MediaClient } from "../media/mediaClient";
import { frameAtSeconds } from "../domain/frames";

/** 时间轴预览只使用当前原视频；独立解码器不打断播放器精确寻帧。 */
export function useMediaThumbnails(session: Ref<MediaSession | undefined>) {
  const thumbnails = ref<string[]>([]);
  const failed = ref(false);
  const aspectRatio = ref(16 / 9);
  let generation = 0;
  let client: MediaClient | undefined;
  /** 切换Episode立即释放旧预览和解码器，不把旧媒体图像带入新任务。 */
  function clear(): void {
    generation++;
    client?.dispose();
    client = undefined;
    thumbnails.value.forEach((url) => URL.revokeObjectURL(url));
    thumbnails.value = [];
    failed.value = false;
  }
  /** 固定12张低分辨率预览，时间位置由源PTS映射，不持久化视频图像。 */
  async function generate(value?: MediaSession): Promise<void> {
    clear();
    if (!value) return;
    const token = generation;
    const decoder = new MediaClient();
    client = decoder;
    try {
      const media = await decoder.open(value.file);
      const last = media.table.frames.at(-1)!;
      const end = last.ptsTicks / media.table.timescale;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Thumbnail canvas unavailable");
      for (let index = 0; index < 12; index++) {
        if (token !== generation) return;
        const bitmap = await decoder.seek(
          frameAtSeconds(media.table, (end * index) / 11),
        );
        try {
          // 解码位图是实际呈现画幅，不能用可能不同的容器尺寸拉伸它。
          canvas.width = 160;
          canvas.height = Math.max(
            1,
            Math.round((160 * bitmap.height) / bitmap.width),
          );
          aspectRatio.value = canvas.width / canvas.height;
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        } finally {
          bitmap.close();
        }
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.7),
        );
        // 异步编码结束时再次检查，避免切换后泄漏新建URL。
        if (token !== generation) return;
        if (!blob) throw new Error("Thumbnail encoding failed");
        thumbnails.value.push(URL.createObjectURL(blob));
      }
    } catch (error) {
      // 预览失败不影响标注；明确保留空态，不回退到演示素材。
      if (
        token === generation &&
        !(error instanceof DOMException && error.name === "AbortError")
      )
        failed.value = true;
    } finally {
      decoder.dispose();
      if (client === decoder) client = undefined;
    }
  }
  watch(
    session,
    (value) => {
      void generate(value);
    },
    { immediate: true },
  );
  onBeforeUnmount(clear);
  return { thumbnails, failed, aspectRatio };
}
