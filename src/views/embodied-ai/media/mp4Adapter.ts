import {
  createFile,
  type Movie,
  type Sample,
  type Track,
  type VisualSampleEntry,
} from "mp4box";
import type { FrameTable } from "../domain/model";
import { validateFrameTable } from "../domain/frames";

export interface EncodedSample {
  decodeIndex: number;
  presentationIndex: number;
  offset: number;
  size: number;
  dtsTicks: number;
  ptsTicks: number;
  sync: boolean;
}
export interface IndexedVideo {
  codec: string;
  width: number;
  height: number;
  description: Uint8Array<ArrayBuffer>;
  nalLengthBytes: number;
  table: FrameTable;
  samples: EncodedSample[];
  presentationToDecode: number[];
}

/** 只接受可解释的单轨AVC；复杂变换不能令画面与框坐标分离。 */
function validateTrack(movie: Movie): Track {
  if (movie.isFragmented || movie.videoTracks.length !== 1)
    throw new Error("Unsupported fragmented or multi-video-track MP4");
  const track = movie.videoTracks[0]!;
  if (!track.codec.startsWith("avc1.") || !track.video || !track.nb_samples)
    throw new Error("MP4 requires an AVC/H.264 video track");
  const identity = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824];
  if (
    identity.some((value, index) => track.matrix[index] !== value) ||
    track.track_width !== track.video.width ||
    track.track_height !== track.video.height
  )
    throw new Error(
      "Unsupported video rotation, scaling or pixel aspect ratio",
    );
  return track;
}

/** 仅支持一个等速展示区间；拒绝空白前导、拼接及不完整帧映射。 */
function presentationOrigin(
  track: Track,
  ordered: Sample[],
): { origin: number; end: number } {
  const first = ordered[0]!;
  const last = ordered.at(-1)!;
  const edits = track.edits ?? [];
  if (
    edits.length > 1 ||
    edits.some(
      (edit) =>
        edit.media_time < 0 ||
        edit.media_rate_integer !== 1 ||
        edit.media_rate_fraction !== 0,
    )
  )
    throw new Error("Unsupported MP4 edit list");
  const origin = edits[0]?.media_time ?? first.cts;
  if (origin !== first.cts)
    throw new Error("Edit list does not start at the first source frame");
  const sampleEnd = last.cts - origin + last.duration;
  const editEnd = edits[0]
    ? Math.round(
        (edits[0].segment_duration * track.timescale) / track.movie_timescale,
      )
    : sampleEnd;
  // 单一edit可裁切末帧显示时长，但不能排除完整源帧或添加空白尾部。
  const rounding = Math.ceil(track.timescale / track.movie_timescale);
  if (editEnd <= last.cts - origin || editEnd > sampleEnd + rounding)
    throw new Error(
      "Edit list excludes source frames or adds an unsupported tail",
    );
  return { origin, end: Math.min(sampleEnd, editEnd) };
}

/** 检查每个声明随机访问点确实含IDR，避免误把open-GOP标记当完整依赖。 */
export async function isIdrSample(
  file: Blob,
  sample: EncodedSample,
  lengthBytes: number,
): Promise<boolean> {
  const bytes = new Uint8Array(
    await file.slice(sample.offset, sample.offset + sample.size).arrayBuffer(),
  );
  let offset = 0;
  let found = false;
  while (offset < bytes.length) {
    if (offset + lengthBytes > bytes.length)
      throw new Error("Truncated AVC NAL length");
    let size = 0;
    for (let i = 0; i < lengthBytes; i++)
      size = size * 256 + bytes[offset + i]!;
    offset += lengthBytes;
    if (!size || offset + size > bytes.length)
      throw new Error("Truncated AVC NAL data");
    if ((bytes[offset]! & 31) === 5) found = true;
    offset += size;
  }
  return found;
}

/**
 * 分块解析元数据并丢弃mdat缓存，样本压缩数据仍按需从原File读取。
 * 索引ready仅说明容器可解释，WebCodecs能力和实际输出必须另行验证。
 * AbortSignal在每次读取后再次检查，过期Episode不能接收迟到索引。
 */
export async function indexMp4(
  file: Blob,
  signal?: AbortSignal,
): Promise<IndexedVideo> {
  const parser = createFile(false);
  let movie: Movie | undefined;
  let parseError: Error | undefined;
  parser.onReady = (value) => {
    movie = value;
  };
  parser.onError = (module, detail) => {
    parseError = new Error(`${module}: ${detail}`);
  };
  let offset = 0;
  while (offset < file.size && !movie) {
    signal?.throwIfAborted();
    const end = Math.min(file.size, offset + 1024 * 1024);
    const buffer = Object.assign(await file.slice(offset, end).arrayBuffer(), {
      fileStart: offset,
      usedBytes: 0,
    });
    signal?.throwIfAborted();
    const next = parser.appendBuffer(buffer, end === file.size);
    if (parseError) throw parseError;
    offset = Math.max(end, next);
  }
  if (!movie) throw new Error("MP4 metadata missing or damaged");
  const track = validateTrack(movie);
  const source = parser.getTrackSamplesInfo(track.id);
  if (
    source.length !== track.nb_samples ||
    source.some(
      (sample) => sample.description_index !== source[0]!.description_index,
    )
  )
    throw new Error("Unsupported sample description changes");
  const entry = source[0]!.description as VisualSampleEntry;
  const avc = entry.avcC;
  if (!avc) throw new Error("AVC decoder configuration missing");
  const ordered = [...source].sort((a, b) => a.cts - b.cts);
  const { origin, end } = presentationOrigin(track, ordered);
  const table: FrameTable = {
    timescale: track.timescale,
    frames: ordered.map((sample, index) => ({
      ptsTicks: sample.cts - origin,
      durationTicks: (ordered[index + 1]?.cts ?? end + origin) - sample.cts,
    })),
  };
  validateFrameTable(table);
  // 微秒是WebCodecs时间单位；碰撞会让输出无法唯一归属，必须拒绝。
  const microseconds = table.frames.map((frame) =>
    Math.round((frame.ptsTicks / table.timescale) * 1_000_000),
  );
  if (
    !microseconds.every(Number.isSafeInteger) ||
    new Set(microseconds).size !== microseconds.length
  )
    throw new Error("Source frames collide at decoder timestamp precision");
  const presentationToDecode = ordered.map((sample) => sample.number);
  const decodeToPresentation = new Map(
    presentationToDecode.map((decode, presentation) => [decode, presentation]),
  );
  const samples = source.map((sample, decodeIndex): EncodedSample => {
    if (
      ![sample.offset, sample.size, sample.dts, sample.cts].every(
        Number.isSafeInteger,
      ) ||
      sample.size <= 0 ||
      sample.offset < 0 ||
      sample.offset + sample.size > file.size ||
      sample.number !== decodeIndex
    )
      throw new Error("Invalid MP4 sample offsets or timestamps");
    return {
      decodeIndex,
      presentationIndex: decodeToPresentation.get(decodeIndex)!,
      offset: sample.offset,
      size: sample.size,
      dtsTicks: sample.dts - origin,
      ptsTicks: sample.cts - origin,
      sync: sample.is_sync,
    };
  });
  if (!samples[0]?.sync)
    throw new Error("First sample is not a random access point");
  for (const sample of samples.filter((item) => item.sync)) {
    signal?.throwIfAborted();
    if (!(await isIdrSample(file, sample, avc.lengthSizeMinusOne + 1)))
      throw new Error(
        "Non-IDR random access point requires additional decoder validation",
      );
  }
  signal?.throwIfAborted();
  // 读取文件内avcC载荷，不重新编码SPS/PPS或依赖私有结构构建配置。
  const description = new Uint8Array(
    await file
      .slice(avc.start + avc.hdr_size, avc.start + avc.size)
      .arrayBuffer(),
  );
  signal?.throwIfAborted();
  return {
    codec: track.codec,
    width: track.video!.width,
    height: track.video!.height,
    description,
    nalLengthBytes: avc.lengthSizeMinusOne + 1,
    table,
    samples,
    presentationToDecode,
  };
}

/** 定位目标所在IDR GOP，按解码顺序输入整个窗口以等待B帧依赖。 */
export function decodeWindow(
  video: IndexedVideo,
  frameIndex: number,
): EncodedSample[] {
  const decode = video.presentationToDecode[frameIndex];
  if (!Number.isSafeInteger(frameIndex) || decode === undefined)
    throw new Error("Frame outside video");
  let start = decode;
  while (start > 0 && !video.samples[start]!.sync) start--;
  let end = start + 1;
  while (end < video.samples.length && !video.samples[end]!.sync) end++;
  const samples = video.samples.slice(start, end);
  if (samples.some((sample) => sample.ptsTicks < samples[0]!.ptsTicks))
    throw new Error("Open GOP presentation dependencies are not supported");
  return samples;
}
