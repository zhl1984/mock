import { onBeforeUnmount, shallowRef } from "vue";
import { MediaClient } from "../media/mediaClient";
import { mediaFingerprint } from "../media/mediaFingerprint";
import { assertMediaAssociation } from "../media/association";
import type { IndexedVideo } from "../media/mp4Adapter";
import type { AnnotationEpisode } from "../domain/model";

export interface MediaSession {
  client: MediaClient;
  video: IndexedVideo;
  url: string;
  file: File;
}
/** 只在页面会话持有原视频，资源释放与标注持久化完全分离。 */
export function useMediaLibrary() {
  const sessions = shallowRef(new Map<string, MediaSession>());
  let disposed = false;
  const pending = new Set<MediaClient>();
  /** 解析且实际解码首帧成功后才建立可标注Episode，不降级为近似帧。 */
  async function prepare(
    file: File,
    taskId: string,
  ): Promise<{ episode: AnnotationEpisode; session: MediaSession }> {
    const client = new MediaClient();
    pending.add(client);
    try {
      const video = await client.open(file);
      const bitmap = await client.seek(0);
      bitmap.close();
      const fingerprint = await mediaFingerprint(file);
      if (disposed) throw new Error("Media session closed");
      const episode: AnnotationEpisode = {
        id: crypto.randomUUID(),
        taskId,
        name: file.name,
        clips: [],
        media: {
          fileName: file.name,
          size: file.size,
          lastModified: file.lastModified,
          fingerprintAlgorithm: "chunked-sha256-v1",
          fingerprint,
          width: video.width,
          height: video.height,
          codec: video.codec,
          frameTable: video.table,
        },
      };
      return {
        episode,
        session: { client, video, file, url: URL.createObjectURL(file) },
      };
    } catch (error) {
      client.dispose();
      throw error;
    } finally {
      pending.delete(client);
    }
  }
  /** 替换仅在真实内容和索引通过校验后应用，失败仍保留原会话。 */
  async function associate(
    file: File,
    episode: AnnotationEpisode,
  ): Promise<void> {
    const value = await prepare(file, episode.taskId);
    try {
      assertMediaAssociation(episode.media, value.episode.media);
    } catch (error) {
      value.session.client.dispose();
      URL.revokeObjectURL(value.session.url);
      throw error;
    }
    attach(episode.id, value.session);
  }
  /** 释放同ID旧资源后整体替换Map，使界面能够观察到关联状态。 */
  function attach(id: string, session: MediaSession): void {
    remove(id);
    sessions.value = new Map(sessions.value).set(id, session);
  }
  /** 删除会话不删除标注；回导替换后必须重新关联媒体。 */
  function remove(id: string): void {
    const previous = sessions.value.get(id);
    if (previous) {
      previous.client.dispose();
      URL.revokeObjectURL(previous.url);
    }
    const next = new Map(sessions.value);
    next.delete(id);
    sessions.value = next;
  }
  onBeforeUnmount(() => {
    disposed = true;
    pending.forEach((client) => client.dispose());
    sessions.value.forEach((session) => {
      session.client.dispose();
      URL.revokeObjectURL(session.url);
    });
  });
  return { sessions, prepare, attach, associate, remove };
}
