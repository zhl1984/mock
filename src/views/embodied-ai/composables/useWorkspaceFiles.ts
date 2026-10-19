import { nextTick, ref, type ComputedRef, type Ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import type { AnnotationEpisode } from "../domain/model";
import type { useTaskWorkspace } from "./useTaskWorkspace";
import type { useMediaLibrary } from "./useMediaLibrary";
import type { useEpisodeEditor } from "./useEpisodeEditor";
import { reusableVideoEpisode } from "../domain/videoIdentity";
import { assertMediaAssociation } from "../media/association";
import { replaceTaskConfig } from "../domain/task";
import {
  exportAnnotationDocument,
  parseAnnotationDocument,
} from "../io/annotationDocument";
import { applyImport, inspectImport } from "../io/importPlan";
import {
  parseLegacyDocument,
  migrateLegacyDocument,
  type LegacyDocument,
} from "../io/legacyDocument";

/** 本地文件入口与页面导航分离；异步导入验证完整后才原子应用。 */
export function useWorkspaceFiles(
  store: ReturnType<typeof useTaskWorkspace>,
  library: ReturnType<typeof useMediaLibrary>,
  editor: ReturnType<typeof useEpisodeEditor>,
  episode: ComputedRef<AnnotationEpisode | undefined>,
  episodeId: Ref<string>,
  invalid: Ref<boolean>,
  beforeSwitch: () => Promise<boolean>,
  run: (command: () => unknown | Promise<unknown>) => void,
  confirmAction: (content: string) => Promise<boolean>,
) {
  const { t } = useI18n();
  const { task, tasks, taskId } = store;
  const importing = ref(false);
  const videoInput = ref<HTMLInputElement>(),
    configInput = ref<HTMLInputElement>(),
    jsonInput = ref<HTMLInputElement>(),
    associateInput = ref<HTMLInputElement>(),
    legacyInput = ref<HTMLInputElement>();
  const legacyPending = ref<LegacyDocument>();
  /** 每文件独立解析、实际首帧解码及指纹，失败不会回滚已成功文件。 */
  async function importVideos(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length || importing.value || !task.value) return;
    importing.value = true;
    let successes = 0,
      reused = 0,
      failures = 0,
      first = "";
    const owner = task.value.task.id;
    try {
      for (const file of files) {
        try {
          const value = await library.prepare(file, owner);
          try {
            const current = tasks.value.find((item) => item.task.id === owner);
            if (!current) throw new Error("Import task no longer exists");
            const existing = reusableVideoEpisode(
              current.episodes,
              value.episode.media,
              episodeId.value,
            );
            if (existing) {
              // 指纹匹配后仍验证帧表，保留所有标注及确认版本。
              assertMediaAssociation(existing.media, value.episode.media);
              library.attach(existing.id, value.session);
              first ||= existing.id;
              reused++;
            } else {
              const next = structuredClone(current);
              next.episodes.push(value.episode);
              next.task.episodeIds.push(value.episode.id);
              store.replace(next);
              library.attach(value.episode.id, value.session);
              first ||= value.episode.id;
              successes++;
            }
          } catch (error) {
            // 尚未交给媒体库的资源在校验/应用失败时必须释放。
            value.session.client.dispose();
            URL.revokeObjectURL(value.session.url);
            throw error;
          }
        } catch (error) {
          failures++;
          message.error(
            `${file.name}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      if (first) {
        taskId.value = owner;
        await nextTick();
        episodeId.value = first;
      }
      message.info(
        t("embodiedWorkspace.importSummary", {
          success: successes,
          reused,
          failed: failures,
        }),
      );
    } finally {
      importing.value = false;
    }
  }
  /** 新配置先完整验证，再原子作用于当前任务并清理不兼容历史。 */
  async function importConfig(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !task.value) return;
    const raw: unknown = JSON.parse(await file.text());
    const next = replaceTaskConfig(task.value, raw);
    editor.endEdit();
    store.replace(next);
    editor.clear(next.task.episodeIds);
    message.success(t("embodiedWorkspace.configAppliedV2"));
  }
  /** 下载当前内存草稿，发起下载不改变浏览器保存状态。 */
  function exportEpisode(): void {
    run(() => {
      if (!task.value || !episode.value) return;
      const payload = exportAnnotationDocument(task.value, episode.value.id);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], {
          type: "application/json;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `${episode.value.id}-annotations.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      message.success(t("embodiedWorkspace.downloadStarted"));
    });
  }
  /** 覆盖前先保护全部未保存编辑，配置冲突只提供独立导入或取消。 */
  async function importJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const raw: unknown = JSON.parse(await file.text());
    if (
      raw &&
      typeof raw === "object" &&
      "schemaVersion" in raw &&
      raw.schemaVersion === 1
    ) {
      legacyPending.value = parseLegacyDocument(raw);
      return;
    }
    const document = parseAnnotationDocument(raw);
    const existing = tasks.value.find(
      (item) => item.task.id === document.task.id,
    );
    const conflict = inspectImport(document, existing);
    let decision: "normal" | "replace" | "independent" = "normal";
    if (conflict === "task-conflict") {
      if (!(await confirmAction(t("embodiedWorkspace.independentImport"))))
        return;
      decision = "independent";
    } else if (conflict === "replace-episode") {
      if (!(await confirmAction(t("embodiedWorkspace.replaceEpisode")))) return;
      decision = "replace";
    }
    editor.endEdit();
    if (invalid.value || !(await store.flush())) {
      message.warning(t("embodiedWorkspace.importNeedsSave"));
      return;
    }
    const next = applyImport(document, existing, decision);
    await store.importSnapshot(next);
    const imported =
      decision === "independent"
        ? next.episodes[0]!
        : next.episodes.find((item) => item.id === document.episode.id)!;
    library.remove(imported.id);
    editor.clear([imported.id]);
    taskId.value = next.task.id;
    await nextTick();
    episodeId.value = imported.id;
    message.success(t("embodiedWorkspace.annotationImported"));
  }
  /** 旧格式需显式选择原视频；转换不沿用旧完成标记或猜测目标框。 */
  function openLegacyMedia(): void {
    legacyInput.value?.click();
  }
  function handleLegacyMedia(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !legacyPending.value || importing.value) return;
    const legacy = JSON.parse(
      JSON.stringify(legacyPending.value),
    ) as LegacyDocument;
    run(async () => {
      if (!(await beforeSwitch())) return;
      importing.value = true;
      try {
        const prepared = await library.prepare(file, crypto.randomUUID());
        try {
          const next = migrateLegacyDocument(legacy, prepared.episode);
          await store.importSnapshot(next);
          library.attach(next.episodes[0]!.id, prepared.session);
          taskId.value = next.task.id;
          await nextTick();
          episodeId.value = next.episodes[0]!.id;
          legacyPending.value = undefined;
          message.info(t("embodiedWorkspace.legacyReview"));
        } catch (error) {
          prepared.session.client.dispose();
          URL.revokeObjectURL(prepared.session.url);
          throw error;
        }
      } finally {
        importing.value = false;
      }
    });
  }
  /** 原视频重新关联校验完整指纹和真实帧表，失败保留草稿。 */
  async function associate(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !episode.value || importing.value) return;
    importing.value = true;
    try {
      await library.associate(file, episode.value);
      message.success(t("embodiedWorkspace.associated"));
    } finally {
      importing.value = false;
    }
  }
  function handleVideos(event: Event): void {
    run(() => importVideos(event));
  }
  function handleConfig(event: Event): void {
    if (importing.value) return;
    run(async () => {
      importing.value = true;
      try {
        await importConfig(event);
      } finally {
        importing.value = false;
      }
    });
  }
  function handleJson(event: Event): void {
    if (importing.value) return;
    run(async () => {
      importing.value = true;
      try {
        await importJson(event);
      } finally {
        importing.value = false;
      }
    });
  }
  function handleAssociate(event: Event): void {
    run(() => associate(event));
  }
  function openVideos(): void {
    videoInput.value?.click();
  }
  function openConfig(): void {
    configInput.value?.click();
  }
  function openJson(): void {
    jsonInput.value?.click();
  }
  function openAssociate(): void {
    associateInput.value?.click();
  }

  return {
    importing,
    videoInput,
    configInput,
    jsonInput,
    associateInput,
    legacyInput,
    legacyPending,
    handleVideos,
    handleConfig,
    handleJson,
    handleAssociate,
    handleLegacyMedia,
    openVideos,
    openConfig,
    openJson,
    openAssociate,
    openLegacyMedia,
    exportEpisode,
  };
}
