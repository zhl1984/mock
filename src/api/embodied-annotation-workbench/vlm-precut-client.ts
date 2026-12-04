import { i18n } from "@/locales";
import {
  liveSearchRoot,
  loadRemoteState,
  remoteRequest,
  type RemoteRequestTransport,
} from "@/api/semantic-search/remote";
import type {
  ActionActor,
  ActionQualityStatus,
  EmbodiedCameraView,
  EmbodiedEpisode,
  EmbodiedVideo,
} from "./types";

const STORYBOARD_WIDTH = 756;
const STORYBOARD_MAX_DATA_URL_LENGTH = 4_000_000;
const ALLOWED_ACTORS: ReadonlySet<ActionActor> = new Set([
  "左手",
  "右手",
  "双手",
  "机械臂",
  "未知",
]);
const VERB_PRESETS = [
  "接近",
  "抓取",
  "拿起",
  "移动",
  "放置",
  "打开",
  "关闭",
  "倒水",
  "擦拭",
  "旋转",
  "插入",
] as const;

export interface MultimodalModelConfig {
  model: string;
  path?: string;
  fallback?: { model: string; path: string };
  transport?: RemoteRequestTransport;
}

export interface SegmentPromptParams {
  startMs: number;
  endMs: number;
  durationMs: number;
  cameraLabels: string[];
  gripperSummary?: string;
  inflectionSec?: number;
}

export interface VlmSegmentInference {
  verb: string;
  narration: string;
  qualityStatus: ActionQualityStatus;
  actor: ActionActor;
  failReason?: string;
}

export interface InferSegmentInput {
  model: string;
  path?: string;
  fallback?: { model: string; path: string };
  transport?: RemoteRequestTransport;
  prompt: string;
  storyboardDataUrl: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** 4318 预览环境经同源代理转发，其余环境直接访问平台已部署服务地址。 */
function resolveMultimodalTransport(): RemoteRequestTransport | undefined {
  return import.meta.env.VITE_LLM_PREVIEW_API_BASE
    ? { baseURL: import.meta.env.VITE_LLM_PREVIEW_API_BASE }
    : undefined;
}

/** 将相对媒体路径拼接为浏览器可加载 URL，不改写绝对或 data/blob 地址。 */
export function resolveMediaAssetUrl(url: string): string {
  return url.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(url)
    ? url
    : `${import.meta.env.BASE_URL}${url}`;
}

/** 校验服务端多模态或生成模型配置地址，允许平台默认 443 与已验证的 8443 端口。 */
function isServiceEndpoint(
  value: unknown,
  service: "multimodal" | "generation",
): boolean {
  if (typeof value !== "string") return false;
  try {
    const endpoint = new URL(value);
    const expected = new URL(`${liveSearchRoot}/${service}`);
    return (
      endpoint.protocol === expected.protocol &&
      endpoint.hostname === expected.hostname &&
      [expected.port, "8443"].includes(endpoint.port) &&
      endpoint.pathname.replace(/\/$/, "") === expected.pathname &&
      !endpoint.username &&
      !endpoint.password &&
      !endpoint.search &&
      !endpoint.hash
    );
  } catch {
    return false;
  }
}

/** 读取并校验当前已启用的视觉模型配置，优先走轻量快速的 Qwen3-VL-2B-Instruct，并保留 27B 兜底。 */
export async function loadActiveMultimodalModel(): Promise<MultimodalModelConfig> {
  const transport = resolveMultimodalTransport();
  const state = await loadRemoteState(transport);
  const gen = state.settings.generation;
  const mm = state.settings.multimodal;
  const hasGen =
    gen?.enabled === true &&
    isServiceEndpoint(gen.endpoint, "generation") &&
    typeof gen.model === "string" &&
    Boolean(gen.model.trim());
  const hasMm =
    mm?.enabled === true &&
    isServiceEndpoint(mm.endpoint, "multimodal") &&
    typeof mm.model === "string" &&
    Boolean(mm.model.trim());

  if (hasGen && gen) {
    return {
      model: gen.model.trim(),
      path: "/generation/v1/chat/completions",
      ...(hasMm && mm
        ? {
            fallback: {
              model: mm.model.trim(),
              path: "/multimodal/v1/chat/completions",
            },
          }
        : {}),
      transport,
    };
  }
  if (mm?.enabled !== true) {
    throw new Error(i18n.global.t("llmImageForm.previewModelDisabled"));
  }
  if (!hasMm) {
    throw new Error(i18n.global.t("llmImageForm.previewModelConfigInvalid"));
  }
  return {
    model: mm.model.trim(),
    path: "/multimodal/v1/chat/completions",
    transport,
  };
}

/** 在浏览器内打开离屏视频元素等待元数据就绪，调用方负责在 finally 中释放。 */
export async function openVideoElement(
  url: string,
): Promise<HTMLVideoElement | null> {
  if (typeof document === "undefined") return null;
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = resolveMediaAssetUrl(url);

  const loaded = await new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onFail);
      resolve(ok);
    };
    const onReady = () => finish(video.videoWidth > 0 && video.videoHeight > 0);
    const onFail = () => finish(false);
    const timer = window.setTimeout(() => finish(false), 8000);
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onFail);
    video.load?.();
  });

  if (!loaded) {
    releaseVideoElement(video);
    return null;
  }
  return video;
}

/** 释放离屏视频解码资源，避免多路循环抽帧占满浏览器解码槽位。 */
export function releaseVideoElement(video: HTMLVideoElement): void {
  video.pause?.();
  video.removeAttribute("src");
  video.load?.();
}

/** 批量释放复用的视频解码池。 */
export function releaseVideoPool(
  pool: Map<string, HTMLVideoElement | null>,
): void {
  for (const video of pool.values()) {
    if (video) releaseVideoElement(video);
  }
  pool.clear();
}

async function seekVideoFrame(
  video: HTMLVideoElement,
  timeMs: number,
): Promise<boolean> {
  const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
  const targetSec =
    durationSec > 0
      ? Math.max(0, Math.min(Math.max(0, durationSec - 0.02), timeMs / 1000))
      : Math.max(0, timeMs / 1000);

  if (Math.abs(video.currentTime - targetSec) <= 0.015) {
    return true;
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      resolve(ok);
    };
    const onSeeked = () => finish(true);
    const onError = () => finish(false);
    const timer = window.setTimeout(() => finish(false), 3000);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = targetSec;
  });
}

/**
 * 纯 RGB 无夹爪样本优先使用离屏 `<video>` 解码抽帧计算运动能量突变点。
 * 若运行在非浏览器环境、跨域受限或视频尚未就绪时安全返回 `[]`，交由后续分支兜底。
 */
export async function sampleVideoVisualInflections(
  videoUrl: string | undefined,
  gapStartMs: number,
  gapEndMs: number,
): Promise<number[]> {
  if (!videoUrl || typeof document === "undefined") return [];
  const span = gapEndMs - gapStartMs;
  if (span < 2200) return [];

  const video = await openVideoElement(videoUrl);
  if (!video) return [];

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 18;
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];

    const stepCount = Math.min(16, Math.max(8, Math.round(span / 450)));
    const diffs: Array<{ timeMs: number; energy: number }> = [];
    let prevLuma: number[] | null = null;

    for (let index = 0; index < stepCount; index += 1) {
      const timeMs = gapStartMs + ((index + 0.5) / stepCount) * span;
      const seekOk = await seekVideoFrame(video, timeMs);
      if (!seekOk) continue;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const luma: number[] = [];
      for (let i = 0; i < data.length; i += 4) {
        luma.push(
          data[i]! * 0.299 + data[i + 1]! * 0.587 + data[i + 2]! * 0.114,
        );
      }
      if (prevLuma) {
        let sum = 0;
        for (let k = 0; k < luma.length; k += 1) {
          sum += Math.abs(luma[k]! - prevLuma[k]!);
        }
        diffs.push({ timeMs: Math.round(timeMs), energy: sum / luma.length });
      }
      prevLuma = luma;
    }

    // 选择运动能量突变最显著的局部峰值，限制边距与最小段长防止碎切。
    const picked: number[] = [];
    for (const item of [...diffs].sort((a, b) => b.energy - a.energy)) {
      if (item.timeMs - gapStartMs < 950 || gapEndMs - item.timeMs < 950) {
        continue;
      }
      if (picked.every((ms) => Math.abs(ms - item.timeMs) >= 1100)) {
        picked.push(item.timeMs);
      }
      if (picked.length >= 3) break;
    }
    return picked.sort((a, b) => a - b);
  } catch {
    return [];
  } finally {
    releaseVideoElement(video);
  }
}

/** 将单元格顶部的视角名与时刻标签叠绘在故事板网格内，便于 VLM 识别时序顺序。 */
function drawCellBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  text: string,
): void {
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillRect(x, y, width, 22);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 12px sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 8, y + 11, Math.max(20, width - 16));
}

function shortCameraName(camera: EmbodiedCameraView): string {
  return camera.label.replace(/\s*\([^)]*\)\s*$/, "").trim() || camera.id;
}

/** 回退从缩略图雪碧图采样单帧并绘制到故事板指定网格单元。 */
async function drawAtlasCell(
  ctx: CanvasRenderingContext2D,
  atlas: EmbodiedVideo["thumbnailAtlas"],
  fps: number,
  timeMs: number,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
): Promise<boolean> {
  if (!atlas || typeof Image === "undefined") return false;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("atlas load failed"));
      el.src = resolveMediaAssetUrl(atlas.url);
    });
    const tileW = Math.max(8, Math.floor(img.width / atlas.columns));
    const tileH = Math.max(8, Math.floor(img.height / atlas.rows));
    const frame = Math.min(
      atlas.frameCount - 1,
      Math.max(0, Math.round((timeMs * Math.max(1, fps)) / 1000)),
    );
    const sx = (frame % atlas.columns) * tileW;
    const sy = Math.floor(frame / atlas.columns) * tileH;
    ctx.drawImage(img, sx, sy, tileW, tileH, x, y, cellW, cellH);
    return true;
  } catch {
    return false;
  }
}

/**
 * 抽取单个候选片段的多视角或单视角时序关键帧，拼合为单张 ≤ 756×560、28px 网格对齐的 JPEG 故事板。
 * 支持传入 videoPool 复用已解码的 `<video>` 实例，避免多段循环重复加载视频流。
 */
export async function extractSegmentStoryboard(
  episode: EmbodiedEpisode,
  startMs: number,
  endMs: number,
  videoPool?: Map<string, HTMLVideoElement | null>,
): Promise<string> {
  if (typeof document === "undefined") {
    throw new Error("当前运行环境不支持视频画面抽帧，无法调用视觉大模型");
  }
  const cameras = episode.cameras?.length
    ? episode.cameras.slice(0, 3)
    : episode.video?.url
      ? [
          {
            id: "CAM_HEAD",
            label: "主视角",
            role: "head" as const,
            url: episode.video.url,
          },
        ]
      : [];

  const isMultiview = cameras.length > 1;
  const cols = 3;
  const rows = isMultiview ? cameras.length : 2;
  // 高度按 28px 视觉网格对齐：3 路 560（3×186≈560）、2 路 392（2×196）、单视角 448（2×224）。
  const canvasHeight = isMultiview ? (cameras.length === 3 ? 560 : 392) : 448;
  const canvas = document.createElement("canvas");
  canvas.width = STORYBOARD_WIDTH;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("无法创建故事板画布，无法提取视频画面帧");
  }
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cellW = Math.floor(STORYBOARD_WIDTH / cols);
  const cellH = Math.floor(canvasHeight / rows);
  const span = Math.max(100, endMs - startMs);
  let drawnCount = 0;

  const acquireVideo = async (url: string): Promise<HTMLVideoElement | null> => {
    if (!videoPool) return openVideoElement(url);
    if (!videoPool.has(url)) {
      videoPool.set(url, await openVideoElement(url));
    }
    return videoPool.get(url) ?? null;
  };

  if (isMultiview) {
    const ratios = [0.15, 0.5, 0.85];
    for (let row = 0; row < cameras.length; row += 1) {
      const camera = cameras[row]!;
      const video = await acquireVideo(camera.url);
      try {
        for (let col = 0; col < cols; col += 1) {
          const timeMs = Math.round(startMs + span * ratios[col]!);
          const x = col * cellW;
          const y = row * cellH;
          if (video && (await seekVideoFrame(video, timeMs))) {
            ctx.drawImage(video, x, y, cellW, cellH);
            drawnCount += 1;
          } else if (
            row === 0 &&
            (await drawAtlasCell(
              ctx,
              episode.video?.thumbnailAtlas,
              episode.fps,
              timeMs,
              x,
              y,
              cellW,
              cellH,
            ))
          ) {
            drawnCount += 1;
          }
          drawCellBadge(
            ctx,
            x,
            y,
            cellW,
            `${shortCameraName(camera)} ${(timeMs / 1000).toFixed(2)}s`,
          );
        }
      } finally {
        if (!videoPool && video) releaseVideoElement(video);
      }
    }
  } else {
    const single = cameras[0];
    const video = single ? await acquireVideo(single.url) : null;
    try {
      const total = cols * rows;
      for (let index = 0; index < total; index += 1) {
        const timeMs = Math.round(startMs + ((index + 0.5) / total) * span);
        const col = index % cols;
        const row = Math.floor(index / cols);
        const x = col * cellW;
        const y = row * cellH;
        if (video && (await seekVideoFrame(video, timeMs))) {
          ctx.drawImage(video, x, y, cellW, cellH);
          drawnCount += 1;
        } else if (
          await drawAtlasCell(
            ctx,
            episode.video?.thumbnailAtlas,
            episode.fps,
            timeMs,
            x,
            y,
            cellW,
            cellH,
          )
        ) {
          drawnCount += 1;
        }
        drawCellBadge(ctx, x, y, cellW, `${(timeMs / 1000).toFixed(2)}s`);
      }
    } finally {
      if (!videoPool && video) releaseVideoElement(video);
    }
  }

  if (drawnCount === 0) {
    throw new Error("无法从当前视频提取画面帧，请确认视频已正常加载");
  }
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  if (
    !dataUrl.startsWith("data:image/jpeg;base64,") ||
    dataUrl.length > STORYBOARD_MAX_DATA_URL_LENGTH
  ) {
    throw new Error("故事板图片编码失败或体积超出多模态接口限制");
  }
  return dataUrl;
}

/** 构造具身动作识别提示词，严格限制长度并引导模型输出纯 JSON 结构。 */
export function buildSegmentVlmPrompt(params: SegmentPromptParams): string {
  const startSec = (params.startMs / 1000).toFixed(2);
  const endSec = (params.endMs / 1000).toFixed(2);
  const camerasDesc = params.cameraLabels.length
    ? params.cameraLabels.join("、")
    : "主视角";
  const timingHint =
    params.inflectionSec !== undefined
      ? `夹爪拐点@${params.inflectionSec.toFixed(2)}s`
      : `片段起始@${startSec}s`;

  const lines = [
    `你是具身机械臂遥操/第一视角标注助手。附图为时间段 [${startSec}s - ${endSec}s]（总时长 ${(params.durationMs / 1000).toFixed(2)}s）按时间从左到右采样的拼图，涵盖视角：${camerasDesc}（每格顶部标有视角与时间）。`,
    ...(params.gripperSummary
      ? [`夹爪遥测信息：${params.gripperSummary}。`]
      : []),
    "任务：识别当前片段的可观察动作，只返回一个合法 JSON 对象，禁止额外解释或 Markdown。",
    "规则：",
    `1. verb 优先从候选词中选择：${JSON.stringify(VERB_PRESETS)}；若画面动作明显不属于列表，可输出最贴合画面的简洁开放动词。`,
    `2. narration 请写简洁中文动作指令（参考范式："${timingHint}：左腕夹爪张开环抱杯身中部并稳固收紧。"），只描述可见实体与动作过程。`,
    '3. quality_status 仅可取：["有效动作", "失败动作", "无效静止"]；若为 "失败动作"，额外返回简短 fail_reason 字段。',
    '4. operate_subject 仅可取：["左手", "右手", "双手", "机械臂"]。',
    '输出示例：{"verb":"抓取","narration":"夹爪拐点@1.40s：左腕夹爪张开环抱杯身中部并稳固收紧。","quality_status":"有效动作","operate_subject":"左手"}',
  ];
  return lines.join("\n");
}

function normalizeQualityStatus(raw: unknown): ActionQualityStatus {
  if (typeof raw !== "string") return "valid";
  const value = raw.trim();
  if (value === "失败动作" || value === "失败" || value === "failed")
    return "failed";
  if (
    value === "无效静止" ||
    value === "静止" ||
    value === "无效" ||
    value === "skip"
  )
    return "skip";
  if (
    value === "有效动作" ||
    value === "有效" ||
    value === "成功" ||
    value === "valid"
  )
    return "valid";
  throw new Error(`多模态返回无效的片段质量状态：${value}`);
}

function normalizeActor(raw: unknown): ActionActor {
  if (typeof raw !== "string") return "未知";
  const value = raw.trim() as ActionActor;
  return ALLOWED_ACTORS.has(value) ? value : "未知";
}

/** 从混杂前后缀解释文字的文本中提取第一个 JSON 对象字符串。 */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** 剥离推理模型偶发输出的 `<think>` 块与代码围栏后严格校验结构化动作 JSON。 */
export function parseVlmSegmentJson(rawText: string): VlmSegmentInference {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fence = /```(?:json)?\s*\n?([\s\S]*?)\n?```/i.exec(withoutThink);
  const candidate = (fence ? fence[1]! : withoutThink).trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    const extracted = extractFirstJsonObject(candidate);
    if (!extracted) {
      throw new Error("多模态模型未返回合法 JSON 动作识别结果");
    }
    try {
      parsed = JSON.parse(extracted);
    } catch {
      throw new Error("多模态模型未返回合法 JSON 动作识别结果");
    }
  }
  const obj = record(parsed);
  if (!obj) {
    throw new Error("多模态模型返回值不是 JSON 对象");
  }

  const qualityStatus = normalizeQualityStatus(obj.quality_status);
  const rawVerb = typeof obj.verb === "string" ? obj.verb.trim() : "";
  const verb = rawVerb || (qualityStatus === "skip" ? "静止" : "");
  const rawNarration =
    typeof obj.narration === "string" ? obj.narration.trim() : "";
  const narration =
    rawNarration ||
    (qualityStatus === "skip" ? "片段内手部与物体基本静止" : "");
  const failReason =
    typeof obj.fail_reason === "string" ? obj.fail_reason.trim() : "";

  if (!verb || !narration) {
    throw new Error("多模态模型返回的动作动词或自然语言描述缺失");
  }

  return {
    verb,
    narration,
    qualityStatus,
    actor: normalizeActor(obj.operate_subject),
    ...(qualityStatus === "failed" && failReason ? { failReason } : {}),
  };
}

/** 调用服务端多模态/生成接口完成单片段故事板语义识别，主通道不可用时自动切换兜底模型。 */
export async function inferSegmentWithMultimodal(
  input: InferSegmentInput,
): Promise<VlmSegmentInference> {
  const requestOnce = async (model: string, path: string) =>
    remoteRequest<{
      model?: unknown;
      choices?: Array<{
        finish_reason?: unknown;
        message?: { role?: unknown; content?: unknown };
      }>;
    }>(
      "POST",
      path,
      {
        model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: input.prompt },
              {
                type: "image_url",
                image_url: { url: input.storyboardDataUrl },
              },
            ],
          },
        ],
        max_tokens: 1024,
        temperature: 0,
      },
      { ...input.transport, timeout: 180000 },
    );

  let response;
  try {
    response = await requestOnce(
      input.model,
      input.path ?? "/multimodal/v1/chat/completions",
    );
  } catch (primaryError) {
    if (!input.fallback) throw primaryError;
    response = await requestOnce(input.fallback.model, input.fallback.path);
  }

  const choice = response?.choices?.[0];
  if (choice?.finish_reason === "length") {
    throw new Error("多模态模型输出因长度上限截断，请重试或缩短片段范围");
  }
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  }
  return parseVlmSegmentJson(content);
}
