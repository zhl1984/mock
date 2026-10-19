import type { ClipAnnotation } from "./model";

export interface EpisodeEdit {
  clips: ClipAnnotation[];
  selectedId: string;
  splitFrames?: number[];
}
interface HistoryEntry {
  before: EpisodeEdit;
  after: EpisodeEdit;
}

/** 历史只保存当前 Episode 的标注，不复制视频索引或持久化 revision。 */
export class EpisodeHistory {
  private undoEntries: HistoryEntry[] = [];
  private redoEntries: HistoryEntry[] = [];

  get canUndo(): boolean {
    return this.undoEntries.length > 0;
  }
  get canRedo(): boolean {
    return this.redoEntries.length > 0;
  }

  /** 调用方在拖动结束/失焦时提交一次；取消和无变化不消耗历史。 */
  record(before: EpisodeEdit, after: EpisodeEdit): boolean {
    if (JSON.stringify(before) === JSON.stringify(after)) return false;
    this.undoEntries.push(structuredClone({ before, after }));
    if (this.undoEntries.length > 50) this.undoEntries.shift();
    this.redoEntries = [];
    return true;
  }

  /** 撤销恢复原 ID 和确认版本，调用方按当前配置重算派生状态。 */
  undo(): EpisodeEdit | null {
    const entry = this.undoEntries.pop();
    if (!entry) return null;
    this.redoEntries.push(entry);
    return structuredClone(entry.before);
  }

  /** 重做不倒退任务 revision，持久化递增由工作台命令层负责。 */
  redo(): EpisodeEdit | null {
    const entry = this.redoEntries.pop();
    if (!entry) return null;
    this.undoEntries.push(entry);
    return structuredClone(entry.after);
  }

  /** 成功回导或配置替换形成历史边界；失败时不得调用。 */
  clear(): void {
    this.undoEntries = [];
    this.redoEntries = [];
  }
}
