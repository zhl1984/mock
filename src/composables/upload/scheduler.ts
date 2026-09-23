export type UploadJob = {
  importId: number;
  run: () => Promise<void>;
};

/** 遵守后端较低限制，同时将单文件分片并发封顶为产品上限。 */
export function resolvePartUploadConcurrency(
  serverConcurrency: number,
  maximum: number,
): number {
  return Math.min(Math.max(1, maximum), Math.max(1, serverConcurrency));
}

/** 创建先进先出的文件级调度器，并严格限制同时运行的文件数量。 */
export function createUploadScheduler(concurrency: number) {
  const limit = Math.max(1, concurrency);
  const activeIds = new Set<number>();
  const pendingJobs: UploadJob[] = [];

  /** 有可用文件槽时按提交顺序启动任务，结束后自动补位。 */
  function drain(): void {
    while (activeIds.size < limit && pendingJobs.length > 0) {
      const job = pendingJobs.shift();
      if (!job) return;
      activeIds.add(job.importId);
      void job
        .run()
        .catch(() => undefined)
        .finally(() => {
          activeIds.delete(job.importId);
          drain();
        });
    }
  }

  /** 同一导入任务只允许存在于活动集合或等待队列中的一个位置。 */
  function enqueue(job: UploadJob): boolean {
    if (
      activeIds.has(job.importId) ||
      pendingJobs.some(({ importId }) => importId === job.importId)
    )
      return false;
    pendingJobs.push(job);
    drain();
    return true;
  }

  /** 移除尚未开始的任务；活动任务由调用方通过 Uppy 中止。 */
  function removePending(importId: number): boolean {
    const index = pendingJobs.findIndex((job) => job.importId === importId);
    if (index < 0) return false;
    pendingJobs.splice(index, 1);
    return true;
  }

  return {
    activeIds,
    enqueue,
    pendingJobs,
    removePending,
  };
}
