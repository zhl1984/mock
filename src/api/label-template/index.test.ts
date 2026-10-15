import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LabelTemplateQuery } from "./index";
import type {
  TemplateMockRequest,
  TemplatePageDto,
  TemplateResponse,
} from "./dto";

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

// 共享类型使用真实候选方法；隔离无关 HTTP 模块及其路由依赖。
vi.mock("@/api/http", () => ({ default: {}, getHttpResponseMessage: vi.fn() }));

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
/** 每例独立内存，spy 保留真实协议校验以覆盖完整 API 往返。 */
async function setup() {
  const mock = await import("./contract-mock");
  const original = mock.requestLabelTemplateMock;
  const request = vi.spyOn(mock, "requestLabelTemplateMock");
  return { api: await import("./index"), mock, request, original };
}
/** 构造未知传输响应测试结构防线，不绕过被测 API 的运行时校验。 */
const response = (value: unknown) => value as TemplateResponse<unknown>;

describe("标签模板协议 API", { timeout: 30000 }, () => {
  it("生产全部入口拒绝，不加载本地候选或业务数据", async () => {
    const { api, request } = await setup();
    vi.stubEnv("DEV", false);
    const calls = [
      api.getLabelTemplateTypesApi(),
      api.getLabelTemplateToolsApi("1"),
      api.getLabelTemplateModelLabelsApi("1"),
      api.getLabelTemplateListApi(query()),
      api.getLabelTemplateDetailApi("1"),
      api.createLabelTemplateApi(
        { name: "模板", typeId: "1", description: "" },
        "用户",
      ),
      api.copyLabelTemplateApi("1", "用户"),
      api.deleteLabelTemplateApi("1"),
      api.saveLabelTemplateApi("1", {
        name: "模板",
        modelMatched: false,
        labels: [],
        globalLabels: [],
        mappings: [],
      }),
    ];
    await Promise.all(
      calls.map((call) => expect(call).rejects.toThrow("apiPending")),
    );
    expect(request).not.toHaveBeenCalled();
  });

  it("共享项目类型 ID 原样创建，候选重复读取不会重置模板", async () => {
    const project = await import("@/api/project");
    const categories = await project.getProjectTypeOptionsApi();
    const source = vi.spyOn(project, "getProjectTypeOptionsApi");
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
        const created = await api.createLabelTemplateApi(
          {
            name: `共享类型模板${option.id}`,
            typeId: String(option.id),
            description: "",
          },
          "测试用户",
        );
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
        expect(
          await api.getLabelTemplateToolsApi(String(option.id)),
        ).not.toEqual([]);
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

  it("列表按名称搜索，仅发送契约query并正确适配空字段", async () => {
    const { api, request } = await setup();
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
      path: "/label-templates",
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
    request.mockImplementation(async (input: TemplateMockRequest) => {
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
      return {
        code: "0",
        message: "成功",
        data: {
          pageNo,
          pageSize: 100,
          total: 101,
          list,
        } satisfies TemplatePageDto,
      };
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

  it("新建POST后GET，创建无版本且创建人不混入请求DTO", async () => {
    const { api, request } = await setup();
    const created = await api.createLabelTemplateApi(
      { name: " 新模板 ", typeId: "1", description: "说明" },
      "真实用户",
    );
    expect(request.mock.calls[0]?.[0]).toEqual({
      method: "POST",
      path: "/label-templates",
      data: { templateName: "新模板", dataTypeId: 1, description: "说明" },
      creatorName: "真实用户",
    });
    expect(request.mock.calls[1]?.[0]).toEqual({
      method: "GET",
      path: "/label-templates/13",
    });
    expect(created).toMatchObject({
      id: "13",
      name: "新模板",
      creatorName: "真实用户",
      modelMatched: false,
    });
    expect(await api.getLabelTemplateDetailApi(created.id)).toMatchObject({
      versionId: null,
      labels: [],
      globalLabels: [],
    });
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
      path: "/label-templates/1",
      params: { versionId: 2 },
    });
    expect(
      saved.labels[0]!.properties.find((property) => property.type === "enum")!
        .options,
    ).toHaveLength(2);
  });

  it("仅自定义工具必填，全局无工具可保存，全部模型关系校验且失败不生成版本", async () => {
    const { api } = await setup();
    const detail = await api.getLabelTemplateDetailApi("1");
    const missingGlobalMapping = {
      ...detail,
      mappings: detail.mappings.slice(0, 1),
    };
    await expect(
      api.saveLabelTemplateApi(detail.id, missingGlobalMapping),
    ).rejects.toThrow("配置不合法");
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
    const copied = await api.copyLabelTemplateApi("1", "复制人");
    expect(request.mock.calls.map(([input]) => input.method)).toEqual([
      "GET",
      "GET",
      "POST",
      "PUT",
      "GET",
    ]);
    expect(copied).toMatchObject({
      id: "13",
      name: `${source.name}副本`,
      creatorName: "复制人",
    });
    const detail = await api.getLabelTemplateDetailApi(copied.id);
    expect(detail.versionId).toBe(1);
    expect(detail.labels[0]!.id).not.toBe(source.labels[0]!.id);
    expect(detail.mappings).toHaveLength(2);
    const empty = await api.createLabelTemplateApi(
      { name: "空模板", typeId: "1", description: "" },
      "用户",
    );
    request.mockClear();
    const emptyCopy = await api.copyLabelTemplateApi(empty.id, "复制人");
    expect(request.mock.calls.map(([input]) => input.method)).toEqual([
      "GET",
      "GET",
      "POST",
      "GET",
    ]);
    expect(
      (await api.getLabelTemplateDetailApi(emptyCopy.id)).versionId,
    ).toBeNull();
  });

  it("复制部分失败明确暴露已创建ID，保存回读失败不重试PUT并报告已保存版本", async () => {
    const { api, mock, request, original } = await setup();
    request.mockImplementation(async (input) =>
      input.method === "PUT"
        ? { code: "LOCKED", message: "锁定" }
        : original(input),
    );
    await expect(api.copyLabelTemplateApi("1", "用户")).rejects.toMatchObject({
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
        ? { code: "READ_FAILED", message: "读取失败" }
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
    request.mockResolvedValueOnce(
      response({
        message: "外层",
        data: { code: "FAILED", message: "内层", data: true },
      }),
    );
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("内层");
    request.mockRejectedValueOnce({
      response: { message: "外层", data: { message: "服务异常" } },
    });
    await expect(api.deleteLabelTemplateApi("1")).rejects.toThrow("服务异常");
    for (const data of [undefined, null, false]) {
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

  it("50 字模板名称仍可重复复制，副本名称截断并递增避免重名", async () => {
    const { api } = await setup();
    const source = await api.createLabelTemplateApi(
      { name: "字".repeat(50), typeId: "1", description: "" },
      "用户",
    );
    const first = await api.copyLabelTemplateApi(source.id, "用户");
    const second = await api.copyLabelTemplateApi(source.id, "用户");
    expect(first.name).toBe(`${"字".repeat(48)}副本`);
    expect(second.name).toBe(`${"字".repeat(47)}副本2`);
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
      api.createLabelTemplateApi(
        { name: "字".repeat(51), typeId: "1", description: "" },
        "用户",
      ),
    ).rejects.toThrow("不合法");
    await expect(
      api.createLabelTemplateApi(
        { name: "模板", typeId: "1", description: "字".repeat(201) },
        "用户",
      ),
    ).rejects.toThrow("不合法");
  });
});
