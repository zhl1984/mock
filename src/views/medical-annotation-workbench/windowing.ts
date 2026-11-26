export const medicalWindowPresets = [
  { id: "softTissue", width: 400, level: 40 },
  { id: "lung", width: 1500, level: -600 },
  { id: "liver", width: 150, level: 90 },
  { id: "bone", width: 2500, level: 480 },
  { id: "brain", width: 80, level: 40 },
] as const;

export type MedicalWindowPreset = (typeof medicalWindowPresets)[number];
export interface MedicalWindowValues {
  width: number;
  level: number;
}

/** 屏幕位移对应 HU 变化，窗宽最小为 1。 */
export function adjustMedicalWindow(
  start: MedicalWindowValues,
  deltaX: number,
  deltaY: number,
): MedicalWindowValues {
  return {
    width: Math.max(1, start.width + Math.round(deltaX)),
    level: start.level + Math.round(deltaY),
  };
}

/** DICOM LINEAR 映射使用半像素中心及 W−1 的跨度，窗外灰阶由目标数组截断。 */
export function renderMedicalWindow(
  values: Int16Array,
  output: Uint8ClampedArray,
  { width, level }: MedicalWindowValues,
): void {
  const lower = level - width / 2;
  const scale = width === 1 ? 0 : 255 / (width - 1);
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    // 宽度为 1 时 DICOM LINEAR 是阈值映射。
    const gray =
      width === 1 ? (value > lower ? 255 : 0) : (value - lower) * scale;
    const offset = i * 4;
    output[offset] = gray;
    output[offset + 1] = gray;
    output[offset + 2] = gray;
    output[offset + 3] = 255;
  }
}
