import { describe, expect, it, vi } from "vitest";
import {
  initScenarioMessageHandler,
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  onStateChange,
  onCurrentTimeChange,
} from "./embodied/scenario.js";
import { ScenarioMessageClient } from "@/views/scenario-iframe/messages/scenario";

describe("module-owned scenario client", () => {
  it("uses one SDK client for callbacks, API initialization and annotation operations", async () => {
    const callback = vi.fn();
    const client = initScenarioMessageHandler(
      { onStateChange: callback },
      { taskId: "1", itemId: "2" },
    );
    const post = vi.spyOn(client, "post").mockReturnValue(undefined);
    expect(client).toBeInstanceOf(ScenarioMessageClient);
    const sync = vi
      .spyOn(client, "syncAnnotations")
      .mockImplementation(() => {});
    const annotation = {
      annotationId: "a",
      annotation: {
        name: "a",
        labelAttributes: { _meta: { frameId: 1, time: 0 } },
      },
    };
    onAddAnnotation(annotation);
    onUpdateAnnotation(annotation);
    onRemoveAnnotation(annotation);
    expect(sync.mock.calls.map(([data]) => data)).toEqual([
      { action: "add", annotation },
      { action: "update", annotation },
      { action: "delete", annotation },
    ]);
    const state = { segmentId: "draft-1", segmentList: [] };
    onStateChange(state);
    onCurrentTimeChange(1.25);
    expect(post).toHaveBeenCalledWith("SCENARIO_STATE_CHANGE", state);
    expect(post).toHaveBeenCalledWith(
      "SCENARIO_CURRENT_TIME",
      { time: 1.25 },
      { target: "actionProperties" },
    );
    client.destroy();
    vi.restoreAllMocks();
  });
});
