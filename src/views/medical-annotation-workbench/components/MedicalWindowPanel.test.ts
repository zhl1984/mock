import { createApp, h, nextTick, reactive } from "vue";
import { expect, it } from "vitest";
import { i18n } from "@/locales";
import {
  medicalWindowPresets,
  renderMedicalWindow,
  type MedicalWindowPreset,
} from "../windowing";
import MedicalWindowPanel from "./MedicalWindowPanel.vue";
it("窗宽为 1 时按窗位将 HU 映射为黑白", () => {
  const output = new Uint8ClampedArray(8);
  renderMedicalWindow(new Int16Array([39, 40]), output, {
    width: 1,
    level: 40,
  });
  expect([...output]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
});

it("预览开关只控制悬停，移出恢复，点击才应用预设", async () => {
  const [softTissue, lung, liver] = medicalWindowPresets;
  const state = reactive({
    preset: softTissue as MedicalWindowPreset,
    preview: undefined as MedicalWindowPreset | undefined,
    previewEnabled: true,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(MedicalWindowPanel, {
        preset: state.preset,
        previewEnabled: state.previewEnabled,
        light: false,
        onSelect: (preset) => {
          state.preset = preset;
        },
        onPreview: (preset) => {
          state.preview = preset;
        },
        "onUpdate:previewEnabled": (enabled) => {
          state.previewEnabled = enabled;
        },
      }),
  });
  app.use(i18n).mount(container);
  try {
    const trigger = container.querySelector<HTMLButtonElement>(
      "#medical-window-preset",
    )!;
    trigger.click();
    await nextTick();
    const options = [
      ...container.querySelectorAll<HTMLButtonElement>(
        ".medical-window-option",
      ),
    ];
    const previewSwitch =
      container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "软组织窗400 / 40",
      "肺窗1500 / -600",
      "肝窗150 / 90",
      "骨窗2500 / 480",
      "脑窗（颅脑窗）80 / 40",
    ]);
    options[1]!.dispatchEvent(new Event("pointerenter"));
    expect(state.preview).toEqual(lung);
    expect(state.preset).toEqual(softTissue);
    options[1]!.dispatchEvent(new Event("pointerleave"));
    expect(state.preview).toBeUndefined();

    options[1]!.dispatchEvent(new Event("pointerenter"));
    previewSwitch.click();
    await nextTick();
    expect(state.previewEnabled).toBe(false);
    expect(state.preview).toBeUndefined();
    options[2]!.dispatchEvent(new Event("pointerenter"));
    expect(state.preview).toBeUndefined();
    options[2]!.click();
    await nextTick();
    expect(state.preset).toEqual(liver);
    expect(state.preview).toBeUndefined();
    expect(options[2]!.getAttribute("aria-pressed")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  } finally {
    app.unmount();
    container.remove();
  }
});

it("依据 HU 值映射灰阶，截断窗外像素并保持不透明", () => {
  const pixels = new Uint8ClampedArray(20);
  renderMedicalWindow(
    new Int16Array([-161, -160, 40, 239, 240]),
    pixels,
    medicalWindowPresets[0],
  );
  expect([...pixels]).toEqual([
    0, 0, 0, 255, 0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255, 255,
    255, 255, 255,
  ]);
});
