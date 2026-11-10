import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
} from "@/test/mock-file-storage";

useMockFileStorage();

import { createLabelTemplateMock } from "./mock-data";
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
  afterEach(() => vi.unstubAllEnvs());
  it("发布模式可保存响应式模板规则草稿且不请求Mock文件接口", async () => {
    const original = await getLabelTemplateEditorData("0001");
    const data = ref({
      ...original,
      labelRuleBindings: [{ labelId: "car", enabled: false, ruleIds: [7] }],
    });
    vi.stubEnv("DEV", false);
    const fetch = vi.spyOn(window, "fetch");
    await saveLabelTemplateEditorData("remote-binding-test", data.value);
    expect(
      (await getLabelTemplateEditorData("remote-binding-test"))
        .labelRuleBindings,
    ).toEqual(data.value.labelRuleBindings);
    expect(fetch).not.toHaveBeenCalled();
    fetch.mockRestore();
  });
  it("旧快照默认无启用项，JSON导出解析和重读保留规则ID及关闭状态", async () => {
    const original = await getLabelTemplateEditorData("0001");
    expect(original.labelRuleBindings ?? []).toEqual([]);
    const data = {
      ...original,
      labelRuleBindings: [{ labelId: "car", enabled: false, ruleIds: [-2, 7] }],
    };
    await saveLabelTemplateEditorData("0001", data);
    expect(
      (await getLabelTemplateEditorData("0001")).labelRuleBindings,
    ).toEqual(data.labelRuleBindings);
    expect(
      parseLabelTemplateEditorJson(JSON.stringify(data))?.labelRuleBindings,
    ).toEqual(data.labelRuleBindings);
    expect(
      parseLabelTemplateEditorJson(
        JSON.stringify({
          ...data,
          labelRuleBindings: [
            { labelId: "car", enabled: true, ruleIds: [7, 7] },
          ],
        }),
      ),
    ).toBeNull();
  });
  it("图像分类的具身智能模板首次编辑使用具身布局并保存回显", async () => {
    const item = await createLabelTemplateMock({
      name: "动作配置",
      category: "image",
      dataType: "embodied-ai",
      description: "",
    });
    const data = await getLabelTemplateEditorData(item.id);
    expect(data).toMatchObject({
      editorKind: "embodied",
      name: "动作配置",
      labels: [],
      globalLabels: [],
    });
    await saveLabelTemplateEditorData(item.id, data);
    expect((await getLabelTemplateEditorData(item.id)).editorKind).toBe(
      "embodied",
    );
  });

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
        name: "旧模板",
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
        name: "旧模板",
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
    data.name = "持久化模板";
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
