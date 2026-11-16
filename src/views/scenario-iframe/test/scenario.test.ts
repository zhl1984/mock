import { describe, expect, it, vi } from "vitest";
import {
  initScenarioMessageHandler,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
} from "./embodied/scenario.js";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";

describe("module-owned scenario client", () => {
  it("uses one SDK client for callbacks, API initialization and annotation operations", async () => {
    const callback = vi.fn();
    const client = initScenarioMessageHandler(
      { onStateChange: callback },
      { taskId: "1", itemId: "2" },
    );
    vi.spyOn(client, "post").mockReturnValue(undefined);
    expect(client).toBeInstanceOf(ScenarioMessageClient);
    const sync = vi
      .spyOn(client, "syncAnnotations")
      .mockImplementation(() => {});
    const annotation = { annotationId: "a" };
    onAddAnnotation(annotation);
    onUpdateAnnotation(annotation);
    onRemoveAnnotation(annotation);
    expect(sync.mock.calls.map(([data]) => data)).toEqual([
      { action: "add", annotation },
      { action: "update", annotation },
      { action: "delete", annotation },
    ]);
    client.destroy();
    vi.restoreAllMocks();
  });
});
