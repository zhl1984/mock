export type SaveState = "dirty" | "saving" | "saved" | "failed";
interface Revisioned {
  revision: number;
}
interface SaveOptions<T extends Revisioned> {
  snapshot: () => T;
  write: (snapshot: T, expectedRevision: number) => Promise<void>;
  onState: (state: SaveState, error?: unknown) => void;
}

/**
 * 串行写入固定快照；数据库成功后才推进 savedRevision。
 * snapshot 回调须返回普通可克隆数据，write 必须在事务 complete 后 resolve。
 * revision 来自工作台单调递增命令计数，不随撤销恢复旧持久化版本。
 */
export class SaveCoordinator<T extends Revisioned> {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> | undefined;
  private disposed = false;
  private generation = 0;
  savedRevision: number;

  constructor(
    private options: SaveOptions<T>,
    initialRevision: number,
  ) {
    this.savedRevision = initialRevision;
  }

  get dirty(): boolean {
    return this.options.snapshot().revision !== this.savedRevision;
  }

  /** 每次有效编辑重新计时；拖动结束由调用方直接 flush。 */
  changed(): void {
    if (this.disposed) return;
    this.generation++;
    clearTimeout(this.timer);
    this.options.onState("dirty");
    this.timer = setTimeout(() => {
      void this.flush();
    }, 1000);
  }

  /** 手动保存与切换等待同一个串行任务，失败保留最新内存快照。 */
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.disposed) return Promise.resolve(false);
    if (this.running) return this.running;
    this.running = this.drain().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  /** 延迟事务期间有新编辑时继续写最新版，不能让旧成功清掉 dirty。 */
  private async drain(): Promise<boolean> {
    while (!this.disposed && this.dirty) {
      const snapshot = structuredClone(this.options.snapshot());
      const generation = this.generation;
      this.options.onState("saving");
      try {
        await this.options.write(snapshot, this.savedRevision);
        this.savedRevision = snapshot.revision;
        if (!this.disposed)
          this.options.onState(this.dirty ? "dirty" : "saved");
      } catch (error) {
        if (!this.disposed) this.options.onState("failed", error);
        // 失败不无限重试；新编辑或显式重试才能再次提交。
        return false;
      }
      if (generation !== this.generation) clearTimeout(this.timer);
    }
    return !this.disposed;
  }

  /** 路由已处理保存/放弃后释放计时器，不在卸载后再次写入。 */
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
  }
}
