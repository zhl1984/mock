import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { parseAnnotationConfig } from "../annotationConfig";
import {
  openWorkspaceDatabase,
  loadAllTasks,
  saveTask,
} from "../persistence/workspaceRepository";
import {
  SaveCoordinator,
  type SaveState,
} from "../persistence/saveCoordinator";
import { exportAnnotationDocument } from "../io/annotationDocument";
import type { TaskSnapshot } from "../domain/model";

/**
 * 任务集合始终整体替换，领域函数收到普通对象而非Vue Proxy。
 * 一个任务一个串行保存协调器，切任务不会互相覆盖dirty或revision。
 * 数据库读取失败不初始化覆盖旧库，页面保持可导出内存草稿。
 */
export function useTaskWorkspace() {
  const { t } = useI18n();
  const tasks = shallowRef<TaskSnapshot[]>([]);
  const taskId = ref("");
  const ready = ref(false);
  const storageFailed = ref(false);
  const statusTick = ref(0);
  const states = new Map<string, SaveState>();
  const savers = new Map<
    string,
    SaveCoordinator<{ revision: number; data: TaskSnapshot }>
  >();
  const writeLifetime = new AbortController();
  const savedAt = ref("");
  let database: IDBDatabase | undefined;
  let disposed = false;
  const task = computed(() =>
    tasks.value.find((item) => item.task.id === taskId.value),
  );
  const saveState = computed(() => {
    void statusTick.value;
    return states.get(taskId.value) ?? "saved";
  });
  const dirty = computed(() => {
    void statusTick.value;
    return [...savers.values()].some((saver) => saver.dirty);
  });

  /** 保存回调取最新普通快照，旧写入成功只更新它对应的成功副本。 */
  function attach(snapshot: TaskSnapshot, savedRevision: number): void {
    const id = snapshot.task.id;
    const saver = new SaveCoordinator(
      {
        snapshot: () => {
          const data = tasks.value.find((item) => item.task.id === id)!;
          return { revision: data.task.revision, data };
        },
        write: async (value, expected) => {
          await writeSnapshot(value.data, expected);
        },
        onState: (state, error) => {
          states.set(id, state);
          statusTick.value++;
          if (state === "failed")
            message.error(
              t("embodiedWorkspace.saveErrorDetail", {
                detail: error instanceof Error ? error.message : String(error),
              }),
            );
        },
      },
      savedRevision,
    );
    savers.set(id, saver);
    states.set(id, savedRevision < snapshot.task.revision ? "dirty" : "saved");
  }

  /** 写入的最后一道边界：关闭/放弃取消排队锁和未提交事务。 */
  async function writeSnapshot(
    value: TaskSnapshot,
    expected: number,
  ): Promise<void> {
    if (disposed) throw new Error("Workspace closed");
    if (!database) database = await openWorkspaceDatabase();
    const write = () =>
      saveTask(database!, value, expected, writeLifetime.signal);
    if (navigator.locks)
      await navigator.locks.request(
        `dei-task:${value.task.id}`,
        { signal: writeLifetime.signal },
        write,
      );
    else await write();
    savedAt.value = new Date().toLocaleTimeString();
  }

  /** 回导先提交独立快照，失败时旧页面、历史和媒体关联完全保留。 */
  async function importSnapshot(snapshot: TaskSnapshot): Promise<void> {
    const id = snapshot.task.id;
    const previous = savers.get(id);
    if (previous && !(await previous.flush()))
      throw new Error(t("embodiedWorkspace.importNeedsSave"));
    const next = structuredClone(snapshot);
    const expected = previous?.savedRevision ?? -1;
    next.task.revision = expected + 1;
    await writeSnapshot(next, expected);
    previous?.dispose();
    tasks.value = tasks.value.some((item) => item.task.id === id)
      ? tasks.value.map((item) => (item.task.id === id ? next : item))
      : [...tasks.value, next];
    attach(next, next.task.revision);
    statusTick.value++;
  }

  /** 新任务不生成任何演示Episode；默认配置只是可替换的枚举示例。 */
  function createTask(): TaskSnapshot {
    const snapshot: TaskSnapshot = {
      task: {
        id: crypto.randomUUID(),
        name: "",
        description: "",
        config: parseAnnotationConfig({
          actionNames: [
            { value: "Other", label: t("embodiedWorkspace.labels.Other") },
          ],
          targetClasses: [
            {
              value: "Object",
              label: t("embodiedWorkspace.defaultTargetClass"),
            },
          ],
        }),
        configRevision: 0,
        episodeIds: [],
        revision: 0,
      },
      episodes: [],
    };
    tasks.value = [...tasks.value, snapshot];
    taskId.value = snapshot.task.id;
    attach(snapshot, -1);
    savers.get(taskId.value)!.changed();
    return snapshot;
  }

  /** 所有业务命令递增持久化版本；撤销只恢复标注，不倒退该版本。 */
  function replace(snapshot: TaskSnapshot, immediate = false): void {
    const previous = tasks.value.find(
      (item) => item.task.id === snapshot.task.id,
    );
    const value = structuredClone(snapshot);
    value.task.revision = previous ? previous.task.revision + 1 : 0;
    tasks.value = previous
      ? tasks.value.map((item) =>
          item.task.id === value.task.id ? value : item,
        )
      : [...tasks.value, value];
    if (!savers.has(value.task.id)) attach(value, -1);
    savers.get(value.task.id)!.changed();
    if (immediate) void savers.get(value.task.id)!.flush();
  }

  /** 保存所有dirty任务，确保路由离开不会只保存当前Episode。 */
  async function flush(): Promise<boolean> {
    const results = await Promise.all(
      [...savers.values()].map((saver) => saver.flush()),
    );
    statusTick.value++;
    return results.every(Boolean);
  }

  /** 显式放弃停止排队写入；组件销毁后从数据库恢复最后成功快照。 */
  function dispose(): void {
    disposed = true;
    savers.forEach((saver) => saver.dispose());
    writeLifetime.abort();
    database?.close();
  }

  onMounted(async () => {
    try {
      database = await openWorkspaceDatabase();
      const restored = await loadAllTasks(database);
      if (disposed) {
        database.close();
        return;
      }
      for (const value of restored) {
        // 契约校验失败时保留原库，不将损坏数据当成空任务覆盖。
        value.episodes = value.episodes.map(
          (episode) => exportAnnotationDocument(value, episode.id).episode,
        );
      }
      tasks.value = restored;
      restored.forEach((value) => {
        attach(value, value.task.revision);
      });
      taskId.value = restored[0]?.task.id ?? "";
      if (!restored.length) createTask();
    } catch (error) {
      storageFailed.value = true;
      message.error(
        t("embodiedWorkspace.restoreErrorDetail", {
          detail: error instanceof Error ? error.message : String(error),
        }),
      );
    } finally {
      ready.value = true;
    }
  });
  onBeforeUnmount(dispose);
  return {
    tasks,
    taskId,
    task,
    ready,
    dirty,
    saveState,
    savedAt,
    storageFailed,
    replace,
    createTask,
    importSnapshot,
    flush,
    dispose,
  };
}
