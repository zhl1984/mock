import { describe, expect, it } from "vitest";
import {
  buildDynamicJsonTable,
  buildModelTestCsv,
  formatElapsedDisplay,
  formatJsonOutput,
  parseModelAnnotationTargets,
  summarizeJsonOutput,
} from "./utils";

describe("model-test utils", () => {
  it("解析像素坐标、Markdown 代码块与嵌套属性", () => {
    const raw = `\`\`\`json
[
  {
    "labelName": "乘用车",
    "bbox": [100, 120, 320, 420],
    "confidence": 0.95,
    "attributes": { "color": "白色", "occlusion": "无" }
  }
]
\`\`\``;
    const targets = parseModelAnnotationTargets(raw, {
      width: 1000,
      height: 800,
    });
    expect(targets).toHaveLength(1);
    expect(targets[0].label).toBe("乘用车");
    expect(targets[0].bbox).toEqual([100, 120, 320, 420]);
    expect(targets[0].attributes).toEqual([
      ["confidence", "0.95"],
      ["color", "白色"],
      ["occlusion", "无"],
    ]);
  });

  it("按归一化网格与 0-1 比例坐标还原像素矩形框并过滤无效框", () => {
    const gridTargets = parseModelAnnotationTargets(
      JSON.stringify({
        objects: [
          { label: "行人", bbox_2d: [100, 200, 300, 600] },
          { label: "无效框", bbox_2d: [500, 200, 400, 600] },
        ],
      }),
      { width: 800, height: 600 },
      1000,
    );
    expect(gridTargets).toHaveLength(1);
    expect(gridTargets[0].bbox).toEqual([80, 120, 240, 360]);

    const ratioTargets = parseModelAnnotationTargets(
      JSON.stringify([{ category: "锥桶", box: [0.25, 0.5, 0.5, 0.75] }]),
      { width: 400, height: 200 },
    );
    expect(ratioTargets).toHaveLength(1);
    expect(ratioTargets[0].bbox).toEqual([100, 100, 200, 150]);
  });

  it("按模型返回的 JSON 结构动态展开表格列与扁平属性", () => {
    const table = buildDynamicJsonTable(
      JSON.stringify({
        detections: [
          {
            labelName: "乘用车",
            bbox: [10, 20, 100, 200],
            attributes: { color: "黑色", lane: "左侧" },
          },
          {
            labelName: "行人",
            bbox: [300, 100, 350, 240],
            confidence: 0.91,
          },
        ],
      }),
    );

    expect(table.rows).toHaveLength(2);
    expect(table.columns.map((column) => column.dataIndex)).toEqual([
      "labelName",
      "bbox",
      "attr_color",
      "attr_lane",
      "confidence",
    ]);
    expect(table.rows[0].attr_color).toBe("黑色");
    expect(table.rows[1].confidence).toBe("0.91");
  });

  it("格式化耗时、JSON 美化与摘要截断", () => {
    expect(formatElapsedDisplay(null)).toBe("-");
    expect(formatElapsedDisplay(342.4)).toBe("342 ms");
    expect(formatElapsedDisplay(1580)).toBe("1.58 s");
    expect(formatJsonOutput('```json\n{"ok":true}\n```')).toBe(
      '{\n  "ok": true\n}',
    );
    expect(summarizeJsonOutput('{"a":1}', 20)).toBe('{ "a": 1 }');
    expect(summarizeJsonOutput("", 20)).toBe("-");
  });

  it("解析标准 COCO JSON 坐标并在动态表格中关联类别名称", () => {
    const coco = JSON.stringify({
      images: [{ id: 1, file_name: "road.jpg", width: 800, height: 600 }],
      annotations: [
        {
          id: 1,
          image_id: 1,
          category_id: 1,
          labelName: "小轿车1",
          bbox: [100, 120, 200, 180],
          area: 36000,
          iscrowd: 0,
          attributes: { color: "白色" },
        },
      ],
      categories: [{ id: 1, name: "小轿车" }],
    });

    const targets = parseModelAnnotationTargets(coco, {
      width: 800,
      height: 600,
    });
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({
      label: "小轿车1",
      bbox: [100, 120, 300, 300],
      attributes: [["color", "白色"]],
    });

    const table = buildDynamicJsonTable(coco);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0].categoryName).toBe("小轿车");
    expect(table.rows[0].attr_color).toBe("白色");
  });

  it("生成带 UTF-8 BOM 的 CSV，将提示词置于序号前一列并正确转义引号与换行", () => {
    const coco = JSON.stringify({
      images: [{ id: 1, file_name: "sample.png", width: 100, height: 100 }],
      annotations: [],
      categories: [],
    });
    const csv = buildModelTestCsv([
      {
        id: "row-1",
        filePath: "sample.png",
        originalImageUrl: "blob:sample",
        annotatedImageUrl: "blob:sample",
        annotationJson: coco,
        elapsedMs: 320,
        elapsedMsDisplay: "320 ms",
        annotationJsonDisplay: "{...}",
        targetCount: 0,
        modelName: "Qwen4-35B",
        apiEndpoint: "https://example.com/v1",
        prompt: '第一行\n包含"引号",和逗号',
        status: "success",
        mode: "live",
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const body = csv.slice(1);
    expect(
      body.startsWith(
        "提示词,序号,模型名称,图片名称,标注信息（json）,耗时\r\n",
      ),
    ).toBe(true);
    expect(body).toContain(
      '"第一行\n包含""引号"",和逗号",1,Qwen4-35B,sample.png,',
    );
    expect(body).toContain('"{""images"":');
  });
});
