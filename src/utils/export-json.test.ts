import { afterEach, describe, expect, it, vi } from "vitest";
import { exportJson } from "@/utils/export-json";

/** jsdom 不实现 Object URL，替身记录实际交给浏览器的 Blob。 */
function stubDownloads(): Blob[] {
  const blobs: Blob[] = [];
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob);
      return "blob:json-export";
    },
    revokeObjectURL: vi.fn(),
  });
  return blobs;
}

/** 读取下载内容，确认格式化结果而不是只检查调用参数。 */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe("exportJson", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("按模板名称下载缩进 JSON，并补上扩展名", async () => {
    const blobs = stubDownloads();
    let fileName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download;
    });
    exportJson({
      fileName: " 具身智能标签模板 ",
      data: { templateName: "具身智能标签模板", labels: [] },
    });
    expect(fileName).toBe("具身智能标签模板.json");
    expect(blobs[0]?.type).toBe("application/json");
    expect(await readText(blobs[0]!)).toBe(
      `${JSON.stringify({ templateName: "具身智能标签模板", labels: [] }, null, 2)}`,
    );
  });

  it("已有扩展名和文件名保留字符时不重复追加或写入非法字符", () => {
    stubDownloads();
    let fileName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download;
    });
    exportJson({ fileName: "模板/副本.json", data: { ok: true } });
    expect(fileName).toBe("模板_副本.json");
  });

  it("空白名称和无法序列化的数据不创建下载链接", () => {
    stubDownloads();
    expect(() => exportJson({ fileName: " ", data: {} })).toThrow(/fileName/);
    expect(() => exportJson({ fileName: "模板", data: undefined })).toThrow(
      /data/,
    );
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
