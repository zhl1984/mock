/** 通用 postMessage 回执管理器，仅在显式传入 receiptId 时创建等待任务。 */
export class MessageReceiptManager {
  private readonly pending = new Map<
    string,
    {
      resolve: (value: unknown[] | unknown) => void;
      reject: (reason: Error) => void;
      timer: ReturnType<typeof setTimeout>;
      expected: number;
      values: unknown[];
    }
  >();

  /** 创建一个等待指定回执的 Promise。 */
  wait<T>(receiptId: string, expected = 1, timeout = 10000): Promise<T | T[]> {
    return new Promise<T | T[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(receiptId);
        reject(new Error(`Message receipt timeout: ${receiptId}`));
      }, timeout);
      this.pending.set(receiptId, {
        resolve: resolve as (value: unknown[] | unknown) => void,
        reject,
        timer,
        expected: Math.max(1, expected),
        values: [],
      });
    });
  }

  /** 使用回执 ID 完成对应 Promise，未找到任务时返回 false。 */
  resolve(receiptId: string, value: unknown): boolean {
    const pending = this.pending.get(receiptId);
    if (!pending) return false;
    pending.values.push(value);
    if (pending.values.length < pending.expected) return false;
    clearTimeout(pending.timer);
    this.pending.delete(receiptId);
    pending.resolve(
      pending.expected === 1 ? pending.values[0] : pending.values,
    );
    return true;
  }

  /** 销毁管理器并结束所有未完成请求。 */
  destroy(): void {
    this.pending.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(new Error("Message receipt manager destroyed"));
    });
    this.pending.clear();
  }
}

/** 生成带消息类型前缀的并发安全回执 ID。 */
export function createMessageReceiptId(type: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
  return `${type}-${random}`;
}

/** 开发环境打印实际发送的跨窗口消息，便于核对中继和回执链路。 */
export function logPostMessage(
  sender: string,
  targetOrigin: string,
  message: unknown,
  targetType?: string,
): void {
  if (!import.meta.env.DEV) return;
  console.info("[scenario-iframe] postMessage", {
    sender,
    targetOrigin,
    targetType,
    message,
  });
}
