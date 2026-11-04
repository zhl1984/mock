import { loadEmbodiedEpisode } from "@/api/embodied-annotation-workbench";
import { embodiedEpisodeMock } from "@/api/embodied-annotation-workbench/seed";
import {
  loadEmbodiedTemplate,
  normalizeEpisodeTemplate,
} from "@/api/embodied-annotation-workbench/template";
import type {
  EpisodeSnapshot,
  WorkbenchContext,
} from "@/api/embodied-annotation-workbench/types";

/** 测试独立构造已标场景；生产工作台继续空白初始化，不回填演示答案。 */
export async function createAnnotatedTestEpisode(
  context: WorkbenchContext,
): Promise<EpisodeSnapshot> {
  const blank = await loadEmbodiedEpisode(context);
  const fixture = structuredClone(embodiedEpisodeMock);
  return normalizeEpisodeTemplate(
    {
      ...blank,
      episode: {
        ...blank.episode,
        actions: fixture.actions,
        targets: fixture.targets,
        taskDescription: fixture.taskDescription,
      },
    },
    await loadEmbodiedTemplate(context),
  );
}
