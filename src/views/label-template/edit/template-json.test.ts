import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fromTemplateDetailDto,
  parseTemplateDetailDto,
  toTemplateDetailDto,
  toTemplateSaveDto,
} from "@/api/label-template/codec";
import type { TemplateDetailDto } from "@/api/label-template/dto";
import {
  parseTemplateJson,
  serializeTemplateJson,
  TemplateJsonError,
} from "./template-json";

beforeEach(() => {
  // HTTP 下手写 JSON 省略服务端 ID 时，也必须能够生成临时编辑标识。
  vi.stubGlobal("crypto", {
    getRandomValues: crypto.getRandomValues.bind(crypto),
  });
});
afterEach(() => vi.unstubAllGlobals());

/** 覆盖完整接口详情、全局映射和未知配置，验证 JSON 使用真实协议层级。 */
function fixture(): TemplateDetailDto {
  return {
    id: 1,
    templateName: "模板",
    dataTypeId: 2,
    dataTypeName: "图像",
    dataTypeCode: "IMAGE_2D",
    description: "只读描述",
    versionId: 3,
    modelMatchEnabled: 1,
    labels: [
      {
        id: 101,
        labelName: "自定义",
        labelType: "NORMAL",
        annotationToolId: 1,
        annotationToolName: "矩形框",
        labelColor: "#1677ff",
        description: null,
        modelLabelId: 501,
        modelLabelName: "车辆",
        attributes: [
          {
            id: 201,
            attributeName: "枚举",
            config: {
              valueType: "ENUM",
              required: false,
              multiple: true,
              defaultValue: ["a", "b"],
              readonly: true,
              custom: { preserve: [false, 0] },
              constraint: {
                customConstraint: { active: true },
                options: [
                  { label: "甲", value: "a", description: null },
                  { label: "乙", value: "b", description: "说明" },
                ],
              },
            },
          },
          {
            id: 202,
            attributeName: "数值",
            config: {
              valueType: "NUMBER",
              required: true,
              multiple: false,
              defaultValue: 0,
              constraint: { min: 0, max: 100, unit: "m", extra: "keep" },
            },
          },
          {
            id: 203,
            attributeName: "布尔",
            config: {
              valueType: "BOOLEAN",
              required: false,
              multiple: false,
              defaultValue: false,
              constraint: {},
            },
          },
          {
            id: 204,
            attributeName: "JSON",
            config: {
              valueType: "JSON",
              required: false,
              multiple: false,
              defaultValue: '{"ok":true}',
              constraint: {},
            },
          },
        ],
      },
      {
        id: 102,
        labelName: "全局",
        labelType: "GLOBAL",
        modelLabelId: 502,
        attributes: [],
      },
    ],
  };
}

/** 只关注可定位错误，不依赖底层 JSON.parse 的平台文案。 */
function expectError(dto: unknown, path: string, kind: string): void {
  const current = fromTemplateDetailDto(fixture());
  expect(() => parseTemplateJson(JSON.stringify(dto), current)).toThrow(
    TemplateJsonError,
  );
  try {
    parseTemplateJson(JSON.stringify(dto), current);
  } catch (error) {
    expect(error).toMatchObject({
      path,
      messageKey: `labelTemplate.editor.jsonErrors.${kind}`,
    });
  }
}

describe("正式协议 JSON 转换", () => {
  it.each([undefined, null])(
    "JSON 未选择模型 ID=%s，往返后保存省略模型字段",
    (modelLabelId) => {
      const dto = fixture();
      const current = fromTemplateDetailDto(dto);
      dto.labels[1]!.modelLabelId = modelLabelId;
      // 名称快照可能残留，不能据此提交一个未选择的模型关系。
      dto.labels[1]!.modelLabelName = "残留名称";
      const parsed = parseTemplateJson(JSON.stringify(dto), current);
      const payload = toTemplateSaveDto(parsed);
      expect(payload.modelMatchEnabled).toBe(1);
      expect(payload.labels[0]!.modelLabelId).toBe(501);
      expect(payload.labels[1]).not.toHaveProperty("modelLabelId");
      expect(payload.labels[1]).not.toHaveProperty("modelLabelName");
    },
  );

  it("保留非当前类型的动态约束，重复读取不会重建枚举控件标识", () => {
    const dto = fixture();
    dto.labels[0]!.attributes[0]!.config.constraint.min = 0;
    const detail = fromTemplateDetailDto(dto);
    expect(toTemplateDetailDto(detail)).toEqual(dto);
    expect(
      fromTemplateDetailDto(dto).labels[0]!.properties[0]!.options,
    ).toEqual(detail.labels[0]!.properties[0]!.options);
  });

  it("详情与JSON往返保持字段、默认值及未知扩展，枚举不输出前端 ID", () => {
    const dto = fixture();
    const detail = fromTemplateDetailDto(dto);
    expect(toTemplateDetailDto(detail)).toEqual(dto);
    expect(JSON.parse(serializeTemplateJson(detail))).toEqual(dto);
    expect(detail.labels[0]!.properties[0]!.defaultValue).not.toEqual([
      "a",
      "b",
    ]);
    const input = parseTemplateJson(serializeTemplateJson(detail), detail);
    expect(toTemplateDetailDto({ ...detail, ...input })).toEqual(dto);
    expect(input.globalLabels[0]).not.toHaveProperty("toolId");
    expect(input.globalLabels[0]).not.toHaveProperty("toolName");
    expect(input.mappings).toHaveLength(2);
  });

  it("全局无工具可保存，草稿残留工具也不会输出到 JSON 或请求", () => {
    const detail = fromTemplateDetailDto(fixture());
    expect(() => toTemplateSaveDto(detail)).not.toThrow();
    detail.globalLabels[0]!.toolId = "1";
    detail.globalLabels[0]!.toolName = "矩形框";
    for (const dto of [
      toTemplateDetailDto(detail),
      toTemplateSaveDto(detail),
    ]) {
      expect(dto.labels[1]).not.toHaveProperty("annotationToolId");
      expect(dto.labels[1]).not.toHaveProperty("annotationToolName");
      expect(dto.labels[0]!.annotationToolId).toBe(1);
    }
  });

  it.each(["annotationToolId", "annotationToolName"])(
    "JSON 中全局误加 %s 时定位拒绝，不静默丢失",
    (key) => {
      const dto = fixture();
      dto.labels[1] = {
        ...dto.labels[1]!,
        [key]: key === "annotationToolId" ? 1 : "矩形框",
      };
      expectError(dto, `$.labels[1].${key}`, "unknownField");
    },
  );

  it("正式详情中自定义标签不能缺少工具", () => {
    const dto = fixture();
    delete dto.labels[0]!.annotationToolId;
    expectError(dto, "$.labels[0].annotationToolId", "structure");
  });

  it("操作片段省略工具并按 ACTION_SEGMENT 往返，误加工具字段时拒绝", () => {
    const dto = fixture();
    dto.labels.push({
      id: 103,
      labelName: "定位商品",
      labelType: "ACTION_SEGMENT",
      attributes: [],
    });
    const detail = fromTemplateDetailDto(parseTemplateDetailDto(dto));
    expect(detail.actionSegments[0]).toMatchObject({
      id: "103",
      name: "定位商品",
    });
    expect(detail.actionSegments[0]).not.toHaveProperty("toolId");
    const saved = toTemplateSaveDto(detail);
    const action = saved.labels.find(
      (label) => label.labelType === "ACTION_SEGMENT",
    );
    expect(action).toMatchObject({ labelName: "定位商品" });
    expect(action).not.toHaveProperty("annotationToolId");
    expect(action).not.toHaveProperty("annotationToolName");
    dto.labels.at(-1)!.annotationToolId = 1;
    expectError(dto, "$.labels[2].annotationToolId", "unknownField");
  });

  it("保存只发送 PUT 白名单、关闭映射清空，并保持元数据不被修改", () => {
    const detail = fromTemplateDetailDto(fixture());
    const saved = toTemplateSaveDto({ ...detail, modelMatched: false });
    expect(Object.keys(saved)).toEqual([
      "templateName",
      "modelMatchEnabled",
      "labels",
    ]);
    expect(saved.labels[0]).not.toHaveProperty("id");
    expect(saved.labels[0]).not.toHaveProperty("annotationToolName");
    expect(saved.labels[0]!.modelLabelName).toBeNull();
    expect(saved.labels[0]!.attributes[0]).not.toHaveProperty("id");
    expect(saved.labels.every((label) => label.modelLabelId === null)).toBe(
      true,
    );
    expect(detail.mappings).toHaveLength(2);
  });

  it.each([
    "id",
    "dataTypeId",
    "dataTypeName",
    "dataTypeCode",
    "description",
    "versionId",
  ] as const)("元数据 %s 不能通过JSON修改", (key) => {
    const dto = fixture();
    const changed = {
      ...dto,
      [key]: typeof dto[key] === "number" ? 99 : "已修改",
    };
    expectError(changed, `$.${key}`, "unknownField");
  });

  it("JSON 省略 dataTypeCode 不能通过", () => {
    const dto = fixture();
    delete dto.dataTypeCode;
    expectError(dto, "$.dataTypeCode", "structure");
  });

  it("新标签和属性省略ID时生成临时标识，JSON及提交均不输出UUID", () => {
    const dto = fixture();
    delete dto.labels[0]!.id;
    delete dto.labels[0]!.attributes[0]!.id;
    const current = fromTemplateDetailDto(fixture());
    const parsed = parseTemplateJson(JSON.stringify(dto), current);
    expect(parsed.labels[0]!.id).toBeTruthy();
    const next = toTemplateDetailDto({ ...current, ...parsed });
    expect(next.labels[0]).not.toHaveProperty("id");
    expect(next.labels[0]!.attributes[0]).not.toHaveProperty("id");
  });

  it("临时未选工具可以往返JSON，但真实响应和保存拒绝0占位", () => {
    const detail = fromTemplateDetailDto(fixture());
    detail.labels[0]!.toolId = "";
    const text = serializeTemplateJson(detail);
    expect(parseTemplateJson(text, detail).labels[0]!.toolId).toBe("");
    expect(() => parseTemplateDetailDto(JSON.parse(text))).toThrow();
    expect(() => toTemplateSaveDto(detail)).toThrow();
  });

  it("语法、对象及已知字段类型错误在原文处被拦截", () => {
    const current = fromTemplateDetailDto(fixture());
    expect(() => parseTemplateJson("{", current)).toThrow("jsonErrors.syntax");
    expectError(null, "$", "structure");
    expectError(
      { ...fixture(), modelMatchEnabled: true },
      "$.modelMatchEnabled",
      "structure",
    );
    const dto = fixture();
    dto.labels[0]!.attributes[0]!.config.required =
      "false" as unknown as boolean;
    expectError(dto, "$.labels[0].attributes[0].config.required", "structure");
  });

  it("标签和属性重复ID拒绝，不额外禁止重复模型匹配", () => {
    const dto = fixture();
    dto.labels[1]!.id = 101;
    expectError(dto, "$.labels[1].id", "duplicateId");
    dto.labels[1]!.id = 102;
    dto.labels[1]!.modelLabelId = 501;
    expect(() => parseTemplateDetailDto(dto)).not.toThrow();
    dto.labels[1]!.modelLabelId = 502;
    dto.labels[0]!.attributes[1]!.id = 201;
    expectError(dto, "$.labels[0].attributes[1].id", "duplicateId");
  });

  it("枚举值可重复但默认值不能指向歧义值，也不能指向不存在选项", () => {
    const dto = fixture();
    const config = dto.labels[0]!.attributes[0]!.config;
    config.constraint.options![1]!.value = "a";
    config.defaultValue = null;
    expect(toTemplateDetailDto(fromTemplateDetailDto(dto))).toEqual(dto);
    config.defaultValue = ["a"];
    expectError(
      dto,
      "$.labels[0].attributes[0].config.defaultValue",
      "reference",
    );
    config.defaultValue = ["missing"];
    expectError(
      dto,
      "$.labels[0].attributes[0].config.defaultValue",
      "reference",
    );
  });

  it("修改枚举值后保存仍按选中项写值，并保留未知扩展", () => {
    const detail = fromTemplateDetailDto(fixture());
    const property = detail.labels[0]!.properties[0]!;
    property.options![0]!.value = "updated";
    const config = toTemplateSaveDto(detail).labels[0]!.attributes[0]!.config;
    expect(config.defaultValue).toEqual(["updated", "b"]);
    expect(config.custom).toEqual({ preserve: [false, 0] });
    expect(config.constraint.customConstraint).toEqual({ active: true });
  });

  it("空模板与null版本可转换供初次编辑，null描述不变成空字符串", () => {
    const dto = {
      ...fixture(),
      description: null,
      labels: [],
      versionId: null,
    };
    expect(toTemplateDetailDto(fromTemplateDetailDto(dto))).toEqual(dto);
  });
});
