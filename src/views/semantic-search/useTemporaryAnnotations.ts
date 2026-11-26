import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import {
  annotateSearchImage,
  type TemporaryAnnotation,
  type ImageAnnotation,
  type AnnotationSection,
} from "@/api/semantic-search/annotation";
import type { MultimodalSettings } from "@/api/semantic-search";

interface AnnotationContext {
  userId: string;
  sceneId?: number;
  searchId?: string;
  taskId?: string;
  annotationPromptVersion?: string | null;
  ids: string[];
  config?: MultimodalSettings;
}

/** 只保存当前页面内存；队列与真实重排进度独立，禁止落盘或写入业务Store。 */
export function useTemporaryAnnotations(context: () => AnnotationContext) {
  const states = shallowRef<Record<string, TemporaryAnnotation>>({});
  // Use the search snapshot's scene so changing the filter cannot enable annotation.
  const scenePrompt = computed(() => {
    const { config, sceneId, annotationPromptVersion } = context();
    return annotationPromptVersion === undefined
      ? config?.scenePrompts?.[String(sceneId)]?.trim()
      : annotationPromptVersion;
  });
  const enabled = computed(
    () => context().config?.enabled === true && !!scenePrompt.value,
  );
  let queue: string[] = [];
  let working = 0;
  const concurrency = 4;
  let disposed = false;
  let version = 0;
  let identity = "";
  let scope = "";

  /** 配置集合整体替换，图片切换或关闭详情不丢弃临时结果。 */
  function setState(id: string, value: TemporaryAnnotation) {
    states.value = { ...states.value, [id]: value };
  }

  /** 最多4个请求并行；有新过线图片立即补位，不等待整批重排结束。 */
  function pump(): void {
    if (disposed) return;
    while (queue.length && working < concurrency) {
      const id = queue.shift()!;
      const current = context();
      if (
        !enabled.value ||
        !current.userId ||
        !current.searchId ||
        !current.taskId ||
        !current.ids.includes(id)
      )
        continue;
      const token = version;
      working++;
      const previous = states.value[id]?.result;
      setState(id, { status: "running", result: previous });
      void annotateSearchImage({
        userId: current.userId,
        searchId: current.searchId,
        taskId: current.taskId,
        sampleId: id,
      })
        .then((result) => {
          if (!disposed && token === version)
            setState(id, {
              status: "done",
              result: mergeRetry(previous, result),
            });
        })
        .catch((cause: unknown) => {
          if (!disposed && token === version)
            setState(id, {
              status: "failed",
              result: previous,
              error: cause instanceof Error ? cause.message : String(cause),
            });
        })
        .finally(() => {
          working--;
          pump();
        });
    }
  }

  /** 重试仍调用完整模型，仅替换此前失败组，避免丢失已有有效内容。 */
  function mergeRetry(
    previous: ImageAnnotation | undefined,
    next: ImageAnnotation,
  ): ImageAnnotation {
    if (
      !previous ||
      previous.revision !== next.revision ||
      previous.sceneId !== next.sceneId ||
      previous.promptVersion !== next.promptVersion ||
      previous.width !== next.width ||
      previous.height !== next.height
    )
      return next;
    const result = { ...next, sectionErrors: { ...next.sectionErrors } };
    for (const key of ["objects", "caption", "tags"] as AnnotationSection[]) {
      if (!previous.sectionErrors?.[key]) {
        // Object.assign keeps the section/value pairing without broadening the public result type.
        Object.assign(result, { [key]: previous[key] });
        delete result.sectionErrors[key];
      }
    }
    return result;
  }

  /** 当前过线图片可重试失败请求或部分失败结果，成功组在请求中继续显示。 */
  function retry(id: string) {
    const current = context();
    if (
      !enabled.value ||
      !current.ids.includes(id) ||
      (states.value[id]?.status !== "failed" &&
        !(
          states.value[id]?.status === "done" &&
          Object.keys(states.value[id]?.result?.sectionErrors ?? {}).length
        ))
    )
      return;
    setState(id, { status: "waiting", result: states.value[id]?.result });
    if (!queue.includes(id)) queue.push(id);
    void pump();
  }

  watch(
    context,
    (current) => {
      const nextIdentity = JSON.stringify([
        current.userId,
        current.sceneId,
        current.config?.enabled,
        current.config?.endpoint,
        current.config?.model,
        scenePrompt.value,
      ]);
      const nextScope = `${current.searchId}:${current.taskId}`;
      // 账号或模型配置变化清空全部；新查询仅复用本页面已经成功的同模型图片。
      if (identity !== nextIdentity || scope !== nextScope) {
        version++;
        queue = [];
        states.value =
          identity !== nextIdentity
            ? {}
            : Object.fromEntries(
                Object.entries(states.value).filter(
                  ([, value]) => value.status === "done",
                ),
              );
        identity = nextIdentity;
        scope = nextScope;
      }
      const accepted = new Set(current.ids);
      queue = queue.filter((id) => accepted.has(id));
      states.value = Object.fromEntries(
        Object.entries(states.value).filter(
          ([id, value]) => value.status !== "waiting" || accepted.has(id),
        ),
      );
      if (
        !current.userId ||
        !enabled.value ||
        !current.searchId ||
        !current.taskId
      )
        return;
      for (const id of current.ids) {
        if (!states.value[id]) {
          setState(id, { status: "waiting" });
          queue.push(id);
        }
      }
      void pump();
    },
    { immediate: true, deep: true },
  );

  /** 离开或退出时清空，并禁止进行中的网络响应重新写回页面。 */
  function clear() {
    disposed = true;
    version++;
    queue = [];
    states.value = {};
  }
  onBeforeUnmount(clear);
  return { states, retry, enabled };
}
