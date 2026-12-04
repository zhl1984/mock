import { i18n } from "@/locales";
import { computed, onBeforeUnmount, ref, shallowRef, type Ref } from "vue";
import {
  startRerank,
  getRerankTask,
  pauseRerank,
  resumeRerank,
  updateRerankThreshold,
  type RerankTask,
  type SearchSnapshot,
} from "@/api/semantic-search";
import {
  listProjectPromptTemplates,
  resolveRerankAnnotationPrompt,
  type RerankAnnotationSettings,
} from "@/api/prompt-templates";
const active = new Set(["queued", "running", "pausing"]);
/** 逐图任务仅轮询真实状态；控制请求、旧页面及新查询通过版本号隔离。 */
export function useReranking(
  snapshot: Ref<SearchSnapshot | undefined>,
  selected: Ref<string[]>,
) {
  const task = shallowRef<RerankTask>();
  const error = ref("");
  const controlling = ref(false);
  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const locked = computed(
    () => controlling.value || (!!task.value && active.has(task.value.status)),
  );
  const progress = computed(() =>
    task.value
      ? Math.floor((task.value.completed / task.value.total) * 100)
      : 0,
  );
  const resultScores = computed(() =>
    Object.fromEntries(
      task.value?.results.map((r) => [r.sampleId, r.rerankScore]) ?? [],
    ),
  );
  const accepted = computed(
    () =>
      task.value?.results
        .filter(
          (r) =>
            task.value!.threshold === null ||
            r.rerankScore >= task.value!.threshold,
        )
        .map((r) => r.sampleId) ?? [],
  );
  const ids = computed(() => {
    const current = task.value;
    if (!current) return snapshot.value?.hits.map((h) => h.sampleId) ?? [];
    // 完成前不重排，未处理项保持可见；已判定低分项立即离场。
    const terminal = ["done", "partial", "failed"].includes(current.status);
    if (terminal)
      return [...current.results]
        .filter((r) => accepted.value.includes(r.sampleId))
        .sort(
          (a, b) =>
            b.rerankScore - a.rerankScore ||
            a.sampleId.localeCompare(b.sampleId),
        )
        .map((r) => r.sampleId);
    const failed = new Set(current.failures.map((f) => f.sampleId));
    return current.sampleIds.filter(
      (id) =>
        !failed.has(id) &&
        (resultScores.value[id] === undefined || accepted.value.includes(id)),
    );
  });
  /** 丢弃低分或范围外勾选，同时保存同一检索的两个阶段。 */
  function apply(next: RerankTask) {
    task.value = next;
    if (snapshot.value?.id === next.searchId)
      snapshot.value = { ...snapshot.value, rerank: next };
    selected.value = selected.value.filter((id) => ids.value.includes(id));
  }
  /** 每次只保留一个轮询，不将等待时间换算成假进度。 */
  function schedule(current: number) {
    if (timer) clearTimeout(timer);
    if (!task.value || !active.has(task.value.status) || current !== version)
      return;
    timer = setTimeout(async () => {
      const previous = task.value;
      if (!previous || current !== version) return;
      try {
        const next = await getRerankTask(previous.userId, previous.id);
        if (current !== version) return;
        apply(next);
        error.value = next.error ?? "";
      } catch (cause) {
        if (current !== version) return;
        error.value = cause instanceof Error ? cause.message : String(cause);
      }
      schedule(current);
    }, 400);
  }
  /** 重置或离开时停止显示旧任务，并协作暂停服务器，失败不冒充暂停成功。 */
  function reset() {
    version++;
    if (timer) clearTimeout(timer);
    const previous = task.value;
    task.value = undefined;
    controlling.value = false;
    error.value = "";
    if (previous && active.has(previous.status))
      void pauseRerank(previous.userId, previous.id).catch((cause) =>
        console.warn("Failed to pause previous rerank", cause),
      );
  }
  /** 开始/继续/停止请求统一防重，迟到的创建响应也会暂停后台任务。 */
  async function control(
    operation: () => Promise<RerankTask>,
    creation = false,
  ) {
    if (controlling.value) return;
    const current = version;
    controlling.value = true;
    error.value = "";
    try {
      const next = await operation();
      if (current !== version) {
        if (creation && active.has(next.status))
          void pauseRerank(next.userId, next.id).catch((cause) =>
            console.warn("Failed to pause stale rerank", cause),
          );
        return;
      }
      apply(next);
      error.value = next.error ?? "";
      schedule(current);
    } catch (cause) {
      if (current === version)
        error.value = cause instanceof Error ? cause.message : String(cause);
    } finally {
      if (current === version) controlling.value = false;
    }
  }
  /** 发送用户选择和原快照，供服务端应用已发布候选规则。 */
  async function start(
    threshold: number | null,
    limit: 20 | 50 | 100 = 50,
    annotation?: RerankAnnotationSettings,
  ) {
    if (!snapshot.value || task.value) return;
    const snap = snapshot.value;
    const explicit = selected.value.length > 0;
    const scope = explicit
      ? [...selected.value]
      : snap.hits.slice(0, limit).map((h) => h.sampleId);
    if (!scope.length) return;
    // 显式勾选优先但不静默截断；上限由真实模型批次契约约束。
    if (scope.length > 100) {
      error.value = i18n.global.t("semanticSearch.rerankSelectionLimit");
      return;
    }
    await control(async () => {
      // Only explicitly enabled configurations resolve a template for this task.
      const prompt = annotation?.enabled
        ? resolveRerankAnnotationPrompt(
            annotation,
            await listProjectPromptTemplates(),
          )
        : null;
      return startRerank(snap.userId, snap.id, scope, threshold, prompt, {
        selected: explicit,
        snapshotIds: snap.hits.map((hit) => hit.sampleId),
      });
    }, true);
  }
  /** 当前图完成后暂停，不能在模型算到一半时伪报停止。 */
  async function pause() {
    if (task.value)
      await control(() => pauseRerank(task.value!.userId, task.value!.id));
  }
  /** 继续待处理项，或单独重试失败项，保留成功图片分数。 */
  async function resume(retryFailed = false) {
    if (task.value)
      await control(() =>
        resumeRerank(task.value!.userId, task.value!.id, retryFailed),
      );
  }
  /** 门槛调整只改过滤规则，使用已经计算出的分数。 */
  async function threshold(value: number | null) {
    if (!task.value || locked.value) return;
    await control(() =>
      updateRerankThreshold(task.value!.userId, task.value!.id, value),
    );
  }
  /** 恢复历史只读取任务，不再次发起模型；若仍在运行则继续轮询。 */
  function restore(next?: RerankTask) {
    version++;
    if (timer) clearTimeout(timer);
    error.value = "";
    controlling.value = false;
    task.value = next;
    if (next) schedule(version);
  }
  onBeforeUnmount(reset);
  return {
    task,
    error,
    controlling,
    locked,
    progress,
    resultScores,
    accepted,
    ids,
    start,
    pause,
    resume,
    threshold,
    restore,
    reset,
  };
}
