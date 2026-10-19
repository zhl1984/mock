import { onBeforeUnmount, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { EmbodiedEpisodeMvp } from "../types";

/** 仅为当前页面持有视频 URL；离开时释放，避免长视频占用累积。 */
export function useLocalVideoImport(
  add: (episode: EmbodiedEpisodeMvp) => void,
  select: (index: number) => void,
  count: () => number,
) {
  const { t } = useI18n();
  const importing = ref(false);
  const input = ref<HTMLInputElement | null>(null);
  const urls = new Set<string>();
  let disposed = false;
  let cancelPending: (() => void) | undefined;

  /** 原生多文件选择器保留浏览器文件权限边界。 */
  function openImport(): void {
    input.value?.click();
  }

  /** 解码元数据验证可播放性；超时和损坏文件不会阻塞整批导入。 */
  function readVideo(
    url: string,
  ): Promise<{ duration: number; resolution: string }> {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      const timer = window.setTimeout(fail, 15000);
      function cleanup(): void {
        clearTimeout(timer);
        video.onloadeddata = null;
        video.onerror = null;
        video.removeAttribute("src");
        video.load();
        cancelPending = undefined;
      }
      /** 错误或卸载均释放解码器。 */
      function fail(): void {
        cleanup();
        reject(new Error("Unsupported video"));
      }
      video.onloadeddata = () => {
        if (
          !Number.isFinite(video.duration) ||
          video.duration <= 0 ||
          !video.videoWidth
        ) {
          fail();
          return;
        }
        const result = {
          duration: video.duration,
          resolution: `${video.videoWidth} × ${video.videoHeight}`,
        };
        cleanup();
        resolve(result);
      };
      video.onerror = fail;
      video.preload = "auto";
      video.muted = true;
      cancelPending = fail;
      video.src = url;
    });
  }

  /** 顺序验证文件，部分失败时保留其他成功导入的视频。 */
  async function handleFiles(event: Event): Promise<void> {
    const target = event.target as HTMLInputElement;
    const files = Array.from(target.files ?? []);
    target.value = "";
    if (!files.length || importing.value) return;
    importing.value = true;
    const first = count();
    let success = 0;
    for (const file of files) {
      if (disposed) break;
      const url = URL.createObjectURL(file);
      urls.add(url);
      try {
        const metadata = await readVideo(url);
        if (disposed) break;
        add({
          id: `EP-LOCAL-${crypto.randomUUID()}`,
          episodeName: file.name,
          taskName: file.name,
          taskDescription: "",
          ...metadata,
          fps: 30,
          status: "pending",
          completedClips: 0,
          totalClips: 0,
          videoUrl: url,
        });
        success++;
      } catch {
        URL.revokeObjectURL(url);
        urls.delete(url);
        if (!disposed)
          message.error(
            t("embodiedWorkspace.importFailed", { name: file.name }),
          );
      }
    }
    if (!disposed && success) {
      select(first);
      message.success(
        t("embodiedWorkspace.importSuccess", { count: success }),
        8,
      );
    }
    importing.value = false;
  }
  onBeforeUnmount(() => {
    disposed = true;
    cancelPending?.();
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls.clear();
  });
  return { input, importing, openImport, handleFiles };
}
