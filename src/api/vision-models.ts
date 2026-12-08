import axios from "axios";
import { i18n } from "@/locales";
import { liveSearchRoot } from "@/api/semantic-search/remote";

const SEETACLOUD_LEGACY_ROOT =
  "https://u619798-8bf2-18068a78.westb.seetacloud.com:8443/api/platform";
const SEETACLOUD_DEV_PROXY = "/__seetacloud";

/** 演示环境 YOLOv10 默认推理接口地址。 */
export const DEMO_YOLOV10_ENDPOINT = `${liveSearchRoot}/yolov10/detect`;

/** 演示环境 SAM3 默认分割推理接口地址。 */
export const DEMO_SAM3_ENDPOINT = `${liveSearchRoot}/sam3/segment`;

/** 已挂载演示视觉模型类别。 */
export type VisionModelKind = "yolov10" | "sam3";

/** 单条视觉模型检测或分割实例。 */
export interface VisionDetectionItem {
  id?: string;
  label?: string;
  labelName?: string;
  score?: number;
  confidence?: number;
  bbox?: [number, number, number, number];
  area?: number;
  segmentation?: number[][];
}

/** SAM3 返回的类别统计摘要。 */
export interface VisionCategorySummary {
  id: string;
  label: string;
  rawLabel?: string;
  count: number;
}

/** 视觉模型健康探针响应数据。 */
export interface VisionModelHealthData {
  ok: boolean;
  model: string;
  revision?: string;
  device?: string;
  elapsedMs?: number;
}

/** 视觉模型连通性测试结果。 */
export interface VisionConnectionTestResult {
  ok: boolean;
  model: string;
  revision: string;
  elapsedMs: number;
  device?: string;
}

/** 视觉模型推理接口入参。 */
export interface RunVisionInferenceInput {
  kind: VisionModelKind;
  endpoint: string;
  file: File;
  prompt?: string;
  apiKey?: string;
  conf?: number;
}

/** 视觉模型推理统一输出。 */
export interface RunVisionInferenceResult {
  output: string;
  model: string;
  elapsedMs: number;
  imageSize: { width: number; height: number };
  annotatedOverlayUrl?: string;
  targetCount?: number;
}

interface GatewayEnvelope<T> {
  code: string;
  data?: T;
  message?: string;
}

interface VisionInferPayload {
  model?: string;
  mode?: string;
  width?: number;
  height?: number;
  count?: number;
  detections?: VisionDetectionItem[];
  categories?: VisionCategorySummary[];
  overlay?: string;
  elapsedMs?: number;
  warning?: string;
}

/** 规范化接口地址，移除尾部斜杠并将历史 8443 端口映射为当前网关根地址。 */
export function normalizeVisionEndpoint(endpoint: string): string {
  return endpoint
    .trim()
    .replace(/\/+$/, "")
    .replace(SEETACLOUD_LEGACY_ROOT, liveSearchRoot);
}

/** 识别接口地址是否对应已挂载的演示 YOLOv10 或 SAM3 模型。 */
export function detectVisionModelKind(
  endpoint: string,
): VisionModelKind | null {
  const normalized = normalizeVisionEndpoint(endpoint);
  if (
    normalized === `${liveSearchRoot}/yolov10/detect` ||
    normalized === `${liveSearchRoot}/yolov10`
  ) {
    return "yolov10";
  }
  if (
    normalized === `${liveSearchRoot}/sam3/segment` ||
    normalized === `${liveSearchRoot}/sam3`
  ) {
    return "sam3";
  }
  return null;
}

/** 在本地 Vite 开发环境下将演示网关地址重写为同源代理路径。 */
export function resolveVisionRequestUrl(url: string): string {
  const normalized = normalizeVisionEndpoint(url);
  if (
    import.meta.env.DEV &&
    !import.meta.env.VITEST &&
    normalized.startsWith(`${liveSearchRoot}/`)
  ) {
    return `${SEETACLOUD_DEV_PROXY}${normalized.slice(liveSearchRoot.length)}`;
  }
  return normalized;
}

/** 根据推理地址推导对应的健康探测地址。 */
function resolveHealthUrl(kind: VisionModelKind, endpoint: string): string {
  const normalized = normalizeVisionEndpoint(endpoint);
  if (kind === "yolov10") {
    const target = normalized.endsWith("/detect")
      ? normalized.replace(/\/detect$/, "/health")
      : `${normalized}/health`;
    return resolveVisionRequestUrl(target);
  }
  const target = normalized.endsWith("/segment")
    ? normalized.replace(/\/segment$/, "/health")
    : `${normalized}/health`;
  return resolveVisionRequestUrl(target);
}

/** 仅当用户在模型管理填写了 API Key 时附加 Bearer 鉴权头。 */
function buildAuthHeaders(apiKey?: string): Record<string, string> {
  const trimmed = apiKey?.trim();
  return trimmed ? { Authorization: `Bearer ${trimmed}` } : {};
}

/** 统一校验网关响应信封并提取错误信息。 */
function unwrapEnvelope<T>(payload: GatewayEnvelope<T> | undefined): T {
  if (!payload || payload.code !== "0") {
    const reason =
      payload?.message?.trim() || i18n.global.t("modelTest.connection.failed");
    throw new Error(reason);
  }
  if (payload.data === undefined) {
    throw new Error(i18n.global.t("modelTest.connection.failed"));
  }
  return payload.data;
}

/** 提取 Axios 异常中的业务错误描述。 */
function extractRequestError(error: unknown): Error {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as
      | { message?: string; detail?: string; data?: { message?: string } }
      | undefined;
    const msg =
      body?.data?.message?.trim() ||
      body?.message?.trim() ||
      body?.detail?.trim() ||
      error.message;
    return new Error(msg || i18n.global.t("modelTest.connection.failed"));
  }
  return error instanceof Error
    ? error
    : new Error(i18n.global.t("modelTest.connection.failed"));
}

/** 测试已挂载 YOLOv10 或 SAM3 演示网关的实时连通性与模型就绪状态。 */
export async function testVisionModelConnection(input: {
  kind: VisionModelKind;
  endpoint: string;
  apiKey?: string;
}): Promise<VisionConnectionTestResult> {
  const startedAt = performance.now();
  try {
    const response = await axios.get<GatewayEnvelope<VisionModelHealthData>>(
      resolveHealthUrl(input.kind, input.endpoint),
      {
        headers: buildAuthHeaders(input.apiKey),
        timeout: 20000,
      },
    );
    const data = unwrapEnvelope(response.data);
    if (!data.ok) {
      throw new Error(i18n.global.t("modelTest.connection.failed"));
    }
    return {
      ok: true,
      model: data.model || (input.kind === "yolov10" ? "YOLOv10" : "SAM3"),
      revision: data.revision || "-",
      elapsedMs:
        typeof data.elapsedMs === "number"
          ? data.elapsedMs
          : Math.round(performance.now() - startedAt),
      device: data.device,
    };
  } catch (error: unknown) {
    throw extractRequestError(error);
  }
}

/** 将视觉检测/分割返回转换为前端统一的 objects JSON，便于渲染 COCO 与表格预览。 */
function formatVisionOutputJson(
  kind: VisionModelKind,
  data: VisionInferPayload,
  promptText: string,
): string {
  const detections = Array.isArray(data.detections) ? data.detections : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];
  const objects = detections.map((item, idx) => {
    const label =
      (typeof item.labelName === "string" && item.labelName.trim()) ||
      (typeof item.label === "string" && item.label.trim()) ||
      `target_${idx + 1}`;
    const score = item.score ?? item.confidence;
    return {
      label,
      labelName: label,
      ...(Array.isArray(item.bbox) && item.bbox.length === 4
        ? { bbox: item.bbox }
        : {}),
      ...(typeof score === "number" ? { score, confidence: score } : {}),
      ...(typeof item.area === "number" ? { area: item.area } : {}),
      ...(Array.isArray(item.segmentation) && item.segmentation.length
        ? { segmentation: item.segmentation }
        : {}),
    };
  });

  // 文本提示词分割未拆出单框时，按类别摘要补充无框对象记录以便展示统计结果。
  const normalizedObjects =
    objects.length > 0
      ? objects
      : categories.map((cat) => ({
          label: cat.rawLabel || cat.label,
          labelName: cat.label,
          count: cat.count,
        }));

  const count = typeof data.count === "number" ? data.count : objects.length;
  const caption =
    kind === "yolov10"
      ? `YOLOv10 检测到 ${count} 个目标${promptText ? `（类别筛选：${promptText}）` : ""}`
      : `SAM3 分割识别出 ${count} 个目标${promptText ? `（提示词：${promptText}）` : "（自动全图分割）"}`;

  return JSON.stringify(
    {
      objects: normalizedObjects,
      ...(categories.length
        ? {
            tags: Object.fromEntries(
              categories.map((cat) => [cat.label, cat.count]),
            ),
          }
        : {}),
      caption,
    },
    null,
    2,
  );
}

/** 调用演示环境 YOLOv10 或 SAM3 网关执行真实单图推理。 */
export async function runVisionModelInference(
  input: RunVisionInferenceInput,
): Promise<RunVisionInferenceResult> {
  const endpoint = resolveVisionRequestUrl(
    normalizeVisionEndpoint(input.endpoint),
  );
  const promptText = input.prompt?.trim() ?? "";
  const formData = new FormData();
  formData.append("image", input.file, input.file.name || "image.png");
  formData.append("conf", String(input.conf ?? 0.25));
  if (promptText) {
    formData.append("prompt", promptText);
  }
  if (input.kind === "sam3") {
    formData.append("half", "true");
  }

  const startedAt = performance.now();
  try {
    const response = await axios.post<GatewayEnvelope<VisionInferPayload>>(
      endpoint,
      formData,
      {
        headers: buildAuthHeaders(input.apiKey),
        timeout: 180000,
      },
    );
    const data = unwrapEnvelope(response.data);
    const width =
      typeof data.width === "number" && data.width > 0 ? data.width : 1280;
    const height =
      typeof data.height === "number" && data.height > 0 ? data.height : 720;
    const detections = Array.isArray(data.detections) ? data.detections : [];
    const targetCount =
      typeof data.count === "number" ? data.count : detections.length;

    return {
      output: formatVisionOutputJson(input.kind, data, promptText),
      model: data.model || (input.kind === "yolov10" ? "YOLOv10" : "SAM3"),
      elapsedMs:
        typeof data.elapsedMs === "number"
          ? data.elapsedMs
          : Math.round(performance.now() - startedAt),
      imageSize: { width, height },
      ...(typeof data.overlay === "string" && data.overlay
        ? { annotatedOverlayUrl: data.overlay }
        : {}),
      targetCount,
    };
  } catch (error: unknown) {
    throw extractRequestError(error);
  }
}
