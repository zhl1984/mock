// @vitest-environment node
import { afterAll, bench, describe, vi } from "vitest";
import ExcelJS from "exceljs";
import type { Style } from "exceljs";
import { generateExcelBuffer } from "@/utils/exportExcel/core";
import type {
  ExcelCellInput,
  ExcelSheetOptions,
} from "@/utils/exportExcel/types";

/** 仅记录真实序列化耗时，仍执行原始 ExcelJS 方法，不改生产代码计时接口。 */
interface Sample {
  total: number;
  serialization: number;
  bytes: number;
}

const samples = new Map<string, Sample[]>();
let serialization = 0;
// 原型上的计时包装覆盖 core 创建的真实实例，不需要注入测试接口。
const prototype: ExcelJS.Xlsx = Object.getPrototypeOf(
  new ExcelJS.Workbook().xlsx,
);
const originalWrite = prototype.writeBuffer;
const writeSpy = vi
  .spyOn(prototype, "writeBuffer")
  .mockImplementation(async function (
    this: ExcelJS.Xlsx,
    ...args: Parameters<ExcelJS.Xlsx["writeBuffer"]>
  ) {
    const started = performance.now();
    const bytes = await originalWrite.apply(this, args);
    serialization = performance.now() - started;
    return bytes;
  });

const repeatedStyle: Partial<Style> = { font: { bold: true }, numFmt: "0.00" };
const numericRows = Array.from({ length: 1000 }, (_, y) =>
  // 数据在计时前生成，不将调用方准备数据的成本计入 core。
  Array.from({ length: 20 }, (_, x) => y * 20 + x),
);
const styledRows: ExcelCellInput[][] = numericRows.map((row) =>
  // 复用引用模拟常见的列级格式，而非逐格创建样式。
  row.map((value) => ({ value, style: repeatedStyle })),
);
const scenarios: ExcelSheetOptions[] = [
  // 四种场景分离基础写入、样式组合、覆盖面积和合并数量的影响。
  { sheetName: "uniform", rows: numericRows },
  { sheetName: "shared-style", rows: styledRows },
  {
    sheetName: "large-merge",
    // 整表合并可放大逐格覆盖记录的时间和空间开销。
    rows: numericRows,
    merges: [
      [
        [0, 0],
        [19, 999],
      ],
    ],
  },
  {
    sheetName: "many-merges",
    // 包含 ExcelJS 自身处理大量合并的成本，不只测工具层校验。
    rows: numericRows,
    merges: Array.from(
      { length: 1000 },
      (_, y) =>
        [
          [0, y],
          [9, y],
        ] as const,
    ),
  },
];

/** 中位数降低首次加载、JIT 和垃圾回收对小样本比较的影响。 */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

describe("Excel core 1000 x 20", () => {
  // 固定预热及采样次数，便于比较优化前后的同一口径。
  for (const scenario of scenarios) {
    bench(
      scenario.sheetName,
      async () => {
        const started = performance.now();
        const bytes = await generateExcelBuffer([scenario]);
        const history = samples.get(scenario.sheetName) ?? [];
        history.push({
          total: performance.now() - started,
          serialization,
          bytes: bytes.byteLength,
        });
        samples.set(scenario.sheetName, history);
      },
      { iterations: 7, time: 0, warmupIterations: 2, warmupTime: 0 },
    );
  }
});

afterAll(() => {
  // 恢复原型方法，避免影响同进程其他基准。
  writeSpy.mockRestore();
  for (const [name, all] of samples) {
    // 各场景去掉最初两次预热；写入耗时包含校验、缓存命中和工作簿构建。
    const history = all.slice(2);
    console.log(
      JSON.stringify({
        scenario: name,
        samples: history.length,
        totalMs: median(history.map((item) => item.total)),
        prepareAndWriteMs: median(
          history.map((item) => item.total - item.serialization),
        ),
        serializationMs: median(history.map((item) => item.serialization)),
        // ZIP 元数据可使文件大小略有波动，不以字节数证明性能收益。
        bytes: history[history.length - 1]?.bytes,
      }),
    );
  }
});
