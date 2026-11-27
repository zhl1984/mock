import html from "../../../designs/vla-workbench-v2/index.html?raw";
import { afterEach, expect, it, vi } from "vitest";
import seed from "@/mock/fixtures/vla-annotation-PJLOCAL9009-project-task-1-8332b849.json";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("两样本40帧切换保留草稿与撤销，失败保存保留输入，成功后才更新保存状态", async () => {
  window.history.replaceState(
    {},
    "",
    "/?projectId=PJLOCAL9009&taskId=project-task-1&itemId=project-sample-2",
  );
  document.body.innerHTML = html;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
  await import("../../../designs/vla-workbench-v2/app.mjs");
  const load = post.mock.calls
    .map(([data]) => data)
    .find((data) => data.type === "vla-request");
  const respond = (id: string, data?: unknown, error?: string) =>
    window.dispatchEvent(
      new MessageEvent("message", {
        source: window,
        origin: window.location.origin,
        data: { type: "vla-response", id, data, error },
      }),
    );
  respond(load.id, structuredClone(seed));
  await vi.waitFor(() =>
    expect(document.querySelector("#sample-progress")?.textContent).toContain(
      "80%",
    ),
  );
  const click = (selector: string) =>
    document.querySelector<HTMLButtonElement>(selector)!.click();
  const field = (selector: string, value: string, event = "input") => {
    const el = document.querySelector<HTMLInputElement>(selector)!;
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  click('[data-action="select-segment"][data-id="A01"]');
  const initialImage =
    document.querySelector<HTMLImageElement>("#main-image")!.src;
  vi.useFakeTimers();
  click("#play-button");
  await vi.advanceTimersByTimeAsync(599);
  expect(document.querySelector<HTMLImageElement>("#main-image")!.src).toBe(
    initialImage,
  );
  await vi.advanceTimersByTimeAsync(1);
  expect(
    document.querySelector<HTMLImageElement>("#main-image")!.src,
  ).toContain("cam-1-1.jpg");
  await vi.advanceTimersByTimeAsync(19000);
  expect(
    document.querySelector<HTMLImageElement>("#main-image")!.src,
  ).toContain("cam-1-39.jpg");
  expect(
    document.querySelector("#play-button")?.getAttribute("aria-label"),
  ).toBe("播放图像序列");
  vi.useRealTimers();
  // Changing the selected segment while playing must cancel the old frame callback.
  click('[data-action="select-segment"][data-id="A01"]');
  vi.useFakeTimers();
  click("#play-button");
  await vi.advanceTimersByTimeAsync(100);
  click('[data-action="select-segment"][data-id="A05"]');
  await vi.advanceTimersByTimeAsync(500);
  expect(
    document.querySelector<HTMLImageElement>("#main-image")!.src,
  ).toContain("cam-1-33.jpg");
  click("#play-button");
  // Disabling looping before its pending tick must advance rather than jump backwards.
  click('[data-action="select-segment"][data-id="A01"]');
  click('[data-action="frame"][data-frame="7"]');
  click('[data-action="loop"]');
  click("#play-button");
  await vi.advanceTimersByTimeAsync(100);
  click('[data-action="loop"]');
  await vi.advanceTimersByTimeAsync(500);
  expect(
    document.querySelector<HTMLImageElement>("#main-image")!.src,
  ).toContain("cam-1-8.jpg");
  click("#play-button");
  vi.useRealTimers();
  click('[data-action="select-segment"][data-id="A05"]');
  click('[data-action="step"][data-step="language"]');
  click('[data-action="step"][data-step="evidence"]');
  click('[data-action="capture-evidence"]');
  click('[data-action="save"]');
  const sceneSave = post.mock.calls
    .map(([data]) => data)
    .filter((data) => data.operation === "save")
    .slice(-1)[0];
  const { isVlaSample } = await import("@/api/vla-annotation-workbench");
  expect(isVlaSample(sceneSave.sample)).toBe(true);
  respond(sceneSave.id, sceneSave.sample);
  await vi.waitFor(() =>
    expect(document.querySelector("#save-status")?.textContent).toBe("已暂存"),
  );
  click('[data-action="step"][data-step="language"]');
  field('[data-semantic="observation"]', "草稿仍在");
  field("#sample-selector", "project-sample-1", "change");
  expect(document.querySelector("#sample-progress")?.textContent).toContain(
    "标注完成",
  );
  field("#sample-selector", "project-sample-2", "change");
  expect(
    document.querySelector<HTMLTextAreaElement>('[data-semantic="observation"]')
      ?.value,
  ).toBe("草稿仍在");
  click('[data-action="undo"]');
  expect(
    document.querySelector<HTMLTextAreaElement>('[data-semantic="observation"]')
      ?.value,
  ).toBe("");
  field('[data-semantic="observation"]', "失败后仍保留");
  click('[data-action="save"]');
  const save = post.mock.calls
    .map(([data]) => data)
    .filter((data) => data.operation === "save")
    .slice(-1)[0];
  expect(
    document.querySelector<HTMLInputElement>('[data-semantic="observation"]')
      ?.disabled,
  ).toBe(true);
  respond(save.id, undefined, "磁盘不可用");
  await vi.waitFor(() =>
    expect(document.querySelector("#toast")?.textContent).toContain("保存失败"),
  );
  expect(
    document.querySelector<HTMLTextAreaElement>('[data-semantic="observation"]')
      ?.value,
  ).toBe("失败后仍保留");
  expect(document.querySelector("#save-status")?.textContent).toContain(
    "未保存",
  );
  click('[data-action="save"]');
  const retry = post.mock.calls
    .map(([data]) => data)
    .filter((data) => data.operation === "save")
    .slice(-1)[0];
  respond(retry.id, retry.sample);
  await vi.waitFor(() =>
    expect(document.querySelector("#save-status")?.textContent).toBe("已暂存"),
  );
  // Exercise the real handlers: drawing on an image must suppress native image dragging.
  click('[data-action="step"][data-step="range"]');
  field('[data-semantic="behavior"]', "路口通行观察", "change");
  click('[data-action="draw"]');
  click('[data-action="choose-label"][data-id="vehicle"]');
  const stage = document.querySelector<HTMLElement>("#image-stage")!;
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 562.5,
  } as DOMRect);
  stage.setPointerCapture = () => {};
  const down = new MouseEvent("pointerdown", {
    bubbles: true,
    cancelable: true,
    button: 0,
    clientX: 450,
    clientY: 250,
  });
  document.querySelector("#main-image")!.dispatchEvent(down);
  expect(down.defaultPrevented).toBe(true);
  stage.dispatchEvent(
    new MouseEvent("pointermove", {
      bubbles: true,
      clientX: 550,
      clientY: 350,
    }),
  );
  stage.dispatchEvent(
    new MouseEvent("pointerup", { bubbles: true, clientX: 550, clientY: 350 }),
  );
  expect(document.querySelector("#drawer")?.textContent).toContain(
    "人工框记录",
  );
  field('[data-object-attribute="vehicle-type"]', "小轿车", "change");
  field('[data-object-attribute="visibility"]', "清晰可见", "change");
  click('[data-action="close-drawer"]');
  click('[data-action="step"][data-step="language"]');
  field('[data-semantic="observation"]', "前方车辆与道路可见。");
  field('[data-semantic="instruction"]', "持续观察，确认通行空间后再通行。");
  field('[data-semantic="reason"]', "依据当前帧车辆框及证据，不使用未来画面。");
  const kinds = ["感知问答", "预测问答", "规划问答"];
  for (const [index, kind] of kinds.entries()) {
    click('[data-action="add-qa"]');
    const card = document.querySelectorAll(".question-card")[index];
    const id =
      card.querySelector<HTMLSelectElement>("[data-qa=kind]")!.dataset.id;
    field(`[data-qa="kind"][data-id="${id}"]`, kind, "change");
    field(`[data-qa="question"][data-id="${id}"]`, `${kind}问题`);
    field(
      `[data-qa="answer"][data-id="${id}"]`,
      `${kind}答案，说明可见依据和不确定性。`,
    );
    if (index > 0) field(`[data-qa="dependsOn"][data-id="${id}"]`, "Q1");
  }
  click('[data-action="step"][data-step="review"]');
  for (const el of document.querySelectorAll<HTMLInputElement>(
    "[data-check]",
  )) {
    el.checked = true;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  click("#confirm-button");
  expect(document.querySelector("#sample-progress")?.textContent).toContain(
    "100%",
  );
  click("#submit");
  expect(document.querySelector("#modal")?.textContent).toContain(
    "提交本次标注",
  );
  click('[data-action="commit-submit"]');
  const submitted = post.mock.calls
    .map(([data]) => data)
    .filter((data) => data.operation === "save")
    .slice(-1)[0];
  expect(submitted.sample.submitted).toBe(true);
  respond(submitted.id, submitted.sample);
  await vi.waitFor(() =>
    expect(document.querySelector("#save-status")?.textContent).toBe(
      "已提交审核",
    ),
  );
  field("#sample-selector", "project-sample-1", "change");
  expect(document.querySelector("#sample-progress")?.textContent).toContain(
    "标注完成",
  );
  expect(document.querySelector<HTMLButtonElement>("#submit")?.disabled).toBe(
    false,
  );
  // Playback can cross segments, but unlink still removes this segment's object overlay.
  const firstBox = document.querySelector<HTMLButtonElement>(".object-box");
  expect(firstBox).not.toBeNull();
  const visibleId = firstBox!.dataset.id;
  click(`[data-action="unlink"][data-id="${visibleId}"]`);
  expect(
    document.querySelector(`.object-box[data-id="${visibleId}"]`),
  ).toBeNull();
  click('[data-action="undo"]');
  expect(
    document.querySelector(`.object-box[data-id="${visibleId}"]`),
  ).not.toBeNull();
  // Verify the actual export control creates a JSON file with source, graph and draft checks.
  let exportedBlob: Blob | undefined;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL(blob: Blob): string {
        exportedBlob = blob;
        return "blob:vla-export";
      }
      static revokeObjectURL(): void {}
    },
  );
  const downloadClick = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  click('[data-action="export-result"]');
  expect(downloadClick).toHaveBeenCalledOnce();
  const exportedText = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(exportedBlob!);
  });
  const output = JSON.parse(exportedText);
  expect(output.schema).toBe("shuqing.drivelm-demo.v1");
  expect(output.annotation.source.sceneToken).toHaveLength(32);
  expect(output.annotation.media.frames).toHaveLength(40);
  expect(output.annotation.segments).toHaveLength(5);
  expect(output.annotation.media.frames[0].cameras).toHaveLength(6);
  expect(output.status.label).toBe("标注完成");
  expect(output.validation).toEqual([]);
});
