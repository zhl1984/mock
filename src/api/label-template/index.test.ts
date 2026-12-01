import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LabelTemplateQuery } from "./index";
import type {
  TemplateDetailDto,
  TemplateMockRequest,
  TemplatePageDto,
  TemplateSaveDto,
} from "./dto";
import type { AxiosRequestConfig } from "axios";

vi.mock("@/locales", () => ({
  i18n: {
    global: {
      t: (key: string, values?: Record<string, unknown>) =>
        key === "labelTemplate.copySuffix"
          ? "副本"
          : `${key}${values ? JSON.stringify(values) : ""}`,
    },
  },
}));

// 在 HTTP 边界隔离网络；生产 API 必须经过相同的请求配置和响应解析。
vi.mock("@/api/http", () => ({
  default: { request: vi.fn() },
  getHttpResponseMessage: vi.fn(),
}));
// 候选提供方独立维护，本组测试只验证缓存复用与类型 ID 透传。
vi.mock("@/api/project", async () => {
  const { projectTypeFixtures } = await import("./contract-test-fixtures");
  return {
    getProjectTypeOptionsApi: vi.fn(async () =>
      structuredClone(projectTypeFixtures),
    ),
  };
});
beforeEach(async () => {
  vi.resetModules();
  const { createPinia, setActivePinia } = await import("pinia");
  setActivePinia(createPinia());
  vi.stubEnv("DEV", true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** 只覆盖指定查询条件，保留与页面相同的默认分页输入。 */
const query = (
  overrides: Partial<LabelTemplateQuery> = {},
): LabelTemplateQuery => ({
  keyword: "",
  pageNo: 1,
  pageSize: 20,
  ...overrides,
});
/** 每例独立协议夹具，HTTP mock 模拟 Axios 包装，禁止实际发网请求。 */
async function setup() {
  const mock = await import("./contract-mock");
  const http = (await import("@/api/http")).default;
  const original = async (input: AxiosRequestConfig): Promise<unknown> => ({
    data: await mock.requestLabelTemplateMock({
      method: input.method as TemplateMockRequest["method"],
      path: input.url!,
      params: input.params,
      data: input.data,
    }),
  });
  const request = vi.mocked(http.request);
  request.mockReset();
  request.mockImplementation(original);
  return { api: await import("./index"), mock, request, original };
}
/** 成功及业务错误均有 Axios 包装，HTTP 状态不代替业务码判断。 */
const response = (value: unknown) => ({ data: value });

describe("标签模板协议 API", { timeout: 30000 }, () => {
  it("生产通过真实 HTTP 传输契约，联调 404 不跳转页面", async () => {
    const { api, request } = await setup();
    vi.stubEnv("DEV", false);
    expect((await api.getLabelTemplateListApi(query())).total).toBe(12);
    const created = await api.createLabelTemplateApi({
      name: "生产模板",
      typeId: "1",
      description: "",
    });
    expect(created.id).toBe("13");
    await api.getLabelTemplateDetailApi("1");
    await api.copyLabelTemplateApi(created.id);
    const detail = await api.getLabelTemplateDetailApi("1");
    await api.saveLabelTemplateApi("1", detail);
    await api.deleteLabelTemplateApi(created.id);
    expect(new Set(request.mock.calls.map(([input]) => input.method))).toEqual(
      new Set(["GET", "POST", "PUT", "DELETE"]),
    );
    for (const [input] of request.mock.calls) {
      expect(input.redirectOnNotFound).toBe(false);
      expect(input.skipError).toBe(true);
      expect(input).not.toHaveProperty("creatorName");
    }
  });

  it("共享项目类型 ID 原样创建，候选重复读取不会重置模板", async () => {
    const project = await import("@/api/project");
    const categories = await project.getProjectTypeOptionsApi();
    const source = vi.spyOn(project, "getProjectTypeOptionsApi");
    source.mockClear();
    const { api, request } = await setup();
    const { useProjectTypeStore } = await import("@/stores/project-type");
    await useProjectTypeStore().initialize();
    const groups = await api.getLabelTemplateTypesApi();
    expect(groups).toEqual(
      categories.map((category) => ({
        id: category.categoryCode,
        name: category.categoryName,
        types: category.options.map((option) => ({
          id: String(option.id),
          name: option.typeName,
          description: option.description,
          typeCode: option.typeCode,
        })),
      })),
    );
    for (const category of categories) {
      for (const option of category.options) {
        const created = await api.createLabelTemplateApi({
          name: `共享类型模板${option.id}`,
          typeId: String(option.id),
          description: "",
        });
        expect(request).toHaveBeenCalledWith(
          expect.objectContaining({
            method: "POST",
            data: expect.objectContaining({ dataTypeId: option.id }),
          }),
        );
        await api.getLabelTemplateTypesApi();
        expect(await api.getLabelTemplateDetailApi(created.id)).toMatchObject({
          typeId: String(option.id),
          typeName: option.typeName,
          categoryId: category.categoryCode,
        });
      }
    }
    expect(source).toHaveBeenCalledTimes(1);
  });

  it("共享类型加载失败后可以重试，不缓存失败状态", async () => {
    const project = await import("@/api/project");
    vi.spyOn(project, "getProjectTypeOptionsApi").mockRejectedValueOnce(
      new Error("类型加载失败"),
    );
    const { api } = await setup();
    await expect(api.getLabelTemplateTypesApi()).rejects.toThrow(
      "类型加载失败",
    );
    expect((await api.getLabelTemplateTypesApi()).length).toBeGreaterThan(0);
    expect((await api.getLabelTemplateListApi(query())).total).toBe(12);
  });

  it("公共类型加载失败不阻断模板列表、详情、复制和保存回读", async () => {
    const { api } = await setup();
    const project = await import("@/api/project");
    const source = vi.spyOn(project, "getProjectTypeOptionsApi");
    source.mockClear();
    source.mockRejectedValueOnce(new Error("项目类型加载失败"));
    await expect(api.getLabelTemplateTypesApi()).rejects.toThrow(
      "项目类型加载失败",
    );
    const page = await api.getLabelTemplateListApi(query());
    expect(page.total).toBe(12);
    expect(page.list[0]?.categoryName).toBe(page.list[0]?.typeName);
    expect(
      (await api.getLabelTemplateListApi(query({ modelMatched: false }))).total,
    ).toBeGreaterThan(0);
    expect(await api.getLabelTemplateOptionsApi()).toHaveLength(12);
    const detail = await api.getLabelTemplateDetailApi("1");
    expect(detail.id).toBe("1");
    expect(await api.copyLabelTemplateApi("1")).toEqual({ id: "13" });
    expect((await api.saveLabelTemplateApi("1", detail)).id).toBe("1");
    expect(source).toHaveBeenCalledTimes(1);
  });

  it("按模板类型查询设计器工具和模型标签，同名跨模型候选独立保留", async () => {
    const { api, request } = await setup();
    const project = await import("@/api/project");
    vi.mocked(project.getProjectTypeOptionsApi).mockClear();
    request.mockResolvedValueOnce(
      response({
        code: "0",
        data: {
          tools: [{ toolId: 25, toolName: "服务端工具", status: "ENABLED" }],
        },
      }),
    );
    expect(await api.getLabelTemplateToolsApi("7")).toEqual([
      { id: "25", name: "服务端工具" },
    ]);
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/annotation-designers/7",
      redirectOnNotFound: false,
      skipError: true,
    });
    request.mockResolvedValueOnce(
      response({
        code: 0,
        data: [
          { id: 101, labelName: "车辆", modelId: 1, modelName: "检测" },
          { id: 201, labelName: "车辆", modelId: 2, modelName: "分割" },
        ],
      }),
    );
    expect(await api.getLabelTemplateModelLabelsApi("7")).toEqual([
      { id: "101", name: "车辆", modelId: "1", modelName: "检测" },
      { id: "201", name: "车辆", modelId: "2", modelName: "分割" },
    ]);
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/model-labels",
      params: { designerId: 7 },
      redirectOnNotFound: false,
      skipError: true,
    });
    expect(project.getProjectTypeOptionsApi).not.toHaveBeenCalled();
  });

  it("候选允许空集合，不接受空响应或错误结构，非法类型不发请求", async () => {
    const { api, request } = await setup();
    request.mockResolvedValueOnce(response({ code: "0", data: { tools: [] } }));
    expect(await api.getLabelTemplateToolsApi("1")).toEqual([]);
    request.mockResolvedValueOnce(response({ code: "0", data: [] }));
    expect(await api.getLabelTemplateModelLabelsApi("1")).toEqual([]);
    for (const data of [
      null,
      undefined,
      {},
      [null],
      [{ id: 1, labelName: "车辆" }],
    ]) {
      request.mockResolvedValueOnce(response({ code: "0", data }));
      await expect(api.getLabelTemplateModelLabelsApi("1")).rejects.toThrow(
        "invalidResponse",
      );
    }
    for (const data of [
      {},
      { tools: null },
      { tools: [null] },
      { tools: [{ toolId: 0, toolName: "无效" }] },
    ]) {
      request.mockResolvedValueOnce(response({ code: "0", data }));
      await expect(api.getLabelTemplateToolsApi("1")).rejects.toThrow(
        "invalidResponse",
      );
    }
    request.mockClear();
    for (const id of ["", "abc", "0", "-1"]) {
      await expect(api.getLabelTemplateToolsApi(id)).rejects.toThrow();
      await expect(api.getLabelTemplateModelLabelsApi(id)).rejects.toThrow();
    }
    expect(request).not.toHaveBeenCalled();
  });

  it("候选先判断业务码并显示后端消息，网络异常安全回退", async () => {
    const { api, request } = await setup();
    for (const load of [
      api.getLabelTemplateToolsApi,
      api.getLabelTemplateModelLabelsApi,
    ]) {
      request.mockResolvedValueOnce({
        message: "外层错误",
        data: { code: "210004", message: "设计器已停用", data: [] },
      });
      await expect(load("1")).rejects.toThrow("设计器已停用");
      request.mockRejectedValueOnce({
        response: { data: { message: "后端暂不可用" } },
      });
      await expect(load("1")).rejects.toThrow("后端暂不可用");
      request.mockRejectedValueOnce(undefined);
      await expect(load("1")).rejects.toThrow("requestFailed");
    }
  });

  it("列表按名称搜索，仅发送契约query并正确适配空字段", async () => {
    const { api, request } = await setup();
    await api.getLabelTemplateTypesApi();
    const result = await api.getLabelTemplateListApi(
      query({ keyword: " 图像 ", pageSize: 1, pageNo: 2 }),
    );
    expect(result.total).toBe(2);
    expect(result.list[0]).toMatchObject({
      id: "7",
      categoryId: "IMAGE",
      typeId: "2",
    });
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/label-templates",
      redirectOnNotFound: false,
      skipError: true,
      params: { pageNo: 2, pageSize: 1, keyword: "图像" },
    });
    expect(
      (await api.getLabelTemplateListApi(query({ keyword: "0001" }))).total,
    ).toBe(0);
    request.mockResolvedValueOnce(
      response({
        code: 0,
        message: "成功",
        data: {
          pageNo: 1,
          pageSize: 20,
          total: 1,
          list: [
            {
              id: 88,
              templateName: "未知类型",
              modelMatchEnabled: 0,
              creatorName: "用户",
              description: null,
            },
          ],
        },
      }),
    );
    expect((await api.getLabelTemplateListApi(query())).list[0]).toMatchObject({
      typeId: "",
      typeName: "",
      categoryId: "",
      description: "",
    });
  });

  it("多选分类与false匹配在API层拉全分页后筛选，不把未定义筛选发给端点", async () => {
    const { api, request } = await setup();
    request.mockImplementation(async (input) => {
      const pageNo = input.params?.pageNo ?? 1;
      const list = Array.from(
        { length: pageNo === 1 ? 100 : 1 },
        (_, index) => ({
          id: (pageNo - 1) * 100 + index + 1,
          templateName: `模板${index}`,
          dataTypeId: 1,
          dataTypeName: "图像",
          modelMatchEnabled: (index % 2 ? 1 : 0) as 0 | 1,
          creatorName: "用户",
          description: null,
        }),
      );
      return response({
        code: "0",
        message: "成功",
        data: {
          pageNo,
          pageSize: 100,
          total: 101,
          list,
        } satisfies TemplatePageDto,
      });
    });
    const result = await api.getLabelTemplateListApi(
      query({
        categoryIds: ["IMAGE", "TEXT"],
        modelMatched: false,
        pageNo: 6,
        pageSize: 10,
      }),
    );
    expect(result.total).toBe(51);
    expect(result.list.map((item) => item.id)).toEqual(["101"]);
    expect(request.mock.calls.map(([input]) => input.params)).toEqual([
      { pageNo: 1, pageSize: 100, keyword: "" },
      { pageNo: 2, pageSize: 100, keyword: "" },
    ]);
  });

  it("模板候选拉全分页，保留数据类型供项目类型过滤", async () => {
    const { api, request } = await setup();
    const records = Array.from({ length: 102 }, (_, index) => ({
      id: index + 1,
      templateName: `候选${index + 1}`,
      dataTypeId: index === 101 ? undefined : index === 100 ? 777 : 1,
      dataTypeName: "同名类型",
      modelMatchEnabled: (index === 100 ? 1 : 0) as 0 | 1,
      creatorName: "用户",
      description: null,
    }));
    request.mockImplementation(async (input) => {
      const pageNo = Number(input.params?.pageNo);
      return response({
        code: "0",
        data: {
          pageNo,
          pageSize: 100,
          total: records.length,
          list: records.slice((pageNo - 1) * 100, pageNo * 100),
        },
      });
    });
    const all = await api.getLabelTemplateOptionsApi();
    expect(request.mock.calls.map(([input]) => input)).toEqual([
      {
        method: "GET",
        url: "/label-templates",
        redirectOnNotFound: false,
        skipError: true,
        params: { pageNo: 1, pageSize: 100, keyword: "" },
      },
      {
        method: "GET",
        url: "/label-templates",
        redirectOnNotFound: false,
        skipError: true,
        params: { pageNo: 2, pageSize: 100, keyword: "" },
      },
    ]);
    expect(all).toHaveLength(102);
    expect(all[0]).toEqual({
      id: "1",
      name: "候选1",
      dataTypeId: "1",
    });
    expect(all[100].dataTypeId).toBe("777");
    expect(all[101]).toEqual({
      id: "102",
      name: "候选102",
      dataTypeId: "",
    });
  });

  it("模板候选未读满时遇到空页直接报错，不返回不完整候选", async () => {
    const { api, request } = await setup();
    request.mockResolvedValueOnce(
      response({
        code: "0",
        data: { pageNo: 1, pageSize: 100, total: 1, list: [] },
      }),
    );
    await expect(api.getLabelTemplateOptionsApi()).rejects.toThrow(
      "invalidResponse",
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("新建成功只返回模板 ID，不追加详情请求或将详情异常误报为创建失败", async () => {
    const { api, request } = await setup();
    request.mockImplementation(async (input) =>
      response({
        code: "0",
        data: input.method === "POST" ? { templateId: 11 } : {},
      }),
    );
    const created = await api.createLabelTemplateApi({
      name: " 新模板 ",
      typeId: "1",
      description: "说明",
    });
    expect(request.mock.calls[0]?.[0]).toEqual({
      method: "POST",
      url: "/label-templates",
      redirectOnNotFound: false,
      skipError: true,
      data: { templateName: "新模板", dataTypeId: 1, description: "说明" },
    });
    expect(request).toHaveBeenCalledOnce();
    expect(created).toEqual({ id: "11" });
  });

  it("仅修改工具不改变已有枚举配置，HTTP 500 交给页面提示且不继续回读", async () => {
    const { api, request } = await setup();
    const { toTemplateSaveDto, toTemplateDetailDto, fromTemplateDetailDto } =
      await import("./codec");
    const existing = await api.getLabelTemplateDetailApi("1");
    const enumeration = existing.labels[0]!.properties.find(
      (property) => property.type === "enum",
    )!;
    // 复现截图已有的多选默认值；读取到编辑草稿后只修改工具。
    enumeration.multiple = true;
    enumeration.defaultValue = enumeration.options!.map((option) => option.id);
    const detail = fromTemplateDetailDto(toTemplateDetailDto(existing));
    const original = toTemplateSaveDto(detail);
    detail.labels[0]!.toolId = "25";
    request.mockClear();
    // 公共 HTTP 封装会将后端正文保存在 HttpError.data，不能被通用 HTTP 文案覆盖。
    request.mockRejectedValueOnce({
      name: "HttpError",
      status: 500,
      message: "Request failed with status code 500",
      data: { code: "SAVE_FAILED", message: "服务端保存失败" },
    });
    await expect(api.saveLabelTemplateApi("1", detail)).rejects.toThrow(
      "服务端保存失败",
    );
    expect(request).toHaveBeenCalledExactlyOnceWith({
      method: "PUT",
      url: "/label-templates/1",
      redirectOnNotFound: false,
      skipError: true,
      data: {
        ...original,
        labels: original.labels.map((label, index) =>
          index === 0 ? { ...label, annotationToolId: 25 } : label,
        ),
      },
    });
    expect(
      original.labels[0]!.attributes.find(
        (attribute) => attribute.config.valueType === "ENUM",
      )!.config,
    ).toMatchObject({ multiple: true, defaultValue: ["moving", "still"] });
  });

  it("保存只PUT白名单再读取指定版本，枚举value及未知config往返保留", async () => {
    const { api, request } = await setup();
    const detail = await api.getLabelTemplateDetailApi("0001");
    const enumeration = detail.labels[0]!.properties.find(
      (property) => property.type === "enum",
    )!;
    enumeration.multiple = true;
    enumeration.defaultValue = enumeration.options!.map((option) => option.id);
    enumeration.configExtensions = {
      ...enumeration.configExtensions,
      vendor: { keep: true },
    };
    request.mockClear();
    const saved = await api.saveLabelTemplateApi(detail.id, {
      ...detail,
      name: "改名",
    });
    expect(saved.versionId).toBe(2);
    const put = request.mock.calls[0]![0];
    expect(put.method).toBe("PUT");
    expect(Object.keys(put.data as object).sort()).toEqual([
      "labels",
      "modelMatchEnabled",
      "templateName",
    ]);
    const data = put.data as {
      labels: {
        id?: number;
        annotationToolName?: string;
        attributes: { id?: number; config: Record<string, unknown> }[];
      }[];
    };
    expect(
      data.labels.every(
        (label) =>
          label.id === undefined &&
          label.annotationToolName === undefined &&
          label.attributes.every((attribute) => attribute.id === undefined),
      ),
    ).toBe(true);
    const enumConfig = data.labels[0]!.attributes.find(
      (attribute) => attribute.config.valueType === "ENUM",
    )!.config;
    expect(enumConfig).toMatchObject({
      defaultValue: ["moving", "still"],
      vendor: { keep: true },
    });
    expect(request.mock.calls[1]![0]).toEqual({
      method: "GET",
      url: "/label-templates/1",
      redirectOnNotFound: false,
      skipError: true,
      params: { versionId: 2 },
    });
    expect(
      saved.labels[0]!.properties.find((property) => property.type === "enum")!
        .options,
    ).toHaveLength(2);
  });

  it("截图中的空类型名称、无版本详情可打开并完成 JSON 往返", async () => {
    const { api, request } = await setup();
    const raw = {
      id: 11,
      templateName: "新增3",
      dataTypeId: 6,
      dataTypeName: null,
      description: "111",
      versionId: null,
      modelMatchEnabled: 0,
      labels: [],
    };
    request.mockResolvedValueOnce(
      response({ code: "0", message: "success", data: raw }),
    );
    const detail = await api.getLabelTemplateDetailApi("11");
    expect(detail).toMatchObject({
      id: "11",
      name: "新增3",
      typeName: "",
      typeCode: "",
      versionId: null,
      labels: [],
      globalLabels: [],
    });
    const { serializeTemplateJson, parseTemplateJson } = await import(
      "@/views/label-template/edit/template-json"
    );
    expect(
      parseTemplateJson(serializeTemplateJson(detail), detail),
    ).toMatchObject({ name: "新增3", labels: [], globalLabels: [] });
  });

  it("详情 dataTypeCode 原样转为 typeCode，非字符串编码拒绝详情", async () => {
    const { api, request } = await setup();
    const raw = {
      id: 11,
      templateName: "具身",
      dataTypeId: 30,
      dataTypeName: "具身智能",
      dataTypeCode: "IMAGE_EMBODIED_INTELLIGENCE_DESIGNER",
      description: null,
      versionId: null,
      modelMatchEnabled: 0,
      labels: [],
    };
    request.mockResolvedValueOnce(
      response({ code: "0", message: "success", data: raw }),
    );
    expect(await api.getLabelTemplateDetailApi("11")).toMatchObject({
      typeId: "30",
      typeCode: "IMAGE_EMBODIED_INTELLIGENCE_DESIGNER",
    });
    request.mockResolvedValueOnce(
      response({
        code: "0",
        message: "success",
        data: { ...raw, dataTypeCode: null },
      }),
    );
    expect((await api.getLabelTemplateDetailApi("11")).typeCode).toBe("");
    request.mockResolvedValueOnce(
      response({
        code: "0",
        message: "success",
        data: { ...raw, dataTypeCode: 30 },
      }),
    );
    // 旧的数字类型 ID 不能借 dataTypeCode 被当成具身智能编码。
    await expect(api.getLabelTemplateDetailApi("11")).rejects.toThrow();
  });

  it("详情和保存回读接受空展示名称及响应扩展字段，不误用 JSON 输入校验", async () => {
    const { api, request, original } = await setup();
    request.mockImplementation(async (input) => {
      const result = (await original(input)) as {
        data: { code: string; data: TemplateDetailDto };
      };
      if (input.method === "GET" && input.url === "/label-templates/1") {
        const dto = result.data.data;
        result.data.data = {
          ...dto,
          dataTypeName: null,
          modifiable: true,
          labels: dto.labels.map((label) => ({
            ...label,
            annotationToolName: null,
          })),
        } as TemplateDetailDto;
      }
      return result;
    });
    const detail = await api.getLabelTemplateDetailApi("1");
    expect(detail.typeName).toBe("");
    expect(detail.labels[0]).not.toHaveProperty("toolName");
    const saved = await api.saveLabelTemplateApi("1", detail);
    expect(saved).toMatchObject({ typeName: "", versionId: 2 });
    expect(saved.labels).toHaveLength(detail.labels.length);
  });

  it("全局工具空值不阻断 HTTP 详情，JSON 和保存仍省略工具且不修改原响应", async () => {
    const { api, mock, request } = await setup();
    const { parseTemplateDetailDto, toTemplateDetailDto } = await import(
      "./codec"
    );
    const fixture = await mock.requestLabelTemplateMock({
      method: "GET",
      path: "/label-templates/1",
    });
    const dto = fixture.data as TemplateDetailDto;
    const raw = {
      ...dto,
      labels: dto.labels.map((label) =>
        label.labelType === "GLOBAL"
          ? { ...label, annotationToolId: null, annotationToolName: null }
          : label,
      ),
    };
    const original = structuredClone(raw);
    request.mockResolvedValueOnce(response({ code: "0", data: raw }));
    const detail = await api.getLabelTemplateDetailApi("1");
    expect(detail.globalLabels[0]).not.toHaveProperty("toolId");
    expect(detail.globalLabels[0]).not.toHaveProperty("toolName");
    const jsonGlobal = toTemplateDetailDto(detail).labels.find(
      (label) => label.labelType === "GLOBAL",
    )!;
    expect(jsonGlobal).not.toHaveProperty("annotationToolId");
    expect(jsonGlobal).not.toHaveProperty("annotationToolName");
    // 网络兼容不放宽用户 JSON 的字段规则，避免禁用字段重新流入提交。
    expect(() => parseTemplateDetailDto(raw)).toThrow();
    request.mockClear();
    await api.saveLabelTemplateApi("1", detail);
    const sent = request.mock.calls.find(
      ([input]) => input.method === "PUT",
    )![0].data as TemplateSaveDto;
    const savedGlobal = sent.labels.find(
      (label) => label.labelType === "GLOBAL",
    )!;
    expect(savedGlobal).not.toHaveProperty("annotationToolId");
    expect(savedGlobal).not.toHaveProperty("annotationToolName");
    expect(raw).toEqual(original);
  });

  it.each([
    { annotationToolId: 1, annotationToolName: null },
    { annotationToolId: null, annotationToolName: "矩形框" },
    { annotationToolId: 0, annotationToolName: "" },
  ])("全局工具响应冗余字段不阻断详情、不进入业务模型：%j", async (tools) => {
    const { api, mock, request } = await setup();
    const fixture = await mock.requestLabelTemplateMock({
      method: "GET",
      path: "/label-templates/1",
    });
    const dto = fixture.data as TemplateDetailDto;
    const raw = {
      ...dto,
      labels: dto.labels.map((label) =>
        label.labelType === "GLOBAL" ? { ...label, ...tools } : label,
      ),
    };
    const original = structuredClone(raw);
    request.mockResolvedValueOnce(response({ code: "0", data: raw }));
    const detail = await api.getLabelTemplateDetailApi("1");
    expect(detail.globalLabels[0]).not.toHaveProperty("toolId");
    expect(detail.globalLabels[0]).not.toHaveProperty("toolName");
    expect(raw).toEqual(original);
  });

  it.each([
    { selected: [] },
    { selected: [0] },
    { selected: [1] },
    { selected: [0, 1] },
  ])(
    "开启匹配允许选择关系 $selected，未选标签不传模型字段",
    async ({ selected }) => {
      const { api, request } = await setup();
      const detail = await api.getLabelTemplateDetailApi("1");
      const mappings = detail.mappings.filter((_, index) =>
        selected.includes(index),
      );
      const saved = await api.saveLabelTemplateApi(detail.id, {
        ...detail,
        mappings,
      });
      const payload = request.mock.calls.find(
        ([input]) => input.method === "PUT",
      )![0].data as TemplateSaveDto;
      expect(payload.modelMatchEnabled).toBe(1);
      for (const [index, label] of payload.labels.entries()) {
        const mapping = detail.mappings[index]!;
        if (selected.includes(index)) {
          expect(label).toMatchObject({
            modelLabelId: Number(mapping.modelLabelId),
            modelLabelName: mapping.modelLabelName,
          });
        } else {
          expect(label).not.toHaveProperty("modelLabelId");
          expect(label).not.toHaveProperty("modelLabelName");
        }
      }
      expect(saved.versionId).toBe(2);
      expect(saved.modelMatched).toBe(true);
      expect(saved.mappings.map((mapping) => mapping.modelLabelId)).toEqual(
        mappings.map((mapping) => mapping.modelLabelId),
      );
    },
  );

  it("仅自定义工具必填，全局无工具可保存，失败不生成版本，关闭保存清空映射", async () => {
    const { api } = await setup();
    const detail = await api.getLabelTemplateDetailApi("1");
    const withoutNormalTool = {
      ...detail,
      labels: detail.labels.map((label) => ({
        ...label,
        toolId: undefined,
      })),
    };
    await expect(
      api.saveLabelTemplateApi(detail.id, withoutNormalTool),
    ).rejects.toThrow("jsonErrors.structure");
    expect((await api.getLabelTemplateDetailApi("1")).versionId).toBe(1);
    const saved = await api.saveLabelTemplateApi("1", {
      ...detail,
      modelMatched: false,
    });
    expect(saved).toMatchObject({
      modelMatched: false,
      mappings: [],
      versionId: 2,
    });
    expect(detail.mappings).toHaveLength(2);
    expect(saved.globalLabels[0]).not.toHaveProperty("toolId");
    expect(saved.globalLabels[0]).not.toHaveProperty("toolName");
  });

  it("复制GET→POST→PUT生成独立配置，无标签模板不生成版本", async () => {
    const { api, request } = await setup();
    const source = await api.getLabelTemplateDetailApi("1");
    request.mockClear();
    const copied = await api.copyLabelTemplateApi("1");
    expect(request.mock.calls.map(([input]) => input.method)).toEqual([
      "GET",
      "GET",
      "POST",
      "PUT",
    ]);
    expect(copied).toEqual({ id: "13" });
    const detail = await api.getLabelTemplateDetailApi(copied.id);
    expect(detail.versionId).toBe(1);
    expect(detail.name).toBe(`${source.name}副本`);
    expect(detail.labels[0]!.id).not.toBe(source.labels[0]!.id);
    expect(detail.mappings).toHaveLength(2);
    const empty = await api.createLabelTemplateApi({
      name: "空模板",
      typeId: "1",
      description: "",
    });
    request.mockClear();
    const emptyCopy = await api.copyLabelTemplateApi(empty.id);
    expect(request.mock.calls.map(([input]) => input.method)).toEqual([
      "GET",
      "GET",
      "POST",
    ]);
    expect(
      (await api.getLabelTemplateDetailApi(emptyCopy.id)).versionId,
    ).toBeNull();
  });

  it.each([false, true])(
    "复制包含配置=%s，写入成功后不依赖副本详情读取",
    async (withLabels) => {
      const { api, request, original } = await setup();
      request.mockImplementation(async (input) => {
        if (input.method === "GET" && input.url === "/label-templates/13")
          throw new Error("副本详情暂不可读");
        const result = (await original(input)) as {
          data: { code: string; data: TemplateDetailDto };
        };
        if (input.method === "GET" && input.url === "/label-templates/1") {
          result.data.data.dataTypeName = null;
          if (!withLabels) {
            result.data.data.labels = [];
            result.data.data.versionId = null;
            result.data.data.modelMatchEnabled = 0;
          }
        }
        return result;
      });
      await expect(api.copyLabelTemplateApi("1")).resolves.toEqual({
        id: "13",
      });
      expect(
        request.mock.calls.filter(([input]) => input.method === "POST"),
      ).toHaveLength(1);
      expect(
        request.mock.calls.filter(([input]) => input.method === "PUT"),
      ).toHaveLength(withLabels ? 1 : 0);
      expect(
        request.mock.calls.some(
          ([input]) =>
            input.method === "GET" && input.url === "/label-templates/13",
        ),
      ).toBe(false);
    },
  );

  it("复制源详情业务失败时提示后端错误，不继续创建副本", async () => {
    const { api, request } = await setup();
    request.mockResolvedValueOnce(
      response({ code: "FAILED", message: "源模板不可用", data: null }),
    );
    await expect(api.copyLabelTemplateApi("11")).rejects.toThrow(
      "源模板不可用",
    );
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0].method).toBe("GET");
  });

  it("复制部分失败明确暴露已创建ID，保存回读失败不重试PUT并报告已保存版本", async () => {
    const { api, mock, request, original } = await setup();
    request.mockImplementation(async (input) =>
      input.method === "PUT"
        ? response({ code: "LOCKED", message: "锁定" })
        : original(input),
    );
    await expect(api.copyLabelTemplateApi("1")).rejects.toMatchObject({
      name: "LabelTemplateCopyError",
      templateId: "13",
    });
    expect(
      (
        await mock.requestLabelTemplateMock({
          method: "GET",
          path: "/label-templates/13",
        })
      ).code,
    ).toBe("0");
    request.mockImplementation(original);
    const detail = await api.getLabelTemplateDetailApi("1");
    request.mockClear();
    request.mockImplementation(async (input) =>
      input.method === "GET" && input.params?.versionId
        ? response({ code: "READ_FAILED", message: "读取失败" })
        : original(input),
    );
    await expect(api.saveLabelTemplateApi("1", detail)).rejects.toMatchObject({
      name: "LabelTemplateSavedReadError",
      templateId: "1",
      versionId: 2,
    });
    expect(
      request.mock.calls.filter(([input]) => input.method === "PUT"),
    ).toHaveLength(1);
  });

  it("业务码优先内层message、rejected消息安全读取，空及异常成功结构拦截", async () => {
    const { api, request } = await setup();
    request.mockResolvedValueOnce({
      message: "外层",
      data: { code: "FAILED", message: "内层", data: true },
    });
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("内层");
    request.mockResolvedValueOnce({
      status: 400,
      message: "外层业务错误",
      data: { code: "FAILED", data: true },
    });
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow(
      "外层业务错误",
    );
    request.mockRejectedValueOnce({
      response: { message: "外层", data: { message: "服务异常" } },
    });
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("服务异常");
    request.mockRejectedValueOnce({});
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow(
      "requestFailed",
    );
    for (const data of [undefined, false, 0, "", {}]) {
      request.mockResolvedValueOnce(
        response({ code: "0", message: "成功", data }),
      );
      await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow(
        "invalidResponse",
      );
    }
    request.mockResolvedValueOnce(
      response({ code: "0", message: "成功", data: { list: null, total: 0 } }),
    );
    await expect(api.getLabelTemplateListApi(query())).rejects.toThrow(
      "invalidResponse",
    );
    request.mockResolvedValueOnce(
      response({ code: "0", message: "成功", data: { id: 1 } }),
    );
    await expect(api.getLabelTemplateDetailApi("1")).rejects.toThrow(
      "invalidResponse",
    );
  });

  it("删除兼容真实接口 null 成功体，业务失败不放行且其他操作仍拒绝 null", async () => {
    const { api, request } = await setup();
    for (const data of [true, null]) {
      request.mockResolvedValueOnce(
        response({ code: "0", message: "success", data }),
      );
      await expect(api.deleteLabelTemplateApi("1")).resolves.toBeUndefined();
    }
    request.mockResolvedValueOnce(
      response({ code: "LOCKED", message: "模板被引用", data: null }),
    );
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("模板被引用");
    // null 兼容仅限 DELETE，不能让详情或创建错误响应伪装成成功。
    request.mockResolvedValueOnce(
      response({ code: "0", message: "success", data: null }),
    );
    await expect(api.getLabelTemplateDetailApi("1")).rejects.toThrow(
      "invalidResponse",
    );
    request.mockResolvedValueOnce(
      response({ code: "0", message: "success", data: null }),
    );
    await expect(
      api.createLabelTemplateApi({
        name: "模板",
        typeId: "1",
        description: "",
      }),
    ).rejects.toThrow("invalidResponse");
  });

  it("50 字模板名称仍可重复复制，副本名称截断并递增避免重名", async () => {
    const { api } = await setup();
    const source = await api.createLabelTemplateApi({
      name: "字".repeat(50),
      typeId: "1",
      description: "",
    });
    const first = await api.copyLabelTemplateApi(source.id);
    const second = await api.copyLabelTemplateApi(source.id);
    expect((await api.getLabelTemplateDetailApi(first.id)).name).toBe(
      `${"字".repeat(48)}副本`,
    );
    expect((await api.getLabelTemplateDetailApi(second.id)).name).toBe(
      `${"字".repeat(47)}副本2`,
    );
    expect(first.id).not.toBe(second.id);
  });

  it("引用锁定失败保留模板，解除后删除并不可访问，名称长度按新协议校验", async () => {
    const { api, mock } = await setup();
    await api.getLabelTemplateDetailApi("1");
    mock.setLabelTemplateMockLocked(1, true);
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("引用");
    expect((await api.getLabelTemplateDetailApi("1")).id).toBe("1");
    mock.setLabelTemplateMockLocked(1, false);
    await api.deleteLabelTemplateApi("1");
    await expect(api.getLabelTemplateDetailApi("1")).rejects.toThrow("不存在");
    await expect(
      api.createLabelTemplateApi({
        name: "字".repeat(51),
        typeId: "1",
        description: "",
      }),
    ).rejects.toThrow("不合法");
    await expect(
      api.createLabelTemplateApi({
        name: "模板",
        typeId: "1",
        description: "字".repeat(201),
      }),
    ).rejects.toThrow("不合法");
  });
});

describe("列表 modifiable 协议", () => {
  it.each([true, false, undefined])(
    "保留布尔授权或缺失状态 %s",
    async (modifiable) => {
      const { api, request } = await setup();
      request.mockResolvedValue(
        response({
          code: "0",
          data: {
            pageNo: 1,
            pageSize: 20,
            total: 1,
            list: [
              {
                id: 1,
                templateName: "模板",
                dataTypeId: 1,
                dataTypeName: "图像",
                creatorName: "用户",
                description: null,
                modelMatchEnabled: 0,
                modifiable,
              },
            ],
          },
        }),
      );
      expect(
        (await api.getLabelTemplateListApi(query())).list[0]?.modifiable,
      ).toBe(modifiable);
    },
  );
  it.each(["true", 1, null])(
    "不将非法授权 %s 转为布尔值",
    async (modifiable) => {
      const { api, request } = await setup();
      request.mockResolvedValue(
        response({
          code: "0",
          data: {
            pageNo: 1,
            pageSize: 20,
            total: 1,
            list: [
              {
                id: 1,
                templateName: "模板",
                dataTypeId: 1,
                creatorName: "用户",
                description: null,
                modelMatchEnabled: 0,
                modifiable,
              },
            ],
          },
        }),
      );
      await expect(api.getLabelTemplateListApi(query())).rejects.toThrow();
    },
  );
});
