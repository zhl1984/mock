import { beforeEach, describe, expect, it } from "vitest";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();

import {
  getLabelTemplateEditorData,
  parseLabelTemplateEditorJson,
  saveLabelTemplateEditorData,
} from "./editor-model";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("label template editor model", () => {
  it("初始样例提供默认属性，旧草稿和 JSON 导入保留空属性列表", async () => {
    const data = await getLabelTemplateEditorData("0001");
    expect(data.labels.every((item) => item.attributes.length === 1)).toBe(
      true,
    );
    data.labels[0]!.attributes = [];
    data.globalLabels[0]!.attributes = [];
    const json = JSON.stringify(data);
    sessionStorage.setItem("label-template-editor:0001", json);
    expect(
      (await getLabelTemplateEditorData("0001")).labels[0]!.attributes,
    ).toHaveLength(0);
    expect(
      (await getLabelTemplateEditorData("0001")).globalLabels[0]!.attributes,
    ).toHaveLength(0);
    expect(parseLabelTemplateEditorJson(json)?.labels[0]?.attributes).toEqual(
      [],
    );
    expect(
      parseLabelTemplateEditorJson(json)?.globalLabels[0]?.attributes,
    ).toEqual([]);
    expect(data.labels[0]!.attributes).toHaveLength(0);
    expect(
      parseLabelTemplateEditorJson(json)?.labels[1]?.attributes[0],
    ).toMatchObject({ type: "text", displayName: "" });
  });

  it("将旧版单选属性迁移为枚举，并复用原子级选项", async () => {
    sessionStorage.setItem(
      "label-template-editor:legacy",
      JSON.stringify({
        name: "旧模版",
        labels: [],
        globalLabels: [
          {
            id: "global-1",
            displayName: "车头",
            exportName: "headstock",
            color: "#13a987",
            attributes: [
              {
                id: "attribute-1",
                displayName: "是否车头",
                exportName: "is_headstock",
                type: "single",
                children: [
                  {
                    id: "yes",
                    displayName: "是",
                    exportName: "yes",
                    isDefault: true,
                  },
                ],
              },
            ],
            keypointAttributes: [],
            constraintMode: "range",
            constraints: {
              length: ["", ""],
              width: ["", ""],
              area: ["", ""],
              points: ["", ""],
            },
          },
        ],
        modelMatchingEnabled: false,
        modelLabelMatches: [],
      }),
    );

    const attribute = (await getLabelTemplateEditorData("legacy"))
      .globalLabels[0]!.attributes[0]!;
    expect(attribute.type).toBe("enum");
    expect(attribute.optionsMultiple).toBe(false);
    expect(attribute.children[0]).toMatchObject({
      displayName: "是",
      value: "yes",
      description: "",
      isDefault: true,
    });
  });

  it("将旧版多选和输入类型分别迁移为枚举多选和文本", async () => {
    const createAttribute = (type: "multiple" | "input") => ({
      id: type,
      displayName: type,
      exportName: type,
      type,
      children: [],
    });
    sessionStorage.setItem(
      "label-template-editor:legacy-types",
      JSON.stringify({
        name: "旧模版",
        labels: [
          {
            id: "label-1",
            displayName: "目标",
            exportName: "target",
            color: "#1677ff",
            tool: "rectangle",
            attributes: [createAttribute("multiple"), createAttribute("input")],
            keypointAttributes: [],
            constraintMode: "range",
            constraints: {
              length: ["", ""],
              width: ["", ""],
              area: ["", ""],
              points: ["", ""],
            },
          },
        ],
        globalLabels: [],
        modelMatchingEnabled: false,
        modelLabelMatches: [],
      }),
    );

    const [multiple, input] = (await getLabelTemplateEditorData("legacy-types"))
      .labels[0]!.attributes;
    expect(multiple).toMatchObject({ type: "enum", optionsMultiple: true });
    expect(input).toMatchObject({ type: "text", optionsMultiple: false });
  });
});

describe("label template editor persistence", () => {
  it("保存完整编辑数据后清空会话仍能恢复", async () => {
    const data = await getLabelTemplateEditorData("0001");
    data.name = "持久化模版";
    data.labels[0]!.color = "#123456";
    data.modelMatchingEnabled = true;
    data.modelLabelMatches = [{ labelId: "car", modelLabel: "car" }];
    await saveLabelTemplateEditorData("0001", data);
    sessionStorage.clear();
    expect(await getLabelTemplateEditorData("0001")).toEqual(data);
  });

  it("旧编辑数据只在首次读取时迁移并保留主动清空的列表", async () => {
    const data = await getLabelTemplateEditorData("0001");
    data.labels = [];
    data.globalLabels = [];
    sessionStorage.setItem("label-template-editor:0001", JSON.stringify(data));
    expect(await getLabelTemplateEditorData("0001")).toEqual(data);
    sessionStorage.clear();
    expect(await getLabelTemplateEditorData("0001")).toEqual(data);
  });

  it("损坏编辑数据不被默认样例覆盖", async () => {
    await writeTestMockRecord("label-template-editor:0001", {});
    await expect(getLabelTemplateEditorData("0001")).rejects.toThrow();
    expect(await readTestMockRecord("label-template-editor:0001")).toEqual({});
  });
});
