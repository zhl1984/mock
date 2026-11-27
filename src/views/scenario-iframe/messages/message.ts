import { generateId } from "@/utils/id";
import { openMessage } from "../../../../ui/message";
import type {
  MessageConfig,
  MessageContent,
  MessageView,
} from "../../../../ui/message";
export interface MessageOptions extends MessageConfig {
  on?: {
    confirm?: () => unknown | Promise<unknown>;
    cancel?: () => void;
    close?: () => void;
    error?: (cause: unknown) => void;
  };
}
export interface MessageHandle {
  close(): void;
  destroy(): void;
  update(props: MessageContent): void;
}
interface Packet {
  type: string;
  payload?: {
    id?: string;
    action?: string;
    props?: MessageContent;
    busy?: boolean;
  };
}
interface Platform {
  post(type: string, payload: unknown): unknown;
}

/** 本地回调与可序列化配置分离，所有权由场景另行校验。 */
export class MessageRequests {
  private entries = new Map<
    string,
    {
      on: NonNullable<MessageOptions["on"]>;
      busy: boolean;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  constructor(private client: Platform) {}
  /** 每个平台仅保留一个浮层，并返回可主动清理的句柄。 */
  open(options: MessageOptions): MessageHandle {
    this.destroy();
    // 复用公共 ID 降级逻辑，兼容原生 UUID 不可用或被宿主限制的环境。
    const id = generateId();
    const { on = {}, ...config } = options;
    const timer = setTimeout(() => {
      this.report(on, new Error("Message host timeout"));
      this.close(id);
    }, 10000);
    this.entries.set(id, { on, busy: false, timer });
    // 克隆失败时也释放请求，避免等待一个实际上没有发出的消息。
    try {
      this.client.post("MESSAGE_OPEN", { id, ...config });
    } catch (cause) {
      clearTimeout(timer);
      this.entries.delete(id);
      throw cause;
    }
    return {
      close: () => this.close(id),
      destroy: () => this.close(id),
      update: (props) => {
        if (this.entries.has(id))
          this.client.post("MESSAGE_UPDATE", { id, props });
      },
    };
  }
  /** 用户回调异常不影响其余窗口及资源释放。 */
  private report(on: NonNullable<MessageOptions["on"]>, cause: unknown) {
    try {
      if (on.error) on.error(cause);
      else console.error(cause);
    } catch (error) {
      console.error(error);
    }
  }
  /** 先删除本地请求，避免关闭消息与本地关闭互相回调。 */
  private close(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    clearTimeout(entry.timer);
    this.client.post("MESSAGE_CLOSE", { id });
    try {
      entry.on.close?.();
    } catch (cause) {
      this.report(entry.on, cause);
    }
  }
  /** 异步确认期间防重入，关闭后的结果不再更新新窗口。 */
  async receive(message: Packet) {
    const { id, action } = message.payload ?? {};
    if (!id) return;
    const entry = this.entries.get(id);
    if (!entry) return;
    if (action === "opened") {
      clearTimeout(entry.timer);
      return;
    }
    if (action === "closed" || action === "error") {
      if (action === "error")
        this.report(entry.on, new Error("Message rejected"));
      this.close(id);
      return;
    }
    if (entry.busy) return;
    if (action === "cancel") {
      try {
        entry.on.cancel?.();
      } catch (cause) {
        this.report(entry.on, cause);
      } finally {
        this.close(id);
      }
      return;
    }
    if (action !== "confirm") return;
    entry.busy = true;
    try {
      const result = await entry.on.confirm?.();
      if (result !== false) this.close(id);
    } catch (cause) {
      this.report(entry.on, cause);
    } finally {
      entry.busy = false;
      if (this.entries.has(id))
        this.client.post("MESSAGE_UPDATE", { id, busy: false });
    }
  }
  /** 平台销毁时主动关闭所有远端浮层。 */
  destroy() {
    for (const id of this.entries.keys()) this.close(id);
  }
}
interface Owner {
  element: HTMLIFrameElement;
  type: string;
}
interface Scene {
  context: { theme?: string; locale?: string };
  sendToRecipients(message: unknown, recipients: Owner[]): void;
}
/** 场景持有原生视图；不加入平台 iframe 注册表或数据收集。 */
export class MessageHost {
  private entries = new Map<string, { owner: Owner; view: MessageView }>();
  private observer: MutationObserver;
  constructor(private client: Scene) {
    this.observer = new MutationObserver(() => {
      for (const [id, entry] of this.entries)
        if (!entry.owner.element.isConnected) this.close(id);
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
  }
  /** 结果只发送到原始窗口，不按 property 类型广播。 */
  private send(owner: Owner, id: string, action: string) {
    this.client.sendToRecipients(
      {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        source: "scenario",
        target: owner.type,
        type: "MESSAGE_EVENT",
        payload: { id, action },
      },
      [owner],
    );
  }
  /** 强制销毁用于来源失效或整体清理，不等待退出动画。 */
  private close(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    entry.view.destroy();
    this.send(entry.owner, id, "closed");
  }
  /** 仅在场景已验证 origin/source 后处理内置消息。 */
  receive(message: { type: string; payload?: unknown }, owner: Owner) {
    const data = message.payload as
      | (MessageConfig & { id?: string; busy?: boolean })
      | undefined;
    if (!data || typeof data.id !== "string" || data.id.length > 100) return;
    const id = data.id;
    const previous = this.entries.get(id);
    if (message.type !== "MESSAGE_OPEN") {
      if (previous?.owner.element !== owner.element) return;
      if (message.type === "MESSAGE_CLOSE") {
        this.entries.delete(id);
        previous.view.close();
      }
      if (message.type === "MESSAGE_UPDATE")
        previous.view.update({ props: data.props, busy: data.busy });
      return;
    }
    if (
      previous ||
      !["message", "confirm", "popover"].includes(data.kind) ||
      this.entries.size >= 8
    ) {
      this.send(owner, id, "error");
      return;
    }
    for (const [key, entry] of this.entries)
      if (entry.owner.element === owner.element) this.close(key);
    const view = openMessage({
      ...data,
      ...this.client.context,
      onAction: (action) => {
        if (action === "closed") this.entries.delete(id);
        this.send(owner, id, action);
      },
    });
    this.entries.set(id, { owner, view });
    this.send(owner, id, "opened");
  }
  /** 上下文变化不依赖业务面板重新打开浮层。 */
  refresh() {
    for (const entry of this.entries.values())
      entry.view.update(this.client.context);
  }
  /** 场景销毁立即释放所有视图与观察器。 */
  destroy() {
    for (const id of this.entries.keys()) this.close(id);
    this.observer.disconnect();
  }
}
