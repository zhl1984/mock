import type { AnnotationEpisode, MediaDescriptor } from "./model";

/** 内容身份不依赖文件名和修改时间，复制或重命名不会产生新Episode。 */
export function videoIdentity(media: MediaDescriptor): string {
  return `${media.fingerprintAlgorithm}:${media.fingerprint}:${media.size}`;
}
/** 仅折叠没有标注的历史重复项；所有有标注记录都保持可访问且不改原数据。 */
export function visibleVideoEpisodes(
  episodes: AnnotationEpisode[],
): AnnotationEpisode[] {
  const groups = new Map<string, AnnotationEpisode[]>();
  for (const episode of episodes) {
    const key = videoIdentity(episode.media);
    const group = groups.get(key) ?? [];
    group.push(episode);
    groups.set(key, group);
  }
  const visible = new Set<string>();
  for (const group of groups.values()) {
    const annotated = group.filter(
      (episode) =>
        episode.clips.length > 0 || (episode.splitFrames?.length ?? 0) > 0,
    );
    for (const episode of annotated.length ? annotated : group.slice(0, 1))
      visible.add(episode.id);
  }
  return episodes.filter((episode) => visible.has(episode.id));
}
/** 重复导入优先当前有标注副本，再选其他有标注记录，最后才复用空记录。 */
export function reusableVideoEpisode(
  episodes: AnnotationEpisode[],
  media: MediaDescriptor,
  currentId: string,
): AnnotationEpisode | undefined {
  const matches = visibleVideoEpisodes(episodes).filter(
    (episode) => videoIdentity(episode.media) === videoIdentity(media),
  );
  return matches.find((episode) => episode.id === currentId) ?? matches[0];
}
