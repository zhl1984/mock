import reference from "@/mock/annotation/medical-reference.json";

/** 已有公开参考序列的DICOM标定，按InstanceNumber顺序与JPEG逐层对应。 */
export const MEDICAL_CALIBRATION = reference;
export interface MedicalIntensityFrame {
  width: number;
  height: number;
  values: Int16Array;
}
const cache = new Map<number, Promise<MedicalIntensityFrame>>();

/** 从无损PNG解码原始HU，R/G为有偏移的16位整数；不是显示用JPEG的灰度。 */
export function decodeMedicalIntensity(
  image: ImageData,
): MedicalIntensityFrame {
  if (image.width !== reference.width || image.height !== reference.height)
    throw new Error("Invalid medical intensity dimensions");
  const values = new Int16Array(image.width * image.height);
  for (let i = 0; i < values.length; i++) {
    const offset = i * 4;
    if (image.data[offset + 2] !== 0 || image.data[offset + 3] !== 255)
      throw new Error("Invalid medical intensity encoding");
    values[i] = image.data[offset]! + image.data[offset + 1]! * 256 - 32768;
  }
  return { width: image.width, height: image.height, values };
}

/** API层按需读同源静态参考像素，无外部服务；失败可重试，缓存限制为最近5层。 */
export function getMedicalIntensityFrame(
  slice: number,
): Promise<MedicalIntensityFrame> {
  if (
    !Number.isInteger(slice) ||
    slice < 1 ||
    slice > reference.instanceNumbers.length
  )
    return Promise.reject(new Error("Invalid medical layer"));
  const existing = cache.get(slice);
  if (existing) return existing;
  const pending = (async () => {
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}images/medical/hu/${String(slice).padStart(3, "0")}.png`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = reference.width;
    canvas.height = reference.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Medical intensity canvas unavailable");
    context.drawImage(image, 0, 0);
    return decodeMedicalIntensity(
      context.getImageData(0, 0, reference.width, reference.height),
    );
  })();
  cache.set(slice, pending);
  if (cache.size > 5) cache.delete(cache.keys().next().value!);
  // 只移除同一次失败请求，避免清掉后续重试所写入的缓存。
  void pending.catch(() => {
    if (cache.get(slice) === pending) cache.delete(slice);
  });
  return pending;
}
