import ExcelJS from "exceljs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportTableExcel } from "@/utils/exportExcel";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("exportTableExcel", () => {
  // 组合入口必须生成真实 XLSX，并将默认后缀和 MIME 交给浏览器下载。
  it("converts multiple tables and downloads one workbook", async () => {
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    vi.stubGlobal("URL", {
      createObjectURL: (blob: Blob) => {
        blobs.push(blob);
        return "blob:table-export";
      },
      revokeObjectURL: (url: string) => revoked.push(url),
    });
    let fileName = "";
    let href = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download;
      href = this.href;
    });
    await exportTableExcel({
      fileName: "任务导出",
      sheets: [
        {
          sheetName: "任务",
          columns: [{ title: "名称", dataIndex: "name" }],
          tableData: [{ name: "A" }],
        },
        {
          sheetName: "统计",
          columns: [{ title: "数量", dataIndex: "count" }],
          tableData: [{ count: 2 }],
        },
      ],
    });
    expect(fileName).toBe("任务导出.xlsx");
    expect(href).toBe("blob:table-export");
    expect(blobs[0]!.type).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await blobs[0]!.arrayBuffer());
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "任务",
      "统计",
    ]);
    expect(workbook.worksheets[0]!.getCell("A2").value).toBe("A");
    expect(workbook.worksheets[1]!.getCell("A2").value).toBe(2);
    expect(revoked).toEqual([]);
  });

  // 空文件名和空 Sheet 在 core/download 边界被拒绝，不能产生下载 URL。
  it("rejects invalid options before downloading", async () => {
    const createObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    await expect(
      exportTableExcel({ fileName: " ", sheets: [] }),
    ).rejects.toThrow(/fileName|sheets/);
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});
