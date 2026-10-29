import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadBuffer } from "@/utils/download";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** jsdom 不实现 Object URL，替身只负责记录交给浏览器的真实 Blob。 */
function setupDownload() {
  const blobs: Blob[] = [];
  const revoked: string[] = [];
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob);
      return "blob:download-test";
    },
    revokeObjectURL: (url: string) => revoked.push(url),
  });
  return { blobs, revoked };
}

/** FileReader 检查实际 Blob 字节，避免只断言包装方法的参数。 */
function readBytes(blob: Blob): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(Array.from(new Uint8Array(reader.result as ArrayBuffer)));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("downloadBuffer", () => {
  // 子视图不能把底层缓冲区的无关数据一起写入下载文件。
  it("downloads only the view bytes and cleans up the link and URL", async () => {
    const { blobs, revoked } = setupDownload();
    // 捕获本次回收任务，避免测试结束后留下真实的一分钟计时器。
    const releases: Array<() => void> = [];
    vi.spyOn(globalThis, "setTimeout").mockImplementation((handler) => {
      if (typeof handler === "function") releases.push(() => handler());
      return 0;
    });
    let name = "";
    let href = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
      href = this.href;
      expect(this.isConnected).toBe(true);
    });
    const data = new Uint8Array([9, 1, 2, 8]);
    downloadBuffer(data.subarray(1, 3), "report.xlsx", "application/test");
    expect(name).toBe("report.xlsx");
    expect(href).toBe("blob:download-test");
    expect(document.querySelector('a[download="report.xlsx"]')).toBeNull();
    expect(blobs[0]!.type).toBe("application/test");
    // FileReader 自身可能使用计时器，先恢复浏览器计时能力再读取 Blob。
    vi.mocked(globalThis.setTimeout).mockRestore();
    expect(await readBytes(blobs[0]!)).toEqual([1, 2]);
    expect(revoked).toEqual([]);
    releases.forEach((release) => release());
    expect(revoked).toEqual(["blob:download-test"]);
  });

  // 延迟回收给浏览器读取机会，同时不能永久保留文件资源。
  it("preserves Blob MIME by default and eventually revokes its URL", () => {
    vi.useFakeTimers();
    const { blobs, revoked } = setupDownload();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadBuffer(new Blob(["text"], { type: "text/plain" }), "report.txt");
    expect(blobs[0]!.type).toBe("text/plain");
    expect(revoked).toEqual([]);
    vi.runAllTimers();
    expect(revoked).toEqual(["blob:download-test"]);
  });

  // MIME 相同不应重新包装已有 Blob，避免大文件重复处理。
  it("reuses an existing Blob when the explicit MIME is unchanged", () => {
    vi.useFakeTimers();
    const { blobs } = setupDownload();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const blob = new Blob(["text"], { type: "text/plain" });
    downloadBuffer(blob, "report.txt", "text/plain");
    expect(blobs[0]).toBe(blob);
    vi.runAllTimers();
  });

  // DOM 创建失败发生在 URL 分配之前，不能留下无主的文件资源。
  it("does not allocate a URL if creating the link fails", () => {
    const { blobs, revoked } = setupDownload();
    vi.spyOn(document, "createElement").mockImplementation(() => {
      throw new Error("DOM unavailable");
    });
    expect(() => downloadBuffer(new ArrayBuffer(0), "report.bin")).toThrow(
      "DOM unavailable",
    );
    expect(blobs).toEqual([]);
    expect(revoked).toEqual([]);
  });

  // 下载触发异常时立即释放资源，调用方仍能收到原始错误。
  it("cleans up immediately when the click fails", () => {
    const { revoked } = setupDownload();
    const failure = new Error("download failed");
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw failure;
    });
    expect(() => downloadBuffer(new ArrayBuffer(0), "empty.bin")).toThrow(
      failure,
    );
    expect(document.querySelector('a[download="empty.bin"]')).toBeNull();
    expect(revoked).toEqual(["blob:download-test"]);
  });

  // 空名称不应分配 URL，否则参数错误也可能泄漏文件资源。
  it("rejects blank filenames before allocating a URL", () => {
    const { blobs } = setupDownload();
    expect(() => downloadBuffer(new ArrayBuffer(0), " ")).toThrow(/fileName/);
    expect(blobs).toEqual([]);
  });
});
