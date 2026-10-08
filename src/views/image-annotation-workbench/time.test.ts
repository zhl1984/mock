import { describe, expect, it } from "vitest";

import { formatWorkbenchElapsedTime } from "./time";

describe("formatWorkbenchElapsedTime", () => {
  it("使用分钟和秒展示进入页面后的累计时长", () => {
    expect(formatWorkbenchElapsedTime(0)).toBe("00:00");
    expect(formatWorkbenchElapsedTime(13)).toBe("00:13");
    expect(formatWorkbenchElapsedTime(65)).toBe("01:05");
    expect(formatWorkbenchElapsedTime(3600)).toBe("60:00");
  });

  it("对负数和小数累计秒数进行安全处理", () => {
    expect(formatWorkbenchElapsedTime(-3)).toBe("00:00");
    expect(formatWorkbenchElapsedTime(9.9)).toBe("00:09");
  });
});
