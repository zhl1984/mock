import { afterEach, describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";
import { createWorkbenchSession } from "./session";

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});
describe("workbench SDK lifecycle", () => {
  it("keeps one registered iframe per node and releases it on close", () => {
    const client = new ScenarioMessageClient({ log: false });
    const session = createWorkbenchSession(client, "embodied", {
      taskId: "1",
      itemId: "2",
      mode: "annotation",
    });
    const panel = {
      id: "global",
      layoutId: "global-label-panel",
      platformType: "label" as const,
      width: 320,
      createBy: "init" as const,
    };
    const container = document.createElement("div");
    document.body.append(container);
    const first = session.open(panel, container);
    expect(session.open(panel, container)).toBe(first);
    expect(client.getRecipients("platform")).toHaveLength(1);
    session.close(panel.id);
    expect(client.getRecipients("platform")).toHaveLength(0);
    expect(session.open(panel, container)).not.toBe(first);
    session.destroy();
    expect(client.getRecipients("platform")).toHaveLength(0);
  });
});
