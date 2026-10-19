// @vitest-environment node
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeWindow, indexMp4 } from "./mp4Adapter";

interface FrameTruth {
  pts: number;
  pkt_pos: string;
  pict_type: string;
}
interface FixtureTruth {
  sourcePresentationEndSeconds: number;
  frames: FrameTruth[];
  stream: { time_base: string; width: number; height: number };
  ffmpegPixelVerifiedFrames: number;
}
const directory = process.env.DEI_MEDIA_FIXTURE_DIR;
// 真实素材为显式生成的外部测试输入；缺失时跳过并报告，不伪装合成解码通过。
describe.skipIf(!directory)(
  "MP4 sample indexes against independent ffprobe truth",
  () => {
    it.each([
      "F-CFR24",
      "F-CFR30",
      "F-CFR2997",
      "F-VFR",
      "F-BFRAME",
      "F-PORTRAIT",
    ])("indexes every source frame in %s", async (name) => {
      const path = join(directory!, `${name}.mp4`);
      const file = new Blob([await readFile(path)]);
      const truth: FixtureTruth = JSON.parse(
        await readFile(join(directory!, `${name}.truth.json`), "utf8"),
      );
      const indexed = await indexMp4(file);
      const timescale = Number(truth.stream.time_base.split("/")[1]);
      expect(indexed.table.timescale).toBe(timescale);
      expect(indexed.table.frames.map((frame) => frame.ptsTicks)).toEqual(
        truth.frames.map((frame) => frame.pts),
      );
      expect(indexed.samples).toHaveLength(truth.frames.length);
      expect(indexed.width).toBe(truth.stream.width);
      expect(indexed.height).toBe(truth.stream.height);
      expect(indexed.description[0]).toBe(1);
      for (let i = 0; i < truth.frames.length; i++) {
        const sample = indexed.samples[indexed.presentationToDecode[i]!]!;
        expect(sample.offset).toBe(Number(truth.frames[i]!.pkt_pos));
        expect(sample.presentationIndex).toBe(i);
        expect(
          decodeWindow(indexed, i).some(
            (item) => item.decodeIndex === sample.decodeIndex,
          ),
        ).toBe(true);
      }
      const last = indexed.table.frames.at(-1)!;
      expect(
        Math.abs(
          (last.ptsTicks + last.durationTicks) / timescale -
            truth.sourcePresentationEndSeconds,
        ),
      ).toBeLessThanOrEqual(0.001);
      // PTS按呈现排序；输入样本DTS仍按原解码顺序，实际包含B帧重排。
      expect(
        indexed.samples.some((sample, i) => sample.presentationIndex !== i),
      ).toBe(true);
      expect(() => decodeWindow(indexed, -1)).toThrow();
      expect(() =>
        decodeWindow(indexed, indexed.table.frames.length),
      ).toThrow();
    });
    it("honors cancellation before reading a source file", async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(
        indexMp4(new Blob(["bad"]), controller.signal),
      ).rejects.toThrow();
    });
  },
);

it("rejects missing/damaged MP4 metadata", async () => {
  await expect(indexMp4(new Blob([]))).rejects.toThrow(/metadata/);
  await expect(indexMp4(new Blob([new Uint8Array(16)]))).rejects.toThrow();
});
