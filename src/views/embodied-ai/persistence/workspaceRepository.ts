import type {
  AnnotationEpisode,
  AnnotationTask,
  TaskSnapshot,
} from "../domain/model";

const DB_NAME = "dei-annotation-workspace";
const DB_VERSION = 1;

/**
 * 新库不删除或自动转换旧演示 localStorage；升级失败保留原库。
 * blocked 时返回可见错误；其他标签释放后若晚到成功，立即关闭连接。
 * 未来升级必须显式迁移，不能删除对象仓库来掩盖未知结构。
 */
export function openWorkspaceDatabase(
  factory: IDBFactory = indexedDB,
  databaseName = DB_NAME,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(databaseName, DB_VERSION);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("tasks", { keyPath: "id" });
      db.createObjectStore("episodes", { keyPath: "id" });
      db.createObjectStore("metadata");
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Close other workspace tabs before database upgrade"));
    };
    request.onerror = () =>
      reject(request.error ?? new Error("Cannot open workspace database"));
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

/**
 * 单事务保存共享任务与全部 Episode，并在事务内比较 revision 防旧副本覆盖。
 * expectedRevision 是调用方最后成功读取/写入的版本，不是当前编辑版本。
 * 同一数据库的读写事务串行，因此比较和写入之间没有另一事务插队。
 * ID 冲突、配额或任何请求失败均 abort，旧成功快照不被部分替换。
 * resolve 只来自 complete；单个 put 请求成功不代表整个任务已保存。
 * 当前按全任务快照写入，后续容量实测后再做按受影响记录的优化。
 */
export function saveTask(
  db: IDBDatabase,
  snapshot: TaskSnapshot,
  expectedRevision: number,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const copy = structuredClone(snapshot);
  if (
    !Number.isSafeInteger(copy.task.revision) ||
    copy.task.revision <= expectedRevision
  )
    return Promise.reject(new Error("Revision must increase"));
  const ids = copy.episodes.map((episode) => episode.id);
  if (
    new Set(ids).size !== ids.length ||
    ids.length !== copy.task.episodeIds.length ||
    copy.task.episodeIds.some((id) => !ids.includes(id)) ||
    copy.episodes.some((episode) => episode.taskId !== copy.task.id)
  )
    return Promise.reject(new Error("Invalid task episode references"));
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["tasks", "episodes", "metadata"],
      "readwrite",
    );
    const tasks = transaction.objectStore("tasks");
    const episodes = transaction.objectStore("episodes");
    let failure: Error | undefined;
    // 放弃页面时中止尚未提交的事务，close() 本身不会取消排队写入。
    const cancel = () => transaction.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    transaction.oncomplete = () => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    };
    transaction.onabort = () => {
      signal?.removeEventListener("abort", cancel);
      reject(failure ?? transaction.error ?? new Error("Local save aborted"));
    };
    const request = tasks.get(copy.task.id);
    request.onsuccess = () => {
      const previous = request.result as AnnotationTask | undefined;
      // 首次写入约定 expectedRevision=-1，已有任务必须读取后再写。
      if ((previous?.revision ?? -1) !== expectedRevision) {
        failure = new Error(
          "Workspace changed in another tab; reload before saving",
        );
        transaction.abort();
        return;
      }
      const pending = copy.episodes.map((episode) => ({
        episode,
        request: episodes.get(episode.id),
      }));
      let checked = 0;
      /** 所有 ID 归属检查通过才排入写入，禁止跨任务覆盖同名 Episode。 */
      function writeSnapshot(): void {
        tasks.put(copy.task);
        for (const episode of copy.episodes) episodes.put(episode);
        for (const id of previous?.episodeIds ?? []) {
          if (!ids.includes(id)) episodes.delete(id);
        }
        transaction.objectStore("metadata").put(copy.task.id, "lastTaskId");
      }
      if (!pending.length) writeSnapshot();
      for (const item of pending) {
        item.request.onsuccess = () => {
          const stored = item.request.result as AnnotationEpisode | undefined;
          if (stored && stored.taskId !== copy.task.id) {
            failure = new Error("Episode ID belongs to another task");
            transaction.abort();
            return;
          }
          checked++;
          if (checked === pending.length) writeSnapshot();
        };
      }
    };
  });
}

/**
 * 从同一只读事务恢复一致快照；缺失记录明确报错而非生成演示数据。
 * 读取结果仍需由调用层按当前契约校验，不能直接激活媒体编辑。
 * 对象 URL 和真实文件不在库内，恢复标注后仍处于待关联状态。
 * 按任务清单顺序发起请求，使 Episode 导入顺序保持一致。
 */
export function loadTask(
  db: IDBDatabase,
  taskId: string,
): Promise<TaskSnapshot | null> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["tasks", "episodes"], "readonly");
    const taskRequest = transaction.objectStore("tasks").get(taskId);
    let result: TaskSnapshot | null = null;
    let failure: Error | undefined;
    transaction.onabort = () =>
      reject(
        failure ?? transaction.error ?? new Error("Local restore aborted"),
      );
    transaction.oncomplete = () => resolve(result);
    taskRequest.onsuccess = () => {
      const task = taskRequest.result as AnnotationTask | undefined;
      if (!task) return;
      result = { task, episodes: [] };
      for (const id of task.episodeIds) {
        const request = transaction.objectStore("episodes").get(id);
        request.onsuccess = () => {
          const episode = request.result as AnnotationEpisode | undefined;
          if (!episode || episode.taskId !== task.id) {
            failure = new Error("Stored episode reference is invalid");
            transaction.abort();
            return;
          }
          result!.episodes.push(episode);
        };
      }
    };
  });
}

/** 恢复任务清单；每个任务再通过同一事务读取自身Episode并由调用层校验。 */
export async function loadAllTasks(db: IDBDatabase): Promise<TaskSnapshot[]> {
  const ids = await new Promise<string[]>((resolve, reject) => {
    const transaction = db.transaction("tasks", "readonly");
    const request = transaction.objectStore("tasks").getAllKeys();
    transaction.oncomplete = () => resolve(request.result.map(String));
    transaction.onabort = () => reject(transaction.error);
  });
  const values = await Promise.all(ids.map((id) => loadTask(db, id)));
  return values.filter((value): value is TaskSnapshot => value !== null);
}
