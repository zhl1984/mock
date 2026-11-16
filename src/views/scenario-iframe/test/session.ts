import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import type {
  PanelConfig,
  WorkbenchContext,
  WorkbenchConfig,
  WorkbenchConnection,
} from "./types";
import { buildPanelUrl } from "./config";

/** 实例只由 SDK 登记和清理；页面重建会话即隔离旧样本。 */
export function createWorkbenchSession(
  client: WorkbenchConnection,
  scenarioType: string,
  context: WorkbenchContext,
  createFrame?: WorkbenchConfig["createFrame"],
) {
  const frames = new Map<string, HTMLIFrameElement>();
  let destroyed = false;
  return {
    /** 重复点击复用当前窗口，不重复注册通信端点。 */
    open(panel: PanelConfig, container: HTMLElement) {
      if (destroyed) throw new Error("Workbench session destroyed");
      const existing = frames.get(panel.id);
      if (existing) return existing;
      let frame: HTMLIFrameElement;
      // 场景自管 URL 与通信；未提供场景入口时沿用基座默认创建。
      if (createFrame) frame = createFrame(panel, container);
      else if (client instanceof ScenarioMessageClient) {
        frame = client.createIframe(
          buildPanelUrl(scenarioType, context, panel),
          {
            type: panel.platformType,
            title: panel.layoutId,
            container,
          },
        );
      } else throw new Error("Scene must provide createFrame");
      frames.set(panel.id, frame);
      return frame;
    },
    /** 关闭同时取消 SDK 中对应回执等待，而非只移除 DOM。 */
    close(id: string) {
      const frame = frames.get(id);
      if (frame) client.removeIframe(frame);
      frames.delete(id);
    },
    /** 参与者序号必须与 SDK 本轮登记顺序一致。 */
    participantIndexes(ids: string[]) {
      const recipients = client.getRecipients("platform");
      return ids.map((id) =>
        recipients.findIndex(({ element }) => element === frames.get(id)),
      );
    },
    /** 页面销毁完整释放客户端及其窗口，后续不允许重新打开。 */
    destroy() {
      if (destroyed) return;
      destroyed = true;
      client.destroy();
      frames.clear();
    },
  };
}

export type WorkbenchSession = ReturnType<typeof createWorkbenchSession>;
