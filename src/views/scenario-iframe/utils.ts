/** 场景与平台共享的任务上下文，不自动透传无关 URL 字段。 */
export interface ScenarioTaskParams {
  taskId?: string;
  itemId?: string;
  mode?: string;
  taskMode?: "ANNOTATION" | "QUALITY" | "REWORK" | "READONLY";
  itemMode?: "0" | "1";
  [key: string]: unknown;
}

/** 解析 query 与平台约定路径；query 优先，显式配置最后覆盖。 */
export function parseScenarioParams(
  url = window.location.href,
  overrides: ScenarioTaskParams = {},
): ScenarioTaskParams {
  const parsed = new URL(url, window.location.href);
  const params: ScenarioTaskParams = {};
  const path = parsed.pathname.match(
    /^\/scenario-iframe\/[^/]+\/([^/]+)\/([^/]+)\/?$/,
  );
  // 只识别平台固定路由，不推断外部场景的任意路径结构。
  if (path) {
    params.taskId = decodeURIComponent(path[1]!);
    params.itemId = decodeURIComponent(path[2]!);
  }
  for (const key of ["taskId", "itemId", "mode"] as const) {
    if (parsed.searchParams.has(key))
      params[key] = parsed.searchParams.get(key)!;
  }
  const taskMode = parsed.searchParams.get("taskMode");
  if (
    taskMode === "ANNOTATION" ||
    taskMode === "QUALITY" ||
    taskMode === "REWORK" ||
    taskMode === "READONLY"
  )
    params.taskMode = taskMode;
  // 缺失和非法值都保持未指定，避免空字符串被转成不可编辑状态。
  const itemMode = parsed.searchParams.get("itemMode");
  if (itemMode === "0" || itemMode === "1") params.itemMode = itemMode;
  return { ...params, ...overrides };
}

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

/** 生成场景对象的稳定唯一 ID，优先使用浏览器原生 UUID。 */
export function createObjectUuid(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `object-${Math.random().toString(36).slice(2)}`
  );
}

/**
 * 按当前标签名称生成对象名称：只统计该标签下符合「标签名+数字」的对象，取最大序号加一。
 * 没有匹配对象时从 1 开始，标签名称中的正则特殊字符会按普通文本处理。
 */
export function createObjectName(
  labelName: string,
  objects: Array<{ label: string; labelKey: number }>,
  labelId: number,
): string {
  const escapedLabel = labelName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escapedLabel}(\\d+)$`);
  const max = objects.reduce((highest, object) => {
    if (object.labelKey !== labelId) return highest;
    const match = object.label.match(pattern);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${labelName}${max + 1}`;
}

/** 开发环境分两行打印消息：首行以 Ant Design 默认品牌色区分来源，次行保留原始对象。 */
export function logPostMessage(sender: string, message: unknown): void {
  // 通信客户端也用于独立场景，不依赖平台 DOM 主题变量或引入 UI 组件库。
  const color = sender === "scenario" ? "#1677ff" : "#52c41a";
  const type =
    message !== null && typeof message === "object" && "type" in message
      ? String(message.type ?? "")
      : "";
  const receiptId =
    message !== null && typeof message === "object" && "receiptId" in message
      ? message.receiptId
      : null;
  // 动态文本通过 %s 传入，避免消息类型或地址中的 % 被解释成格式占位符。
  const logger = window.console;
  logger.info(
    `%c%s%c%s postMessage ${receiptId ? "[Promise]" : ""}`,
    `border: 1px solid ${color}; font-size: 13px; padding: 4px 10px; border-radius: 4px 0 0 4px; background-color: ${color}; color: #fff;`,
    type,
    `border: 1px solid ${color}; font-size: 13px; padding: 4px 10px; border-radius: 0 4px 4px 0; color: ${color};`,
    sender,
  );
  logger.info(message);
}
