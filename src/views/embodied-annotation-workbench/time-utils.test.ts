import { describe, expect, it } from "vitest";
import {
  frameIndex,
  frameTime,
  lastFrameIndex,
  stepFrameTime,
} from "./time-utils";

describe("工作台零起始帧网格", () => {
  // 8.986 秒仅包含帧 0..269，终点不能生成不存在的第 270 帧。
  it.each([
    [8986, 30, 269],
    [9000, 30, 269],
    [1000, 25, 24],
    [10, 30, 0],
    [0, 30, 0],
  ])("lastFrameIndex(%s, %s) = %s", (duration, fps, expected) => {
    expect(lastFrameIndex(duration, fps)).toBe(expected);
  });

  // 显示帧采用已接受设计的最近帧规则，并限制在合法源帧内。
  it.each([
    [-10, 0],
    [0, 0],
    [16, 0],
    [17, 1],
    [1860, 56],
    [8986, 269],
    [10000, 269],
  ])("frameIndex(%s) = %s", (ms, expected) => {
    expect(frameIndex(ms, 8986, 30)).toBe(expected);
  });

  it("帧时间保留精度，所有合法帧都能往返，避免累计取整漂移", () => {
    expect(frameTime(1, 30)).toBeCloseTo(33.3333333333);
    expect(frameTime(269, 30)).toBeCloseTo(8966.6666666667);
    for (let frame = 0; frame <= 269; frame += 1)
      expect(frameIndex(frameTime(frame, 30), 8986, 30)).toBe(frame);
  });

  // 非帧边界的时刻应向指定方向找相邻帧，而不是给毫秒值加固定偏移。
  it.each([
    [1860, -1, 1850],
    [1860, 1, 1875],
    [1875, -1, 1850],
    [1875, 1, 1900],
    [0, -1, 0],
    [8986, 1, 8986],
    [8986, -1, 8975],
  ])("40fps 从 %s 向 %s 步进得到 %s", (ms, direction, expected) => {
    expect(stepFrameTime(ms, direction, 8986, 40)).toBe(expected);
  });

  it("30fps 连续步进始终吸附真实帧，最后一帧不倒退", () => {
    let ms = 0;
    for (let frame = 1; frame <= 269; frame += 1) {
      ms = stepFrameTime(ms, 1, 8986, 30);
      expect(ms).toBeCloseTo((frame * 1000) / 30);
    }
    expect(stepFrameTime(ms, 1, 8986, 30)).toBeCloseTo(ms);
    expect(stepFrameTime(8986, 1, 8986, 30)).toBe(8986);
    expect(stepFrameTime(0, -1, 8986, 30)).toBe(0);
  });
});
