const DEFAULT_JITTER_RATIO = 0.3;

/** 根据基础延迟生成对称随机抖动，降低多个上传任务同时重试的概率。 */
export function getJitteredDelay(
  baseDelay: number,
  randomValue = Math.random(),
  ratio = DEFAULT_JITTER_RATIO,
): number {
  const normalizedRandom = Math.min(1, Math.max(0, randomValue));
  const normalizedRatio = Math.min(1, Math.max(0, ratio));
  const factor = 1 - normalizedRatio + normalizedRandom * normalizedRatio * 2;
  return Math.max(0, Math.round(baseDelay * factor));
}

/** 以固定工作槽执行异步任务，避免网络恢复时同时请求全部上传会话。 */
export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const workerCount = Math.min(items.length, Math.max(1, concurrency));
  let nextIndex = 0;

  /** 单个工作槽顺序领取任务，索引只在同步区间递增，不会重复消费。 */
  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}
