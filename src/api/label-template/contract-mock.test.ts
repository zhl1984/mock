import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestLabelTemplateMock,
  resetLabelTemplateContractMock,
  setLabelTemplateMockLocked,
} from "./contract-mock";
import { getModelLabels, getTools, getTypes } from "./candidates";
import { fromTemplateDetailDto, toTemplateSaveDto } from "./codec";
import type {
  TemplateDetailDto,
  TemplatePageDto,
  TemplateSaveDto,
} from "./dto";

// 共享类型使用真实候选方法；隔离无关 HTTP 模块及其路由依赖。
vi.mock("@/api/http", () => ({ default: {}, getHttpResponseMessage: vi.fn() }));

beforeEach(async () => {
  setActivePinia(createPinia());
  await resetLabelTemplateContractMock();
});

/** 经公开端点创建无版本模板，后续断言不依赖内存实现。 */
async function create(templateName = "测试模板") {
  const result = await requestLabelTemplateMock({
    method: "POST",
    path: "/label-templates",
    data: { templateName, dataTypeId: 1, description: "测试描述" },
    creatorName: "测试用户",
  });
  expect(result.code).toBe("0");
  return (result.data as { templateId: number }).templateId;
}

/** 读取详情响应，便于比较版本与接口新增 ID。 */
async function detail(id: number, versionId?: number) {
  const result = await requestLabelTemplateMock({
    method: "GET",
    path: `/label-templates/${id}`,
    params: { versionId },
  });
  expect(result.code).toBe("0");
  return result.data as TemplateDetailDto;
}

/** 使用普通和全局标签覆盖统一保存与模型必填规则。 */
function input(): TemplateSaveDto {
  return {
    templateName: "测试模板",
    modelMatchEnabled: 1,
    labels: [
      {
        labelName: "普通",
        labelType: "NORMAL",
        annotationToolId: 1,
        modelLabelId: 10001,
        modelLabelName: "car",
        attributes: [
          {
            attributeName: "文本",
            config: {
              valueType: "TEXT",
              required: false,
              multiple: false,
              defaultValue: "",
              constraint: {},
              vendorConfig: { enabled: true },
            },
          },
        ],
      },
      {
        labelName: "全局",
        labelType: "GLOBAL",
        modelLabelId: 10002,
        modelLabelName: "person",
        attributes: [],
      },
    ],
  };
}

/** 保存统一走 PUT，便于断言校验失败时版本不增长。 */
function save(id: number, data: unknown) {
  return requestLabelTemplateMock({
    method: "PUT",
    path: `/label-templates/${id}`,
    data,
  });
}

describe("标签模板 OpenAPI 内存 mock", () => {
  it("12 个详情样例经表单转换和 PUT/GET 往返保持配置、默认值和关系", async () => {
    for (let id = 1; id <= 12; id++) {
      const original = await detail(id);
      const model = fromTemplateDetailDto(original);
      const payload = toTemplateSaveDto(model);
      const global = payload.labels.find(
        (label) => label.labelType === "GLOBAL",
      )!;
      expect(global).not.toHaveProperty("annotationToolId");
      expect(global).not.toHaveProperty("annotationToolName");
      expect(
        payload.labels[0]!.attributes.map((entry) => entry.config.defaultValue),
      ).toEqual(["", 0, null, false, "moving", "{}"]);
      expect((await save(id, payload)).code).toBe("0");
      const saved = await detail(id);
      expect(saved.versionId).toBe(2);
      const savedGlobal = saved.labels.find(
        (label) => label.labelType === "GLOBAL",
      )!;
      expect(savedGlobal).not.toHaveProperty("annotationToolId");
      expect(savedGlobal).not.toHaveProperty("annotationToolName");
      const reread = fromTemplateDetailDto(saved);
      expect(toTemplateSaveDto(reread)).toEqual(payload);
      expect(reread.mappings.map((mapping) => mapping.modelLabelName)).toEqual(
        original.modelMatchEnabled ? ["car", "person"] : [],
      );
      model.modelMatched = false;
      expect((await save(id, toTemplateSaveDto(model))).code).toBe("0");
      expect(fromTemplateDetailDto(await detail(id)).mappings).toEqual([]);
      expect((await detail(id, 1)).labels).toEqual(original.labels);
    }
  });

  it.each([
    { readonly: "false" },
    { constraint: { min: "0" } },
    { constraint: { max: Infinity } },
    { constraint: { unit: 1 } },
    { constraint: { options: "非法选项" } },
    { constraint: { options: [{ label: "选项", value: "1" }] } },
  ])("已知扩展结构错误不能保存后污染可读取详情：%j", async (extension) => {
    const id = await create();
    const data = input();
    Object.assign(data.labels[0]!.attributes[0]!.config, extension);
    expect((await save(id, data)).code).toBe("LABEL_TEMPLATE_SAVE_INVALID");
    expect(fromTemplateDetailDto(await detail(id)).versionId).toBe(null);
  });

  it("创建无版本，首次保存 V1，后续保存重建 ID 并隔离历史", async () => {
    const id = await create();
    expect(await detail(id)).toMatchObject({
      versionId: null,
      modelMatchEnabled: 0,
      labels: [],
    });
    const data = input();
    expect(await save(id, data)).toMatchObject({
      code: "0",
      data: { templateId: id, versionId: 1 },
    });
    const first = await detail(id);
    data.labels[0]!.labelName = "普通修改";
    expect(await save(id, data)).toMatchObject({ data: { versionId: 2 } });
    const second = await detail(id);
    expect(second.labels[0]!.id).not.toBe(first.labels[0]!.id);
    expect(second.labels[0]!.attributes[0]!.id).not.toBe(
      first.labels[0]!.attributes[0]!.id,
    );
    expect((await detail(id, 1)).labels).toEqual(first.labels);
    second.labels[0]!.attributes[0]!.config.vendorConfig = "外部修改";
    expect(
      (await detail(id, 2)).labels[0]!.attributes[0]!.config.vendorConfig,
    ).toEqual({ enabled: true });
    expect(
      await requestLabelTemplateMock({
        method: "GET",
        path: `/label-templates/${id}`,
        params: { versionId: 999 },
      }),
    ).toMatchObject({ code: "LABEL_TEMPLATE_NOT_FOUND" });
  });

  it("关闭匹配保存后返回 null 关系，历史仍保留原关系", async () => {
    const id = await create();
    const data = input();
    await save(id, data);
    data.modelMatchEnabled = 0;
    await save(id, data);
    expect(
      (await detail(id)).labels.every(
        (label) => label.modelLabelId === null && label.modelLabelName === null,
      ),
    ).toBe(true);
    expect((await detail(id, 1)).labels[0]!.modelLabelId).toBe(10001);
  });

  it.each([
    [
      "空标签",
      (data: TemplateSaveDto) => {
        data.labels = [];
      },
    ],
    [
      "跨组重名",
      (data: TemplateSaveDto) => {
        data.labels[1]!.labelName = data.labels[0]!.labelName;
      },
    ],
    [
      "全局携带工具 ID",
      (data: TemplateSaveDto) => {
        data.labels[1]!.annotationToolId = 1;
      },
    ],
    [
      "全局携带工具名称",
      (data: TemplateSaveDto) => {
        data.labels[1]!.annotationToolName = "矩形框";
      },
    ],
    [
      "普通工具缺失",
      (data: TemplateSaveDto) => {
        delete data.labels[0]!.annotationToolId;
      },
    ],
    [
      "全局未匹配",
      (data: TemplateSaveDto) => {
        data.labels[1]!.modelLabelId = null;
      },
    ],
    [
      "模型不存在",
      (data: TemplateSaveDto) => {
        data.labels[0]!.modelLabelId = 999;
      },
    ],
    [
      "同标签属性重名",
      (data: TemplateSaveDto) => {
        data.labels[0]!.attributes.push({ ...data.labels[0]!.attributes[0]! });
      },
    ],
    [
      "名称超长",
      (data: TemplateSaveDto) => {
        data.templateName = "名".repeat(51);
      },
    ],
  ])("%s 时不修改已存数据或生成版本", async (_name, change) => {
    const id = await create();
    const data = input();
    await save(id, data);
    const before = await detail(id);
    change(data);
    expect(await save(id, data)).toMatchObject({
      code: "LABEL_TEMPLATE_SAVE_INVALID",
    });
    expect(await detail(id)).toEqual(before);
  });

  it("六种属性保留 0、false、空值和扩展，枚举实际 value 支持多选", async () => {
    const sample = await detail(1);
    const attributes = sample.labels[0]!.attributes;
    expect(attributes.map((attribute) => attribute.config.valueType)).toEqual([
      "TEXT",
      "NUMBER",
      "DATE",
      "BOOLEAN",
      "ENUM",
      "JSON",
    ]);
    expect(
      attributes.map((attribute) => attribute.config.defaultValue),
    ).toEqual(["", 0, null, false, "moving", "{}"]);
    const enumeration = attributes.find(
      (attribute) => attribute.config.valueType === "ENUM",
    )!;
    enumeration.config.multiple = true;
    enumeration.config.defaultValue = ["moving", "still"];
    expect((await save(1, sample)).code).toBe("0");
    expect(
      (await detail(1)).labels[0]!.attributes[4]!.config.defaultValue,
    ).toEqual(["moving", "still"]);
    enumeration.config.defaultValue = ["missing"];
    expect((await save(1, sample)).code).toBe("LABEL_TEMPLATE_SAVE_INVALID");
  });

  it("枚举允许空选项和空字符串，重复实际值只在默认项引用歧义时拦截", async () => {
    const id = await create();
    const data = input();
    const config = data.labels[0]!.attributes[0]!.config;
    Object.assign(config, {
      valueType: "ENUM",
      defaultValue: null,
      constraint: { options: [] },
    });
    expect((await save(id, data)).code).toBe("0");
    config.constraint.options = [{ label: "", value: "", description: null }];
    config.defaultValue = "";
    expect((await save(id, data)).code).toBe("0");
    config.constraint.options.push({
      label: "第二项",
      value: "",
      description: null,
    });
    config.defaultValue = null;
    expect((await save(id, data)).code).toBe("0");
    config.defaultValue = "";
    expect((await save(id, data)).code).toBe("LABEL_TEMPLATE_SAVE_INVALID");
  });

  it.each([
    ["NUMBER", "0"],
    ["BOOLEAN", "false"],
    ["TEXT", 1],
    ["DATE", false],
    ["JSON", "{"],
  ])("拒绝 %s 类型错误的默认值", async (valueType, defaultValue) => {
    const id = await create();
    const data = input();
    Object.assign(data.labels[0]!.attributes[0]!.config, {
      valueType,
      defaultValue,
    });
    expect((await save(id, data)).code).toBe("LABEL_TEMPLATE_SAVE_INVALID");
    expect((await detail(id)).versionId).toBe(null);
  });

  it("列表只按名称关键词分页，并校验分页边界", async () => {
    await create("仅此搜索名字");
    const result = await requestLabelTemplateMock({
      method: "GET",
      path: "/label-templates",
      params: { pageNo: 1, pageSize: 2, keyword: "搜索" },
    });
    expect(result.data).toMatchObject({
      pageNo: 1,
      pageSize: 2,
      total: 1,
      list: [{ creatorName: "测试用户", modelMatchEnabled: 0 }],
    });
    for (const params of [
      { pageNo: 0, pageSize: 20 },
      { pageNo: 1, pageSize: 101 },
      { pageNo: 1.5, pageSize: 20 },
    ]) {
      expect(
        (
          await requestLabelTemplateMock({
            method: "GET",
            path: "/label-templates",
            params,
          })
        ).code,
      ).toBe("PARAMETER_ERROR");
    }
  });

  it("逻辑删除后详情不可访问，列表不返回且名称可复用", async () => {
    const id = await create();
    await save(id, input());
    expect(
      await requestLabelTemplateMock({
        method: "DELETE",
        path: `/label-templates/${id}`,
      }),
    ).toMatchObject({ code: "0", data: true });
    expect(
      (
        await requestLabelTemplateMock({
          method: "GET",
          path: `/label-templates/${id}`,
          params: { versionId: 1 },
        })
      ).code,
    ).toBe("LABEL_TEMPLATE_NOT_FOUND");
    const list = await requestLabelTemplateMock({
      method: "GET",
      path: "/label-templates",
      params: { pageNo: 1, pageSize: 100 },
    });
    expect(
      (list.data as TemplatePageDto).list.some((entry) => entry.id === id),
    ).toBe(false);
    expect(await create()).not.toBe(id);
  });

  it("名称冲突和基础字段长度失败不创建记录", async () => {
    const id = await create();
    const first = await detail(id);
    for (const [data, code] of [
      [
        { templateName: first.templateName, dataTypeId: 1 },
        "LABEL_TEMPLATE_NAME_DUPLICATED",
      ],
      [
        { templateName: "名".repeat(51), dataTypeId: 1 },
        "LABEL_TEMPLATE_SAVE_INVALID",
      ],
      [
        {
          templateName: "描述超长",
          dataTypeId: 1,
          description: "述".repeat(201),
        },
        "LABEL_TEMPLATE_SAVE_INVALID",
      ],
      [
        { templateName: "类型错误", dataTypeId: 999 },
        "LABEL_TEMPLATE_SAVE_INVALID",
      ],
    ] as const) {
      expect(
        (
          await requestLabelTemplateMock({
            method: "POST",
            path: "/label-templates",
            data,
          })
        ).code,
      ).toBe(code);
    }
    expect((await save(1, input())).code).toBe(
      "LABEL_TEMPLATE_NAME_DUPLICATED",
    );
  });

  it("锁定保存与删除都返回业务失败，解除后可继续", async () => {
    const id = await create();
    setLabelTemplateMockLocked(id, true);
    expect((await save(id, input())).code).toBe(
      "LABEL_TEMPLATE_LOCKED_BY_PROJECT",
    );
    expect(
      (
        await requestLabelTemplateMock({
          method: "DELETE",
          path: `/label-templates/${id}`,
        })
      ).code,
    ).toBe("LABEL_TEMPLATE_LOCKED_BY_PROJECT");
    expect((await detail(id)).versionId).toBe(null);
    setLabelTemplateMockLocked(id, false);
    expect((await save(id, input())).code).toBe("0");
  });

  it("不造文档外端点，候选对象与调用方隔离", async () => {
    expect(
      (
        await requestLabelTemplateMock({
          method: "GET",
          path: "/label-templates/types",
        })
      ).code,
    ).toBe("LABEL_TEMPLATE_NOT_FOUND");
    const groups = getTypes();
    groups[0]!.types[0]!.name = "修改";
    expect(getTypes()[0]!.types[0]!.name).not.toBe("修改");
    expect(getTools("1")).toEqual([{ id: "1", name: "矩形框" }]);
    expect(getModelLabels("1")[0]!.id).toBe("10001");
    expect(getTools("missing")).toEqual([]);
    expect(getModelLabels("missing")).toEqual([]);
  });
});
