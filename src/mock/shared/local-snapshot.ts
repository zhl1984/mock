import { compareAndSwapMockStorage, readMockStorage } from "@/api/mock-storage";
import { cloneDeep } from "@/utils/lodash";

/** Read a persisted collection or an independent copy of its initial data. */
export function createLocalSnapshot<T>(
  key: string,
  initial: T,
  validate: (value: unknown) => value is T,
) {
  async function read() {
    return (await readMockStorage(key, validate)) ?? cloneDeep(initial);
  }

  let pending: Promise<unknown> = Promise.resolve();
  /** Validate and mutate a private snapshot, then commit against its original value. */
  function update<R>(change: (draft: T) => R): Promise<R> {
    const current = pending
      .catch(() => undefined)
      .then(async () => {
        const previous = await readMockStorage(key, validate);
        const draft = cloneDeep(previous ?? initial);
        const result = change(draft);
        if (!(await compareAndSwapMockStorage(key, previous, draft)))
          throw new Error("本地数据已变更，请重试");
        return result;
      });
    pending = current;
    return current;
  }
  return { read, update };
}
